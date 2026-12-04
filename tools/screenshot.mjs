// screenshot.mjs — headless render check for Shelf Help (phone + desktop)
// Setup once:  npm i -D playwright && npx playwright install chromium
// Run:         npm run serve   (in another terminal), then  node tools/screenshot.mjs
// WebGL in headless Chromium needs the SwiftShader flags below. It is slow: keep runs short.

import { chromium } from 'playwright';

const URL = process.env.URL || 'http://localhost:8765/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
for (const [name, viewport, start, light] of [
  ['phone', { width: 390, height: 844 }, '#play-zen', 'dusk'],
  ['desktop', { width: 1280, height: 800 }, '[data-level="medium"]', 'night'],
]) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  // silence audio and pick a lighting mode for the run
  await page.addInitScript((l) => { try { localStorage.setItem('shelfhelp:settings', JSON.stringify({ music: 0, rain: 0, sfx: 0, light: l })); } catch (e) {} }, light);
  await page.goto(URL);
  await page.waitForTimeout(5000); // fonts + posters
  await page.click(start);
  await page.waitForTimeout(1200);
  // sort a few cases into the right cubby
  for (let i = 0; i < 4; i++) {
    const key = await page.evaluate(() => state.current ? state.bins.findIndex((b) => b.genre === state.current.userData.show[1]) + 1 : 0);
    if (key) await page.keyboard.press(String(key));
    await page.waitForTimeout(1700);
  }
  await page.screenshot({ path: `screenshots/check-${name}.png` });
  console.log(name, errors.length ? errors.join(' | ') : 'no errors');
}
await browser.close();
