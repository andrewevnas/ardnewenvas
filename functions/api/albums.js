// GET /api/albums
// Lists all albums by scanning the R2 bucket. No JSON manifest needed.
// Set these in Cloudflare Pages → Settings → Environment Variables:
//   R2_BUCKET  — R2 bucket binding (set under "Functions" bindings, not env vars)
//   R2_PUBLIC_URL — your R2 public URL, e.g. https://pub-abc123.r2.dev

export async function onRequestGet({ env }) {
  if (!env.R2_BUCKET)    return err('R2_BUCKET binding not configured in Pages settings');
  if (!env.R2_PUBLIC_URL) return err('R2_PUBLIC_URL env var not set in Pages settings');

  const R2_PUBLIC = env.R2_PUBLIC_URL.replace(/\/$/, '');

  // List top-level "folders" under albums/ using delimiter
  const listed = await env.R2_BUCKET.list({ prefix: 'albums/', delimiter: '/' });
  const albums = [];

  for (const prefix of (listed.delimitedPrefixes || [])) {
    // prefix = "albums/my-album-slug/"
    const slug = prefix.replace(/^albums\//, '').replace(/\/$/, '');
    if (!slug) continue;

    let title  = slugToTitle(slug);
    let artist = '';
    let year   = '';

    // Optional meta.json — only needed if auto-inferred title is wrong
    // or you want to add artist/year. Format: { title, artist, year }
    const metaObj = await env.R2_BUCKET.get(`albums/${slug}/meta.json`);
    if (metaObj) {
      try {
        const meta = await metaObj.json();
        if (meta.title)  title  = meta.title;
        if (meta.artist) artist = meta.artist;
        if (meta.year)   year   = meta.year;
      } catch { /* ignore malformed meta.json */ }
    }

    albums.push({
      slug,
      title,
      artist,
      year,
      coverUrl: `${R2_PUBLIC}/albums/${slug}/cover.jpg`,
    });
  }

  return new Response(JSON.stringify({ albums }), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

// "dark-side-of-the-moon" → "Dark Side Of The Moon"
function slugToTitle(slug) {
  return slug
    .split(/[-_]/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function err(msg) {
  return new Response(JSON.stringify({ error: msg }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  });
}
