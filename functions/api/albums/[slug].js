// GET /api/albums/:slug
// Returns a single album's metadata + tracklist by scanning R2.
// Tracks are ordered by their numeric filename prefix.
// Cover art is always expected at: albums/{slug}/cover.jpg

export async function onRequestGet({ env, params }) {
  if (!env.R2_BUCKET)    return err('R2_BUCKET binding not configured in Pages settings', 500);
  if (!env.R2_PUBLIC_URL) return err('R2_PUBLIC_URL env var not set in Pages settings', 500);

  const R2_PUBLIC = env.R2_PUBLIC_URL.replace(/\/$/, '');
  const slug = params.slug;

  // List all objects in this album's folder
  const listed = await env.R2_BUCKET.list({ prefix: `albums/${slug}/` });

  if (!listed.objects.length) {
    return err(`Album "${slug}" not found`, 404);
  }

  // Optional meta.json override
  let title  = slugToTitle(slug);
  let artist = '';
  let year   = '';

  const metaObj = await env.R2_BUCKET.get(`albums/${slug}/meta.json`);
  if (metaObj) {
    try {
      const meta = await metaObj.json();
      if (meta.title)  title  = meta.title;
      if (meta.artist) artist = meta.artist;
      if (meta.year)   year   = meta.year;
    } catch { /* ignore malformed meta.json */ }
  }

  // Find all MP3s, sort by filename (numeric prefix determines order)
  const tracks = listed.objects
    .filter(obj => /\.mp3$/i.test(obj.key))
    .sort((a, b) => {
      const aFile = a.key.split('/').pop();
      const bFile = b.key.split('/').pop();
      return aFile.localeCompare(bFile, undefined, { numeric: true });
    })
    .map((obj, i) => {
      const filename = obj.key.split('/').pop();
      return {
        number:   extractNumber(filename) || i + 1,
        title:    extractTitle(filename),
        audioUrl: `${R2_PUBLIC}/${obj.key}`,
      };
    });

  return new Response(JSON.stringify({
    slug,
    title,
    artist,
    year,
    coverUrl: `${R2_PUBLIC}/albums/${slug}/cover.jpg`,
    tracks,
  }), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

// "dark-side-of-the-moon" → "Dark Side Of The Moon"
function slugToTitle(slug) {
  return slug.split(/[-_]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// "01 - My Track.mp3" → 1
// "03.mp3" → 3
function extractNumber(filename) {
  const m = filename.match(/^(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

// Strips number prefix + separators, converts kebab/snake to Title Case
// Examples:
//   "01 - Some Track.mp3"  → "Some Track"
//   "02-another-song.mp3"  → "Another Song"
//   "03. Hello World.mp3"  → "Hello World"
//   "04 Hello World.mp3"   → "Hello World"
function extractTitle(filename) {
  // Remove extension
  let name = filename.replace(/\.[^.]+$/, '');
  // Remove leading number + any separators (space, dash, dot, underscore)
  name = name.replace(/^\d+\s*[-._]+\s*/, '').replace(/^\d+\s+/, '');
  // If remaining name is kebab/snake case, convert to Title Case
  if (/^[a-z0-9][-_a-z0-9]*$/.test(name)) {
    name = name.split(/[-_]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
  return name.trim() || filename;
}

function err(msg, status = 500) {
  return new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
