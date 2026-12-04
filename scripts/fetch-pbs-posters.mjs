// fetch-pbs-posters.mjs — stopgap poster grab from pbs.org show pages for Shelf Help
// Uses the genres already in your staging shows.json. Requires Node 18+. No installs.
//
// Run (in the folder that has shows.json):  node fetch-pbs-posters.mjs
// Fewer shows:                              MAX_SHOWS=60 node fetch-pbs-posters.mjs
//
// For each national show it opens https://www.pbs.org/show/<slug>/, looks for the
// show's 2:3 poster, and falls back to the 16:9 show image. Images come from
// image.pbs.org already resized, so files stay small.
// Output:
//   posters/            one JPEG per show
//   posters.json        title -> { file, kind: "poster" | "wide", genre }
//   posters-report.txt  what was found per genre, plus misses
// Safe to re-run: images already in posters/ are skipped.
// Closed-alpha use only: these are official PBS show images.

import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';

const MAX_SHOWS = Number(process.env.MAX_SHOWS || 160);
const CONCURRENCY = 3;
const GENRES = {
  'history': 'history', 'science and nature': 'science', 'food': 'food', 'arts and music': 'arts',
  'culture': 'culture', 'news and public affairs': 'news', 'drama': 'drama', 'indie films': 'indie',
  'home and howto': 'home',
};
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Macintosh) ShelfHelpPrototype/1.0', Accept: 'text/html,application/xhtml+xml' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = async (p) => { try { await stat(p); return true; } catch { return false; } };
const safeName = (s) => s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'show';
const baseImage = (u) => { const m = u.match(/^(https?:\/\/image\.pbs\.org\/.*?\.(?:jpe?g|png))/i); return m ? m[1].replace(/^http:/, 'https:') : null; };

async function getText(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url, { headers: HEADERS, redirect: 'follow' });
      if (r.status === 404) return null;
      if (r.ok) return { html: await r.text(), finalUrl: r.url };
      if (r.status === 429 || r.status >= 500) { await sleep(1500 * attempt); continue; }
      return null;
    } catch { await sleep(1000 * attempt); }
  }
  return null;
}

function findImages(html) {
  const text = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
  const urls = [...new Set((text.match(/https?:\/\/image\.pbs\.org\/[^"'\s)<>\\]+/g) || []).map(baseImage).filter(Boolean))];
  const poster = urls.find((u) => /poster2x3/i.test(u)) || urls.find((u) => /poster/i.test(u));
  const og = (text.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i) || [])[1];
  const wide = urls.find((u) => /mezzanine16x9/i.test(u)) || (og && baseImage(og));
  return { poster, wide };
}

async function download(url, file) {
  const r = await fetch(url, { headers: { 'User-Agent': HEADERS['User-Agent'] } });
  if (!r.ok) throw new Error(`image ${r.status}`);
  const type = r.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error(`not an image (${type || 'no type'})`);
  const buf = Buffer.from(await r.arrayBuffer());
  await writeFile(file, buf);
  return buf.length;
}

async function main() {
  let data;
  try { data = JSON.parse(await readFile('shows.json', 'utf8')); }
  catch { console.error('Could not read shows.json. Run this in the folder that has it.'); process.exit(1); }

  // National shows only (staging marks local station shows with empty image URLs), spread across genres.
  const byGenre = {};
  for (const s of data.shows || []) {
    const g = GENRES[String(s.genre || '').toLowerCase()];
    const national = /\/(contentchannels|franchises|skylab-staging)\//.test(s.poster || '');
    if (!g || !national || !s.slug || /recursive deletion/i.test(s.title)) continue;
    (byGenre[g] ||= []).push({ title: s.title.trim(), slug: s.slug, genre: g });
  }
  const picks = []; let added = true;
  while (added && picks.length < MAX_SHOWS) {
    added = false;
    for (const g of Object.keys(byGenre)) { const s = byGenre[g].shift(); if (s && picks.length < MAX_SHOWS) { picks.push(s); added = true; } }
  }
  console.log(`Checking ${picks.length} shows on pbs.org…`);

  await mkdir('posters', { recursive: true });
  const out = {}, misses = [], counts = {}, seenImages = new Map();
  let done = 0, bytes = 0, i = 0;

  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (i < picks.length) {
      const s = picks[i++];
      try {
        const page = await getText(`https://www.pbs.org/show/${encodeURIComponent(s.slug)}/`);
        if (!page) throw new Error('show page not found');
        // pbs.org redirects retired shows to a hub page; that page's poster belongs to a different show
        if (!new URL(page.finalUrl).pathname.replace(/\/+$/, '').endsWith(`/show/${s.slug}`)) throw new Error('redirected to another page');
        const html = page.html;
        const { poster, wide } = findImages(html);
        const kind = poster ? 'poster' : wide ? 'wide' : null;
        if (!kind) throw new Error('no show image on page');
        const file = `posters/${safeName(s.slug)}.jpg`;
        const src = kind === 'poster' ? `${poster}.resize.512x768.jpg` : `${wide}.crop.768x432.jpg`;
        const key = poster || wide;
        if (seenImages.has(key)) throw new Error(`same image as ${seenImages.get(key)}`);
        seenImages.set(key, s.title);
        if (!(await exists(file))) bytes += await download(src, file);
        out[s.title] = { file, kind, genre: s.genre };
        counts[s.genre] = counts[s.genre] || { poster: 0, wide: 0 }; counts[s.genre][kind]++;
      } catch (e) { misses.push(`${s.title} (${s.slug}): ${e.message}`); }
      done++; process.stdout.write(`  ${done}/${picks.length} checked, ${Object.keys(out).length} images\r`);
      await sleep(250);
    }
  }));
  console.log('');

  await writeFile('posters.json', JSON.stringify(out, null, 2));
  const total = Object.keys(out).length, posters = Object.values(out).filter((o) => o.kind === 'poster').length;
  const report = [
    `Shows checked: ${picks.length}`,
    `Images saved: ${total} (${posters} posters, ${total - posters} wide images)`,
    `Downloaded this run: ${(bytes / 1024 / 1024).toFixed(1)} MB`,
    '',
    'Genre: posters / wide',
    ...Object.entries(counts).map(([g, c]) => `  ${g}: ${c.poster} / ${c.wide}`),
    ...(misses.length ? ['', `Misses (${misses.length}):`, ...misses.map((m) => '  ' + m)] : []),
  ].join('\n');
  await writeFile('posters-report.txt', report);
  console.log('\n' + report.split('\n').slice(0, 14).join('\n'));
  console.log('\nDone. Zip the posters folder and upload it here with posters.json and posters-report.txt.');
}

main().catch((e) => { console.error('\nFailed:', e.message); process.exit(1); });
