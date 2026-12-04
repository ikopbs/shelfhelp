# Shelf Help — project handoff

**Owner:** Iko Gabay (Principal Designer, PBS Product Development) · **Status:** working prototype, public repo · **Updated:** Dec 4, 2026

Read this before changing anything. It records what was proven, what was decided, and the problems already solved, so you don't rediscover them.

---

## 1. What this is

A relaxing 3D sorting game. You stand at the returns counter of a video-store back room. A walnut cubby unit hangs on the wall, one cubby per genre, with the genre carved into each cubby's front lip. The returns stack sits on the counter; the top case is propped up facing you, showing a real PBS show poster. Sort it into the right cubby, at your own pace (Zen) or against a two-minute clock (Timed: Easy, Medium, Hard).

- **Who it's for:** a possible pitch for **PBS Games** (pbs.org/games), where Iko is one of the designers. Started as a closed-alpha work experiment.
- **The one job:** make sorting PBS shows calm, tactile and satisfying, with a light discovery angle (each round ends with a list of the shows you shelved).
- **Platform:** web, phone-first, also works with mouse and keyboard.

**Verdict:** feasible, and it works end to end. The hard part is data, not the game: the staging Media Manager API has no real poster images, PBS's image server sends no CORS header, and the stopgap pbs.org scrape needed manual cleanup. Production Media Manager keys solve most of this.

## 2. Decisions already made (do not re-litigate)

1. **View is front-on (the "Back Room"),** decided Nov 12, 2026. It replaced the original top-down tabletop with crates; that version is kept in `src/archive/shelf-help-v3-tabletop.template.html`.
2. **Objects are DVD cases:** poster on the front, title on the spine. In the stack the spines face you; shelved cases stand face-out like a new-release wall.
3. **Sort by genre,** using Media Manager's genre field. Alphabetical, decade and franchise modes were considered and parked.
4. **Two modes:** **Zen** (no clock, endless, six cubbies) and **Timed** (two minutes; Easy, Medium, Hard).
5. **Phone-first.** Drag the case onto a cubby, tap a cubby, or press its number key.
6. **Visual style is cozy original, not PBS chrome:** a video-store back room at dusk. Fonts: Bricolage Grotesque (display), Atkinson Hyperlegible (body), Oswald (labels and engraving), Young Serif (generated covers), Yellowtail (neon sign). Single deliberate dark look.
7. **Covers are not color-coded by genre,** or the game turns into color matching.
8. **The genre name is carved into each cubby's front lip** (from Iko's reference: a box with "genre" engraved on its front). A small chip in each cubby's corner shows its number key and count. Spare grid cells get wooden doors with brass knobs so the unit always looks complete.
9. **Music is generated live** in Web Audio (lo-fi keys, pad, bass, vinyl crackle) with optional rain. Reward chimes are in the same key.
10. **Lighting modes:** Day, Dusk (default), Night lamp. The lightbulb button cycles them; the settings sheet has music, rain and effects volume.
11. **Hosting:** public repo `ikopbs/shelfhelp`, served by GitHub Pages from `main` → `/docs`. On Dec 4, 2026 Iko chose to include the 38 official PBS posters in the public repo and site.

### Context from earlier corrections
- The Media Manager API **does** return poster URLs (`show-poster2x3` image profile). Only the **staging** server points them at placeholder images. Production keys return real `image.pbs.org` URLs.
- Iko does **not** have production keys yet. Don't build anything that assumes them.
- Iko is a designer, not a developer: give exact commands to paste, one step at a time, and never ask for secrets in chat.

## 3. Proven facts about the data (tested, not assumed)

