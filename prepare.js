#!/usr/bin/env node
// prepare.js — scans an album folder and auto-generates manifest.json
// Also updates a local albums-index.json you upload once to R2.
//
// Usage:
//   node prepare.js <path-to-album-folder>
//
// Example:
//   node prepare.js "C:/Music/my-first-album"

const fs   = require('fs');
const path = require('path');

const R2_PUBLIC  = 'https://pub-33c76e4a3ed44f69a77bbd901389d940.r2.dev';
const INDEX_FILE = path.join(__dirname, 'albums-index.json');

// ─── validate input ───────────────────────────────────────────────────────────

const albumPath = process.argv[2];
if (!albumPath) {
  console.error('\nUsage: node prepare.js <path-to-album-folder>\n');
  process.exit(1);
}

const albumDir  = path.resolve(albumPath);
const albumSlug = path.basename(albumDir);

if (!fs.existsSync(albumDir) || !fs.statSync(albumDir).isDirectory()) {
  console.error(`\nFolder not found: ${albumDir}\n`);
  process.exit(1);
}

// ─── read folder ──────────────────────────────────────────────────────────────

const files = fs.readdirSync(albumDir);

if (!files.find(f => f.toLowerCase() === 'cover.jpg')) {
  console.error('\nNo cover.jpg found. Add your cover image as cover.jpg and re-run.\n');
  process.exit(1);
}

const mp3s = files
  .filter(f => /\.mp3$/i.test(f))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

if (!mp3s.length) {
  console.error('\nNo MP3 files found in this folder.\n');
  process.exit(1);
}

// ─── read optional meta.json ──────────────────────────────────────────────────
// Create a meta.json in the album folder to override the auto-inferred title,
// or to add artist and year. Format: { "title": "...", "artist": "...", "year": 2026 }

let title  = slugToTitle(albumSlug);
let artist = '';
let year   = new Date().getFullYear();

const metaPath = path.join(albumDir, 'meta.json');
if (fs.existsSync(metaPath)) {
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (meta.title)  title  = meta.title;
    if (meta.artist) artist = meta.artist;
    if (meta.year)   year   = meta.year;
  } catch {
    console.error('Warning: meta.json is not valid JSON — using inferred values instead.');
  }
}

// ─── build tracks ─────────────────────────────────────────────────────────────

const tracks = mp3s.map((file, i) => ({
  number:   extractNumber(file) || i + 1,
  title:    extractTitle(file),
  audioUrl: `${R2_PUBLIC}/albums/${albumSlug}/${encodeURIComponent(file)}`,
}));

// ─── write manifest.json into the album folder ────────────────────────────────

const manifest = {
  slug:     albumSlug,
  title,
  artist,
  year,
  coverUrl: `${R2_PUBLIC}/albums/${albumSlug}/cover.jpg`,
  tracks,
};

fs.writeFileSync(
  path.join(albumDir, 'manifest.json'),
  JSON.stringify(manifest, null, 2)
);

// ─── update local albums-index.json ──────────────────────────────────────────

let index = { albums: [] };
if (fs.existsSync(INDEX_FILE)) {
  try {
    index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
  } catch {
    index = { albums: [] };
  }
}

// Replace existing entry for this slug (re-running updates it)
index.albums = index.albums.filter(a => a.slug !== albumSlug);
index.albums.push({ slug: albumSlug, title, artist, year,
  coverUrl: `${R2_PUBLIC}/albums/${albumSlug}/cover.jpg` });

fs.writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2));

// ─── print results ────────────────────────────────────────────────────────────

console.log(`\nAlbum: ${title}${artist ? ' — ' + artist : ''}${year ? ' (' + year + ')' : ''}`);
console.log(`Slug:  ${albumSlug}`);
console.log(`\nTracks (${tracks.length}):`);
tracks.forEach(t => console.log(`  ${String(t.number).padStart(2, '0')}. ${t.title}`));

console.log('\nGenerated:');
console.log(`  ${path.join(albumDir, 'manifest.json')}`);
console.log(`  ${INDEX_FILE}`);

console.log('\nNow upload to R2:');
console.log(`  This folder  →  albums/${albumSlug}/`);
console.log(`  albums-index.json  →  albums/index.json`);
console.log('');

// ─── helpers ─────────────────────────────────────────────────────────────────

function slugToTitle(slug) {
  return slug.split(/[-_]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function extractNumber(filename) {
  const m = filename.match(/^(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

function extractTitle(filename) {
  let name = filename.replace(/\.[^.]+$/, '');
  name = name.replace(/^\d+\s*[-._]+\s*/, '').replace(/^\d+\s+/, '');
  if (/^[a-z0-9][-_a-z0-9]*$/.test(name)) {
    name = name.split(/[-_]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
  return name.trim() || filename;
}
