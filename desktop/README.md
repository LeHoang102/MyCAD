# MyCAD for Windows

The Windows version of MyCAD. It runs the same `../web/index.html` as the web app inside Electron 45, plus what a
browser cannot do. Licence: AGPL-3.0 (see `../LICENSE`); name and icons are trademarks (see `../TRADEMARKS.md`).

## What it adds to the web app

| Feature | How |
|---|---|
| Opening AutoCAD `.dwg` files | The web app's DWG import is switched on. GNU LibreDWG (WebAssembly, unmodified, GPL-3.0+) runs in its own worker and turns the file into DXF for MyCAD's DXF reader. The converter is cached on the PC after first use, or bundled with `npm run prefetch`. |
| Open from Explorer | Double-click / "Open with" / drag onto the window / command line; each file in a new drawing tab. One window: a second start hands its files to the first. |
| Save to a file | File → *Save to file…* (Ctrl+Shift+S) writes `.dxf` (with the embedded MyCAD drawing) or `.mycad`; later Ctrl+Shift+S saves straight back. A DXF from another program is never overwritten without the Save dialog. |
| Windows dialogs, recent files | Every save/export uses the Windows Save dialog; File menu → *Recent files*. |
| Offline | App files are local; pdf.js, jsPDF, LibreDWG and fonts are cached in `%APPDATA%\MyCAD\cdn-cache` (or bundled). |
| Start menu, desktop, Open-with | Offered at first start; File → *Windows file types…* (current user, no admin rights). |
| Google login | Opens in the user's own browser and returns through `http://127.0.0.1:53682/cb` (add it to your Supabase redirect URLs). |
| Close protection | Asks before closing with unsaved drawings. |
| Updating in place | Daily check of the latest GitHub Release. File → *Update MyCAD* downloads `MyCAD-Setup-<new>.exe`, checks its SHA-256 against the release's `SHA256SUMS.txt`, runs it silently (`/S --updated --force-run`) – the NSIS installer replaces the existing installation in its folder and starts MyCAD again; user data in `%APPDATA%\MyCAD` stays. The portable `.exe` opens the download page instead. |
| Safety | No Node access in the page (context isolation + sandbox); only the small `window.mycadDesktop` API in `preload.js`. Writes only to files the user chose or MyCAD's own files; web links open in the default browser. |

## Folders

```
main.js            Electron main process (window, files, dialogs, offline cache, Windows registration, Google login)
preload.js         the window.mycadDesktop API
desktop/desktop.js page-side part, inserted at the end of MyCAD's script block by the sync script
scripts/sync-web.mjs     copy ../web → app/ and apply the desktop patches (stops if one no longer fits)
scripts/prefetch-cdn.mjs download pdf.js, jsPDF, LibreDWG and fonts into cdn-seed/ (fully offline build)
scripts/make-portable.py portable zip from the official Electron Windows zip (works on Linux, no Wine)
scripts/pe_resources.py  sets MyCAD.exe's icon and name for make-portable.py
build/icon.ico     program icon (trademark – replace it in a fork)
tests/desktop-test.mjs   end-to-end checks with Playwright's Electron driver
```

## Build

```bash
npm install
npm run sync            # ../web → app/
npm start               # run it
npm run dist            # Setup .exe and portable .exe in dist/ (on Windows, or via the GitHub workflow)
```

Without npm or Windows: download `electron-v45.x.x-win32-x64.zip` from the Electron releases, then
`node scripts/sync-web.mjs ../web && python3 scripts/make-portable.py electron-v45.x.x-win32-x64.zip`.

Releases: push a tag `v1.2.3` – `.github/workflows/windows-build.yml` builds on GitHub's Windows machines and attaches
the files and `SHA256SUMS.txt` to a draft GitHub Release. Code signing (removes Windows' "Windows protected your PC"
warning): repository secrets `CSC_LINK` (base64 .pfx) and `CSC_KEY_PASSWORD`.

## Not included (yet)
- Saving as DWG (LibreDWG's writer is experimental; MyCAD saves DXF, which AutoCAD opens).
- DGN (MicroStation) files.
- Silent background updates (MyCAD asks before it updates).

AutoCAD and DWG are registered trademarks of Autodesk, Inc. MyCAD is not affiliated with Autodesk; "DWG" names the
file format only (see `../TRADEMARKS.md`).
