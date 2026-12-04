# Shelf Help

A relaxing 3D game. A stack of public-TV DVDs just came back from the drop box: shelve each one in the right genre cubby, at your own pace (Zen) or against a two-minute clock (Easy, Medium, Hard).

Built with Three.js in a single page. No build tools needed to play.

![Shelf Help on a phone at dusk](screenshots/phone-zen-dusk.png)

## Play

- **Online:** https://ikopbs.github.io/shelfhelp/ (once GitHub Pages is turned on, see below)
- **Locally:** `npm run serve`, then open http://localhost:8765

Drag the case up onto a shelf, tap a shelf, or press its number key. The lightbulb switches Day, Dusk and Night lamp; the sliders button sets music, rain and effects volume.

## Project layout

| Path | What it is |
|---|---|
| `docs/` | The built game. This is the folder GitHub Pages serves. |
| `src/shelf-help.template.html` | Game source (CSS, HTML and script in one file). Edit this, then run `npm run build`. |
| `data/posters-data.json` | The 38 shows the game uses: title, genre, description, tier, poster file. |
| `scripts/` | `build.mjs` (template + data → `docs/index.html`) and the PBS data and poster fetch scripts. |
| `tools/screenshot.mjs` | Headless phone and desktop render check. |
| `HANDOFF.md` | Full project context: decisions, tested data facts, pitfalls, milestone plan. Read before changing things. |

## Publish on GitHub Pages

1. On GitHub, open the repo's **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Set the branch to **main** and the folder to **/docs**, then **Save**.
4. After a minute or two the game is live at https://ikopbs.github.io/shelfhelp/.

Every push to `main` that changes `docs/` updates the site.

## Credits and status

Prototype and possible PBS Games pitch by Iko Gabay. Show titles, genres and descriptions come from the PBS Media Manager staging catalog; show posters are © PBS and their producers and appear here for a prototype. Music and sound are generated live in the browser.
