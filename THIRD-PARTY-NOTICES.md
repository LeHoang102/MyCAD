# Third-party software and notices

MyCAD's own code is licensed under the GNU AGPL-3.0 (see LICENSE). It uses the following independent software,
each under its own licence. None of it is modified.

| Software | Used for | Licence | How it is used |
|---|---|---|---|
| **GNU LibreDWG** – WebAssembly build `@mlightcad/libredwg-web` 0.9.10 | Opening `.dwg` files | GNU GPL v3 or later | Runs as a separate program in its own Web Worker (`web/dwg/dwg-worker.js`); MyCAD sends it the DWG bytes and receives DXF text. Downloaded from jsDelivr when a DWG is first opened (desktop: cached on the computer, or bundled with `npm run prefetch`). Source: https://www.gnu.org/software/libredwg/ and https://github.com/mlightcad/libredwg-web – details in `web/dwg/THIRD-PARTY-NOTICES.txt` |
| **pdf.js** 2.16.105 (Mozilla) | PDF backgrounds | Apache License 2.0 | Loaded from cdnjs when a PDF is inserted |
| **jsPDF** 2.5.1 | PDF export | MIT | Loaded from cdnjs when exporting to PDF |
| **Electron** 45 (desktop only) | Windows program | MIT; Chromium components under their licences (`LICENSES.chromium.html` in the program folder) | Runtime of the desktop version |
| **Instrument Sans**, **Roboto** (Google Fonts) | Interface and drawing text | SIL Open Font License 1.1 / Apache 2.0 | Loaded from Google Fonts |
| **Supabase** (optional) | Accounts, cloud saves, live sessions | – (service) | Plain HTTPS / WebSocket calls, no SDK; only when `web/config.js` is filled in |
| **CLA Assistant Lite** (GitHub Action) | Contributor agreement signatures | Apache 2.0 | Repository workflow only |

THIS THIRD-PARTY SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.

AutoCAD and DWG are registered trademarks of Autodesk, Inc. MyCAD is not affiliated with, endorsed by or sponsored by
Autodesk. MicroStation and DGN are trademarks of Bentley Systems, Inc.