### Media Manager API (staging)
- Base: `https://media-staging.services.pbs.org/api/v1` (production: `https://media.services.pbs.org/api/v1`).
- Auth: HTTP Basic with client ID and secret. Iko's keys are **staging**; production returned **401**.
- `GET /shows/?page=N`, JSON:API style: `data[]`, `links.next`. 2,000 shows came back in 80 pages.
- Fields used: `attributes.title`, `slug`, `genre` (object or string; use its title), `description_short`, `images[]` with `profile` and `image`.
- Image profiles seen: `show-poster2x3`, `show-mezzanine16x9`, `show-logo`, `show-white-logo`, `show-color-logo`, `show-stack-image`, `show-background-image`.
- **Staging images are placeholders.** Poster URLs end in `.jpg.fake` or are the bare `https://image-staging.pbs.org/`. Only about 7 of 630 point at a real image.
- `description_short` is often **cut off at about 90 characters**, mid-word. Trim to the last whole word and add "…".
- Genre names vary in case ("Drama", "drama"). Lower-case them before mapping.
- Genre counts (staging, shows with a genre): news 125, history 125, culture 114, arts 94, science 79, food 46, indie 16, home 16, drama 15.
- Some staging genres are odd, but they're the API's labels: *Rick Steves' Europe* is Science & Nature, *The Good Stuff* is Food.

### image.pbs.org
- **No CORS header.** Tested with `curl -IL -H "Origin: https://ikopbs.github.io"` on a real staging poster: HTTP 200, `image/jpeg`, CloudFront, no `access-control-allow-origin`. Browsers won't let WebGL use these images directly, so **posters must be downloaded and served from the same site as the game** (`docs/posters/`). Re-run this check on a production URL when keys arrive.
- The server **resizes on request** with URL suffixes: `<image>.jpg.resize.512x768.jpg` and `<image>.jpg.crop.768x432.jpg`.

### pbs.org show pages (stopgap poster source)
- `https://www.pbs.org/show/<slug>/` pages include the show's `show-poster2x3` URL.
- **Pitfall that already bit:** retired slugs **redirect to a genre or hub page**, and that page's first poster belongs to a different show. The first scrape returned 95 files but only 39 distinct images (every Food show got *America's Test Kitchen*, every News show got *PBS News Hour*). `scripts/fetch-pbs-posters.mjs` now rejects redirected pages and repeated images. Still check results with `md5sum` before using them.
- The 39 distinct images were matched by hand to the shows they actually show. *Plotlines* was dropped because its genre wasn't certain. Result: **38 verified posters** in `docs/posters/`.
- Verified coverage by genre: history 8, news 5, arts 5, culture 5, indie 5, drama 4, food 3, home 2, science 1. **That's why there's no Science & Nature cubby right now** (only *NOVA*).
- Descriptions for shows that had none were written by hand in `data/posters-data.json`.

## 4. How the code works

Everything lives in `src/shelf-help.template.html`: CSS, HTML sheets, then one script. `scripts/build.mjs` injects `data/posters-data.json` at `__DATA__`, wraps the result in a full HTML document (doctype, charset, mobile viewport) and writes `docs/index.html`.

