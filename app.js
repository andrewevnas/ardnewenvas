const R2_BASE = "https://pub-33c76e4a3ed44f69a77bbd901389d940.r2.dev";

const PLAY_ICON  = `<svg viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3 2.5v11l10-5.5z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3 2h3.5v12H3V2zm6.5 0H13v12H9.5V2z"/></svg>`;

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
        <div class="track__controls">
          <button class="track__play-btn" aria-label="Play ${escHtml(track.title)}">${PLAY_ICON}</button>
          <input class="track__scrubber" type="range" min="0" max="100" value="0" step="0.01" aria-label="Seek">
        </div>
        <audio preload="metadata">
          <source src="${escHtml(track.audioUrl)}" type="audio/mpeg" />
        </audio>
      `;

      const audio    = li.querySelector("audio");
      const btn      = li.querySelector(".track__play-btn");
      const scrubber = li.querySelector(".track__scrubber");
      const durSpan  = li.querySelector(".track__duration");

      // Populate duration + scrubber max once headers arrive
      audio.addEventListener("loadedmetadata", () => {
        if (isFinite(audio.duration)) {
          scrubber.max = audio.duration;
          durSpan.textContent = fmtTime(audio.duration);
        }
      });

      // Play / pause button
      btn.addEventListener("click", () => {
        if (audio.paused) audio.play();
        else              audio.pause();
      });

      // Swap icon on state change
      audio.addEventListener("play",  () => { btn.innerHTML = PAUSE_ICON; });
      audio.addEventListener("pause", () => { btn.innerHTML = PLAY_ICON;  });
      audio.addEventListener("ended", () => {
        btn.innerHTML   = PLAY_ICON;
        scrubber.value  = 0;
        setFill(scrubber, 0);
      });

      // Move scrubber as audio plays
      audio.addEventListener("timeupdate", () => {
        if (!scrubber.matches(":active")) {         // don't fight the user while dragging
          scrubber.value = audio.currentTime;
          setFill(scrubber, audio.currentTime / audio.duration * 100);
        }
      });

      // Seek when scrubber moves
      scrubber.addEventListener("input", () => {
        audio.currentTime = scrubber.value;
        setFill(scrubber, scrubber.value / scrubber.max * 100);
      });

      // Exclusive playback — pause every other track when this one starts
      audio.addEventListener("play", () => {
        document.querySelectorAll("audio").forEach(a => {
          if (a !== audio) {
            a.pause();
            // reset other buttons to play icon
            const otherBtn = a.closest(".track")?.querySelector(".track__play-btn");
            if (otherBtn) otherBtn.innerHTML = PLAY_ICON;
          }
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

function fmtTime(secs) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

// Update the scrubber's filled portion via a CSS custom property
function setFill(scrubber, pct) {
  scrubber.style.setProperty("--fill", `${Math.max(0, Math.min(100, pct))}%`);
}
