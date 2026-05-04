const R2_BASE = "https://pub-33c76e4a3ed44f69a77bbd901389d940.r2.dev";

// =============================================================================
// INIT — detect which page we're on and boot the right logic
// =============================================================================
if (document.getElementById("album-grid")) {
  initLanding();
} else if (document.getElementById("tracklist")) {
  initAlbum();
}

// =============================================================================
// LANDING PAGE — fetch album list from R2 and render the grid
// =============================================================================
async function initLanding() {
  const grid = document.getElementById("album-grid");

  try {
    const res = await fetch(`${R2_BASE}/albums/index.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { albums } = await res.json();

    grid.innerHTML = "";

    for (const album of albums) {
      const card = document.createElement("article");
      card.className = "album-card";
      card.innerHTML = `
        <a href="album.html?slug=${encodeURIComponent(album.slug)}"
           class="album-card__link"
           aria-label="View album: ${escHtml(album.title)}">
          <div class="album-card__cover-wrap">
            <img
              src="${escHtml(album.coverUrl)}"
              alt="Cover art for ${escHtml(album.title)}"
              class="album-card__cover"
              width="400"
              height="400"
              loading="lazy"
            />
          </div>
          <p class="album-card__title">${escHtml(album.title)}</p>
        </a>
      `;
      grid.appendChild(card);
    }
  } catch (err) {
    grid.innerHTML = `<p class="load-error">Could not load albums.<br><small>${escHtml(err.message)}</small></p>`;
  }
}

// =============================================================================
// ALBUM PAGE — fetch album manifest from R2 and render tracklist
// =============================================================================
async function initAlbum() {
  const slug = new URLSearchParams(window.location.search).get("slug");
  if (!slug) {
    window.location.href = "index.html";
    return;
  }

  try {
    const res = await fetch(`${R2_BASE}/albums/${encodeURIComponent(slug)}/manifest.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const album = await res.json();

    document.title = `${album.title} — My Albums`;

    const cover = document.getElementById("album-cover");
    cover.src = album.coverUrl;
    cover.alt = `Cover art for ${album.title}`;

    document.getElementById("album-title").textContent  = album.title;
    document.getElementById("album-artist").textContent = album.artist || "";
    document.getElementById("album-year").textContent   = album.year   || "";

    const tracklist = document.getElementById("tracklist");
    tracklist.innerHTML = "";

    for (const track of album.tracks) {
      const li = document.createElement("li");
      li.className = "track";
      li.innerHTML = `
        <div class="track__info">
          <span class="track__number">${track.number}</span>
          <span class="track__name">${escHtml(track.title)}</span>
          <span class="track__duration">--:--</span>
        </div>
        <audio class="track__player" controls preload="metadata" aria-label="Play ${escHtml(track.title)}">
          <source src="${escHtml(track.audioUrl)}" type="audio/mpeg" />
          Your browser does not support the audio element.
        </audio>
      `;

      const audio = li.querySelector("audio");
      const durationSpan = li.querySelector(".track__duration");

      // Auto-populate duration once audio headers are fetched
      audio.addEventListener("loadedmetadata", () => {
        if (isFinite(audio.duration)) {
          const m = Math.floor(audio.duration / 60);
          const s = Math.floor(audio.duration % 60).toString().padStart(2, "0");
          durationSpan.textContent = `${m}:${s}`;
        }
      });

      // Exclusive playback — pause all other tracks when this one plays
      audio.addEventListener("play", () => {
        document.querySelectorAll(".track__player").forEach(other => {
          if (other !== audio) other.pause();
        });
      });

      tracklist.appendChild(li);
    }
  } catch (err) {
    const page = document.querySelector(".album-page");
    if (page) {
      page.innerHTML = `
        <p class="load-error">Could not load album.<br><small>${escHtml(err.message)}</small></p>
        <p style="margin-top:1rem"><a href="index.html">← Back to all albums</a></p>
      `;
    }
  }
}

// =============================================================================
// HELPERS
// =============================================================================
function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
