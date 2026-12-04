# CLAUDE.md — Shelf Help

Read `HANDOFF.md` first. It has the decisions, tested data facts, pitfalls and the milestone plan.

## Project
Relaxing 3D DVD-sorting game with PBS show posters. Prototype and possible PBS Games pitch. Owner: Iko Gabay (Principal Designer at PBS; a designer, not a developer).

## Working with Iko
- Give exact commands to paste, one step at a time, and say what output to expect.
- Never ask for API keys or secrets in chat. Keys live in `.env` (git-ignored).
- Iko prefers direct, candid feedback over validation.
- After UI work, show a screenshot or describe the visible change.

## Run
- Play locally: `npm run serve`, then open http://localhost:8765 (must be HTTP, not file://).
- Rebuild after editing `src/shelf-help.template.html` or `data/posters-data.json`: `npm run build`. Commit `docs/` with the source change.
- Render check: `npm run check` (needs Playwright; slow).

## Rules
- `docs/` is what GitHub Pages serves (branch `main`, folder `/docs`). Never hand-edit `docs/index.html`; edit the template and build.
- The repo is public, and Iko chose (Dec 4, 2026) to include the official PBS posters in it.
- Posters must be same-origin: image.pbs.org sends no CORS header. Never hotlink them.
- Check downloaded or scraped posters for duplicates before using them.
- Keep the generated-cover fallback working.
- One milestone per branch or PR; update `HANDOFF.md` when a decision changes.

## Status log
- 2026-11-03: Prototype complete in single-file form (Three.js r128). 38 verified posters. Waiting on production Media Manager keys.
- 2026-11-12: New front-on "Back Room" view (cubby wall, neon sign, counter stack) replaced the top-down tabletop. Old view kept in `src/archive/`.
- 2026-12-04: Moved into github.com/ikopbs/shelfhelp; build now outputs a full HTML document to `docs/` for GitHub Pages.
- 2026-12-04: GitHub Pages live at https://ikopbs.github.io/shelfhelp/. Planned next (see HANDOFF.md): M1 modularize, then M6 room and window, M7 opening animation, M8 TV trailers.
