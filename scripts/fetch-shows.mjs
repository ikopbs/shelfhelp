// fetch-shows.mjs v2 — PBS Media Manager snapshot + poster download for Shelf Help
// Requires Node 18+. Works with no installs; if `sharp` is installed it also resizes posters.
//
// Run:            node fetch-shows.mjs
// Staging:        PBS_MM_BASE=https://media-staging.services.pbs.org/api/v1 node fetch-shows.mjs
// Fewer posters:  MAX_POSTERS=150 node fetch-shows.mjs
// Optional:       npm install sharp   (posters get resized to 512x768, ~40-80 KB each)
//
// Asks for your client ID and secret (they stay on your machine).
// Output:
//   shows.json        game data, each show has a `posterFile` when its poster downloaded
//   posters/          one JPEG per show, named by slug
//   report.txt        summary, including a CORS check on a real poster
//   sample-show.json  one raw API record
// Safe to re-run: posters already in posters/ are skipped.

import { writeFile, mkdir, stat } from 'node:fs/promises';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const BASE = process.env.PBS_MM_BASE || 'https://media.services.pbs.org/api/v1';
const MAX_PAGES = 120;
const MAX_POSTERS = Number(process.env.MAX_POSTERS || 400);
const CONCURRENCY = 6;
const TEST_ORIGIN = 'https://ikopbs.github.io';
const OUT_W = 512, OUT_H = 768;

const GENRES = {
  'history': 'history', 'science and nature': 'science', 'food': 'food', 'arts and music': 'arts',
  'culture': 'culture', 'news and public affairs': 'news', 'drama': 'drama', 'indie films': 'indie',
  'home and howto': 'home',
};

let sharp = null;
try { sharp = (await import('sharp')).default; } catch {}

async function getCreds() {
  let id = process.env.PBS_MM_CLIENT_ID, secret = process.env.PBS_MM_CLIENT_SECRET;
  if (!id || !secret) {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    id = id || (await rl.question('Media Manager client ID: ')).trim();
    secret = secret || (await rl.question('Media Manager client secret: ')).trim();
    rl.close();
  }
  if (!id || !secret) { console.error('Missing credentials.'); process.exit(1); }
  return 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, auth) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(url, { headers: { Authorization: auth, Accept: 'application/json' } });
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && attempt < 4) { await sleep(1000 * attempt); continue; }
    throw new Error(`${r.status} ${r.statusText} — ${url}`);
  }
}

function pickImage(images, patterns) {
  if (!Array.isArray(images)) return null;
  for (const p of patterns) {
    const hit = images.find((i) => p.test(i.profile || ''));
    if (hit) return hit.image || hit.url || null;
  }
  return null;
}
function isRealImage(url) {
  if (!url) return false;
  try { const u = new URL(url); return u.pathname.length > 1 && !/\.fake$/i.test(u.pathname); } catch { return false; }
}
const genreKey = (g) => { const n = !g ? null : typeof g === 'string' ? g : g.title || g.name || g.slug; return n ? GENRES[n.toLowerCase()] || null : null; };
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const safeName = (slug) => slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'show';

async function exists(p) { try { await stat(p); return true; } catch { return false; } }

