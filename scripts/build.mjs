// build.mjs — build the game into docs/ (the folder GitHub Pages serves)
// Run from the repo root:  node scripts/build.mjs [path/to/data.json]
// Default data: data/posters-data.json
//
// Data format: an array of [title, genreKey, description, tier, posterFile]
//   genreKey:   history | science | food | arts | culture | news | drama | indie | home
//   tier:       1 = national show (used in rounds), 2 = local station show
//   posterFile: path relative to docs/ (e.g. "posters/nova.jpg"); omit it for a generated cover
//
// The template is a page body without <html>/<head>. This script wraps it in a full
// document (doctype, charset, mobile viewport) so it renders correctly on phones.

import { readFile, writeFile, access } from 'node:fs/promises';

const dataPath = process.argv[2] || 'data/posters-data.json';
const template = await readFile('src/shelf-help.template.html', 'utf8');
const data = JSON.parse(await readFile(dataPath, 'utf8'));

if (!Array.isArray(data) || !data.length) throw new Error(`${dataPath} must be a non-empty array`);
if (!template.includes('__DATA__')) throw new Error('Template is missing the __DATA__ placeholder');

// Every poster the data names must exist in docs/
const missing = [];
for (const row of data) {
  if (row[4]) { try { await access(`docs/${row[4]}`); } catch { missing.push(row[4]); } }
}
if (missing.length) throw new Error(`Missing poster files in docs/:\n  ${missing.join('\n  ')}`);

// Split the template: <title>, <meta>, <link> and <style> go in <head>; the rest is the body
const bodyStart = template.indexOf('<div id="stage"');
if (bodyStart < 0) throw new Error('Template is missing <div id="stage">');
const head = template.slice(0, bodyStart).trim();
const body = template.slice(bodyStart).replace('__DATA__', JSON.stringify(data)).trim();

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0f1513">
<meta name="description" content="A relaxing 3D game: shelve public-TV DVDs into the right genre cubby.">
${head}
<style>html, body { margin: 0; }</style>
</head>
<body>
${body}
</body>
</html>
`;

await writeFile('docs/index.html', html);
console.log(`Built docs/index.html with ${data.length} shows from ${dataPath}`);
