# MyCAD

**Light, touch-first 2D CAD for civil engineers** – drains, earth-retaining systems, retaining walls, road elements,
steel sections. Runs in any modern browser (phone, tablet, desktop) and as a Windows desktop program.
The official version runs at **[mycad.work](https://mycad.work)**.

This repository is the open-source core of MyCAD, licensed under the
**GNU Affero General Public License v3.0** ([LICENSE](LICENSE)).

## What's inside

| Folder | What it is |
|---|---|
| `web/` | The whole drawing app: one `index.html` (plain HTML/CSS/JavaScript, HTML canvas, no framework, no build step), service worker for offline use, DWG worker |
| `desktop/` | Windows version (Electron): opens files from Explorer, native Save dialogs, offline DWG conversion, Start menu / "Open with" registration |
| `tests/` | Automated tests (Node + Playwright) |
| `docs/` | Self-hosting notes |

Features: Workspace and **layouts** (paper sheets A4–A0 with viewports at different scales, title block with fields,
scale bar, north arrow, true-scale PDF plot); layer **lineweights and linetypes**; lines, polylines, rectangles, circles,
arcs, ellipses, text, leaders; linear / aligned / continuous / angle / radius
dimensions (associative) with named dimension and text styles; trim, extend, offset, fillet, chamfer, array, hatch,
revision cloud by points, stretch, break, lengthen, divide, measure, mirror, rotate, scale, join, explode, group, match
properties; quick select, select similar, find and replace, copy / paste with base point, purge; chainage, spot levels,
slope labels, area tables; own typed commands, keys, styles and templates; object snaps and polar tracking;
distance / coordinates / area measuring; typed
coordinates (`X,Y`, `@dx,dy`, `distance<angle`); layers; grid, snaps, ortho; photo and PDF backgrounds with perspective
straightening; a parametric library (steel H-sections and beams, sheet piles, cofferdams, SBP walls, D-walls,
retaining walls, vehicle impact guardrails, concrete barriers); DXF open and save (AutoCAD R12+); opening AutoCAD
`.dwg` files through GNU LibreDWG; image / PDF export; keyboard commands in AutoCAD style; optional accounts, cloud
saves and live multi-user sessions (Supabase).

Units are millimetres. Drawings are saved in the browser (IndexedDB), as `.dxf` (with the full MyCAD drawing embedded
in DXF comment lines) or as `.mycad` files.

## Run it

```bash
# web: any static file server
python3 -m http.server 8080 --directory web      # then open http://localhost:8080

# Windows desktop version (needs Node 22; builds on Windows, or on Linux for the portable zip)
cd desktop && npm install && npm run sync && npm start
npm run dist                                     # Setup .exe + portable .exe in desktop/dist
```

Accounts, cloud saves and live sessions are off until `web/config.js` holds the address and publishable key of
your own Supabase project – see [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md).

## Tests

```bash
node tests/dxf-reader-test.mjs                   # DXF / DWG reader
python3 tests/serve.py &                         # serves web/ at http://localhost:8890/mycad/
python3 tests/library-test.py                    # + commands-, dimensions-, styles-, pc10-, libpack-, release-test.py (Playwright)
cd desktop && ELECTRON=path/to/electron node tests/desktop-test.mjs
```

Version history: [CHANGELOG.md](CHANGELOG.md). Windows downloads: [mycad.work/download](https://mycad.work/download/)
(files from this repository's GitHub Releases).

## Contributing

Bug reports and pull requests are welcome. Before your first pull request is merged you sign the
[Contributor License Agreement](CLA.md) – the CLA bot asks you in the pull request, and signing is one comment.
See [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: see [SECURITY.md](SECURITY.md).

## Licence, name and logo

- Code: **AGPL-3.0-only**. If you run a modified MyCAD for other people over a network, you must offer them the source
  code of your version (AGPL section 13). MyCAD has a *File → Source code* link for this; keep it pointing at your source.
- **"MyCAD" and the MyCAD and Myformulas.net logos are trademarks** of Hoang Le Minh (Myformulas.net) and are **not** licensed under the
  AGPL. Forks must use a different name and logo – see [TRADEMARKS.md](TRADEMARKS.md).
- Third-party software and notices: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- Some library content of the official mycad.work service (standard details of public agencies) is not part of this
  repository.

AutoCAD and DWG are registered trademarks of Autodesk, Inc. MyCAD reads and writes files in the DWG and DXF formats but
is not affiliated with, endorsed by or sponsored by Autodesk. See [TRADEMARKS.md](TRADEMARKS.md#third-party-trademarks).

Copyright © 2026 Hoang Le Minh (Myformulas.net)