- **Rendering:** Three.js **r128** from cdnjs (UMD build, global `THREE`). ACES filmic tone mapping, sRGB output, PCF soft shadows from **one** shadow-casting `SpotLight` (the "key"). Everything else is cheap: hemisphere light, a cool fill, a warm front point light, a neon point light, plus CSS overlays for vignette and film grain.
- **Camera:** looks straight down −z with no tilt, so screen↔world mapping on any z plane is exact (`ndcToY`, `yToNdc`, `hitZ`).
- **Room set:** plaster wall and beadboard wainscot (painted canvas textures, tiled), chair rail, wooden counter. A tiny generated environment map (`PMREMGenerator` on a few bright panels) gives glossy reflections without any image files.
- **Neon sign:** "Shelf Help" drawn in Yellowtail to a canvas, additive blending with a halo plane. It is redrawn after fonts load, and has a rare soft flicker (off under reduced motion).
- **Cases:** `BoxGeometry(1.35, 0.14, 1.9)`. Material order is +x, −x, +y, −y, +z, −z; the **cover is on +y** and the **spine on −x**. Covers are drawn to 512×720 canvases (poster cover-fit plus a sheen), cached by title in `coverCache`, disposed between rounds. Glossy `MeshPhysicalMaterial` with clearcoat.
- **Generated-cover fallback:** if a show has no poster or the image fails, `makeCover()` draws an original cover from the title. Keep this path.
- **Cubbies:** `layout()` picks the column count with the largest case size (`chooseGrid`), sizes cubbies with `cubbyMetrics`, and places the unit between the neon band and the held case. `makeCubby()` builds the frame and the engraved front rail (canvas texture plus bump map); `emissive` on the rail shows drag hover (warm), the Zen hint (green pulse) and a short glow after a correct sort.
- **Shelved cases** stand face-out, leaning back slightly (`SHELF_LEAN`), newest in front, up to `kmax` per cubby.
- **Returns stack:** up to `PILE_MAX` cases lie flat on the counter, spines facing you; the top case is lifted and propped up (`PRESENT_LEAN`) in `restPose()`.
- **Input:** drag the held case (it shrinks a little and tilts with speed), tap a cubby (raycast), number keys, Escape to pause.
- **Rules:** correct = 100 + streak bonus (up to +60); correct on a retry = 60. A wrong drop bounces back; Timed costs 5 seconds. Finishing early adds 5 points per second left. Stars come from completion and first-try accuracy. Best score per level is saved in `localStorage` (`shelfhelp:*`, wrapped in try/catch).
- **Levels** (`LEVELS`): Easy = History, Arts & Music, News (12 shows). Medium adds Drama, Indie Films (20). Hard adds Culture, Food and hides descriptions (28). Zen = History, Arts, News, Drama, Indie, Culture, endless.
- **Audio** (`Sound`): one `AudioContext`, created on the first tap (browsers block audio before a gesture). Effects, music (lowpass plus generated-reverb send) and rain (filtered noise loops) → compressor → master. Music: Cmaj9, Am9, Fmaj9, G6/9, two bars each, 68 BPM, 150 ms look-ahead scheduler. Suspends when the tab is hidden.
- **Lighting presets** (`LIGHTS`): day, dusk, night ease over about a second (light intensities, key cone width, exposure, neon, vignette, dust motes, rail glow).

## 5. Known pitfalls (already solved; don't regress)

1. **Hidden sheets still blocked taps** because `.sheet-wrap { display: grid }` beat the `hidden` attribute. Fix: `[hidden] { display: none !important; }`.
2. **Tween callbacks that start new tweens were dropped.** `runTweens()` swaps the list before iterating.
3. **Fonts must load before drawing canvas textures,** or covers, engravings and the neon render in fallback fonts. Boot waits on `document.fonts.load()` (with a timeout) and redraws the neon.
4. **Textures need same-origin images.** Opening `index.html` from disk (`file://`) taints the canvas; always serve over HTTP.
5. **Covers cached before posters loaded stayed generated.** After posters load, the menu clears the cache and rebuilds.
6. **The idle bob fought the lift animation** on the held case. `state.liftUntil` holds the bob until the lift finishes.
7. **The title card changing height mid-round moved the layout.** `.now` has a fixed minimum height; short landscape screens hide the description.
8. **Pages without a viewport meta render at desktop width on phones.** The template has no `<head>`; `build.mjs` adds doctype, charset and viewport. Earlier zip downloads lacked this.
9. **Headless screenshots need SwiftShader flags** and are slow. Keep checks short.

## 6. Build plan