async function downloadPoster(show) {
  const file = `posters/${safeName(show.slug)}.jpg`;
  if (await exists(file)) return { file, skipped: true };
  const r = await fetch(show.poster);
  if (!r.ok) throw new Error(`${r.status}`);
  const type = r.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error(`not an image (${type || 'no type'})`);
  let buf = Buffer.from(await r.arrayBuffer());
  if (sharp) buf = await sharp(buf).resize(OUT_W, OUT_H, { fit: 'cover' }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  await writeFile(file, buf);
  return { file, bytes: buf.length };
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

async function main() {
  const auth = await getCreds();
  console.log(`Source: ${BASE}`);
  console.log(sharp ? 'Resizing posters with sharp.' : 'sharp not installed: saving posters at original size (run `npm install sharp` to resize).');

  // 1. Shows
  let url = `${BASE}/shows/?page=1`;
  const raw = []; let pages = 0;
  while (url && pages < MAX_PAGES) {
    const json = await getJson(url, auth);
    raw.push(...(json.data || json.results || []));
    pages++; process.stdout.write(`  page ${pages}: ${raw.length} shows\r`);
    url = json.links?.next || json.next || null;
    if (url && !url.startsWith('http')) url = new URL(url, BASE).toString();
    await sleep(150);
  }
  console.log(`\nFetched ${raw.length} shows across ${pages} pages.`);

  const seen = new Set(), shows = [];
  for (const item of raw) {
    const a = item.attributes || item, genre = genreKey(a.genre), title = clean(a.title);
    if (!genre || !title || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    const poster = pickImage(a.images, [/poster2x3/i, /poster/i]);
    shows.push({ id: item.id, slug: a.slug || item.id, title, genre, description: clean(a.description_short), poster: isRealImage(poster) ? poster : null, posterFile: null });
  }

  // 2. Posters — spread the download budget across genres so small genres aren't crowded out
  await mkdir('posters', { recursive: true });
  const byGenre = {};
  for (const s of shows) if (s.poster) (byGenre[s.genre] ||= []).push(s);
  const queue = []; let added = true;
  while (added && queue.length < MAX_POSTERS) {
    added = false;
    for (const g of Object.keys(byGenre)) { const s = byGenre[g].shift(); if (s && queue.length < MAX_POSTERS) { queue.push(s); added = true; } }
  }
  let ok = 0, skipped = 0, failed = 0, bytes = 0; const failures = [];
  await pool(queue, CONCURRENCY, async (s) => {
    try { const res = await downloadPoster(s); s.posterFile = res.file; ok++; if (res.skipped) skipped++; else bytes += res.bytes; }
    catch (e) { failed++; failures.push(`${s.title}: ${e.message}`); }
    process.stdout.write(`  posters: ${ok} saved, ${failed} failed of ${queue.length}\r`);
  });
  console.log('');

  // 3. CORS check on a real poster
  let cors = 'not tested (no real poster URLs found)';
  const probe = queue.find((s) => s.posterFile);
  if (probe) {
    try {
      const r = await fetch(probe.poster, { method: 'HEAD', headers: { Origin: TEST_ORIGIN } });
      const acao = r.headers.get('access-control-allow-origin');
      cors = acao ? `OK (Access-Control-Allow-Origin: ${acao}) — direct loading possible` : 'No CORS header — use the bundled posters/ folder';
    } catch (e) { cors = `error: ${e.message}`; }
  }

  // 4. Write outputs
  const genres = {}, withPoster = {};
  for (const s of shows) { genres[s.genre] = (genres[s.genre] || 0) + 1; if (s.posterFile) withPoster[s.genre] = (withPoster[s.genre] || 0) + 1; }
  await writeFile('shows.json', JSON.stringify({ generatedAt: new Date().toISOString(), source: BASE, count: shows.length, genres, shows }, null, 2));
  await writeFile('sample-show.json', JSON.stringify(raw[0] || {}, null, 2));
  const report = [
    `Source: ${BASE}`,
    `Shows fetched: ${raw.length}`,
    `Shows with a genre: ${shows.length}`,
    `Shows with a real poster URL: ${shows.filter((s) => s.poster).length}`,
    `Posters saved: ${ok} (${skipped} already on disk), failed: ${failed}`,
    `New poster data: ${(bytes / 1024 / 1024).toFixed(1)} MB${sharp ? ' (resized)' : ' (original size)'}`,
    `Poster CORS: ${cors}`,
    '',
    'Genre: shows / with poster',
    ...Object.entries(genres).sort((a, b) => b[1] - a[1]).map(([g, n]) => `  ${g}: ${n} / ${withPoster[g] || 0}`),
    ...(failures.length ? ['', 'Failed posters (first 20):', ...failures.slice(0, 20).map((f) => '  ' + f)] : []),
  ].join('\n');
  await writeFile('report.txt', report);
  console.log('\n' + report + '\n\nDone. Zip the posters folder and upload it with shows.json and report.txt.');
}

main().catch((e) => { console.error('\nFailed:', e.message); process.exit(1); });