**Next up (Iko's priority, Dec 4, 2026):** M1, then M6 → M7 → M8. M2–M5 fit in around them; M3 is blocked on keys.

### M0 — Repo, local run and Pages ✅ (Dec 4, 2026)
- Repo created, `npm run build` writes `docs/`, `npm run serve` plays locally, render check passes on phone and desktop with no console errors.
- GitHub Pages is on and the game is live at https://ikopbs.github.io/shelfhelp/.

### M1 — Modularize (no behavior change)
- Move to **Vite** with plain ES modules: `src/data`, `src/audio`, `src/scene` (renderer, lights, room, cubbies, cases), `src/game` (state, rules, levels), `src/ui` (HUD, sheets), `src/styles.css`. Keep the single-file template until parity is confirmed.
- Load `three` from npm, **pinned**. Upgrade r128 → current as its own commit: `outputEncoding` → `outputColorSpace`, `texture.encoding` → `colorSpace`, and retune `LIGHTS` (light units change under physically correct lighting).
- Have Vite build into `docs/` (or switch Pages to a GitHub Actions deploy) so hosting keeps working.
- **Why first:** M6–M8 need Three.js add-ons (glTF and texture loaders, CSS3DRenderer) that are much easier to use from npm with modules than from the single-file template.
- **Done when:** side-by-side screenshots match the current build on phone and desktop, with no console errors.

### M2 — Data pipeline in the repo
- Read secrets from `.env` (`npm run fetch:shows`); write outputs into `data/` and `docs/posters/` (the scripts currently write to the folder they're run from).
- Add `scripts/verify-posters.mjs` that fails on duplicate image hashes and on posters without a matching show.
- Normalize genres, trim cut-off descriptions and drop test records (such as "Recursive deletion") in one place.
- **Done when:** one command regenerates data and posters from staging, and the verify step passes.

### M3 — Production keys (blocked until Iko has them)
- Run `fetch-shows.mjs` against production and re-run the CORS check on a production poster.
- Restore **Science & Nature** and **Home & How-To** cubbies once coverage allows (aim for at least 6 posters per genre used in Easy and Medium).
- Mark national vs. local shows from real data; use local shows only in Hard.
- **Done when:** every level draws only real posters, and no show repeats within a round.

### M4 — Device quality
- Test touch drag on real iPhone and Android. Tune the drop radius and the tap-vs-drag threshold.
- Hold 60 fps in Zen on a mid-range phone. Levers: shadow map size (already 1024 on small screens), pixel ratio cap, fewer dust motes, `MeshStandardMaterial` for shelved cases.
- **Done when:** 60 fps on a mid-range phone and drag feels right to Iko.

### M5 — Polish
- One or two props on the counter to fill the lower half on desktop (if M6 hasn't already solved it).
- Optional real music: a CC0 lo-fi loop as an alternative to the generated music. Keep generated music as the default.
- Accessibility: focus management in sheets, a screen-reader announcement for each sort result.
- **Done when:** Iko signs off on a build to show the PBS Games team.

### M6 — A real room with a window
Iko wants the back room to read as a clear 3D room, with a window.
- Build the full room: floor, side walls, ceiling, a doorway (needed for M7), and a window. Keep the gameplay camera and layout math exactly as they are; the new geometry sits around them.
- **Textures first:** replace the code-generated plaster, paneling and wood with CC0 textures from Poly Haven (color, roughness, normal maps). Serve them from `docs/` (same-origin rule). This is the cheap, big quality jump. A room modeled in Blender and exported as glTF is the fallback if textures alone don't get there; ask Iko before going that route.
- **The window motivates the lighting:** Day, Dusk and Night show a matching sky outside (painted backdrop plane behind the window opening). Rain on the glass when the rain slider is up. Fake light shafts through the window (additive planes) so the dust motes read as real.
- Portrait phones: the window will be off-screen during play; its light must still read.
- Keep one shadow-casting light (M4's performance budget).
- **Done when:** screenshots at phone and desktop, in all three lighting modes, read as a room; 60 fps target unchanged.

### M7 — Opening animation
Iko's idea: on load, the player walks into the room and the camera settles on a big heap of returned DVDs on the floor, establishing what the game is about.
- A 4–6 second camera move: doorway → into the room → hold on the floor heap → rise to the cubby wall as the first case lifts off the counter stack. It ends exactly on the gameplay camera pose, then hands over; gameplay code is unchanged.
- The floor heap is new set dressing for the opening; the counter stack stays the gameplay stack ("the next few pulled from the heap").
- Posters and fonts load during the opening, so it replaces loading time rather than adding to it.
- Full version on the first visit (remember in `localStorage`, wrapped in try/catch); tap or any key skips it; shorter on later visits. Under `prefers-reduced-motion`, a fade instead of a camera move.
- **Done when:** it plays smoothly on a real phone, can be skipped, and the handover to gameplay has no visible jump.

### M8 — TV trailers (discovery)
Iko's idea: drop a case into a TV (with a DVD player, not a VCR, so it matches the cases) and the show's trailer plays, turning the game into a discovery tool for PBS shows.
- **Placement:** a small TV on the counter beside the stack, so it works on phones. A TV half off the edge of the frame only works on desktop.
- **Interaction:** the TV is one more drop target. Drop → screen flickers on with static → trailer plays → static when it ends. The case returns to the stack after.
- **Where:** Zen mode and the end-of-round list ("Watch trailer"). Not in Timed rounds.
- **Playback:** the PBS partner player is an iframe, and an iframe can't be painted onto a WebGL texture. Use Three.js `CSS3DRenderer` to place the player iframe in front of the TV screen, lined up with it. Detect play/end through the player's `postMessage` events (the open-source `pbs-partner` library on npm does this). Works on GitHub Pages; it will not work inside a Claude artifact.
- **Prototype first** with 3–5 trailers whose partner-player embed codes Iko copies from pbs.org, to test whether the interaction feels good. Then wire up Media Manager preview assets once production keys arrive (M3).
- **Open before building against real video:** confirm with the PBS video team that the partner player may be embedded on a github.io site; some players restrict which sites can embed them.
- **Done when:** the prototype trailers play from the TV on phone and desktop, and the game returns cleanly to sorting afterward.

### Later ideas (not MVP)
Video Store mode (alphabetical shelving), By Decade, logo-only hard mode, seeded daily challenge, station-localized stack.

## 7. Repo map

| Path | What it is |
|---|---|
| `docs/index.html`, `docs/posters/`, `docs/.nojekyll` | Built game, served by GitHub Pages. Don't hand-edit `index.html`. |
| `src/shelf-help.template.html` | Game source with the `__DATA__` placeholder. |
| `src/archive/shelf-help-v3-tabletop.template.html` | The earlier top-down tabletop view, for reference. |
| `data/posters-data.json` | The 38 verified shows used by the game. |
| `data/staging-shows-raw.json`, `staging-report.txt`, `staging-sample-show.json` | Raw staging pull and one raw API record. |
| `data/pbs-scrape-report.txt` | Report from the first pbs.org scrape (before the redirect fix). |
| `scripts/build.mjs` | Template + data → `docs/index.html`. |
| `scripts/fetch-shows.mjs` | Media Manager pull: shows, poster download, CORS check. Ready for production keys. |
| `scripts/fetch-pbs-posters.mjs` | Stopgap poster grab from pbs.org, with the redirect and duplicate fixes. |
| `tools/screenshot.mjs` | Headless phone and desktop render check (`npm run check`). |
| `screenshots/` | Reference renders of the current build. |

## 8. Open questions
1. Production Media Manager keys: who issues them, and when?
2. Rights: the public repo and site now show official PBS poster art. Confirm that's fine if the game is shown beyond the design team.
3. Name: "Shelf Help" is a working title. PBS Games may want its own.
4. Genre set: keep Media Manager genres as they are, or curate friendlier bins for players?
5. TV trailers (M8): may the PBS partner player be embedded on a github.io site?
