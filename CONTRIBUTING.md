# Contributing to MyCAD

Thank you for helping. MyCAD is used by working engineers, so stability and small, well-tested changes matter more
than size.

## Before you start
- **Bugs:** open an issue with steps to reproduce, the device and browser (or Windows version), and if possible the
  drawing (`.dxf` / `.mycad`) – remove anything confidential first.
- **New features:** open an issue first to agree on the idea. MyCAD keeps a deliberately small, touch-friendly
  interface; not every AutoCAD feature belongs in it.
- **Security problems:** do not open a public issue – see [SECURITY.md](SECURITY.md).

## Contributor License Agreement
Every contributor signs the [MyCAD CLA](CLA.md) once, before the first pull request is merged. The CLA bot comments on
your pull request; reply with `I have read the CLA Document and I hereby sign the CLA`. You keep your copyright; the CLA
lets the maintainer ship your work in MyCAD under the AGPL-3.0 and other licences (for example in the official
mycad.work service).

## Rules for changes
1. **One file app.** `web/index.html` holds the whole app (HTML, CSS, JavaScript) with no framework and no build step.
   Keep it that way; large optional parts (like the DWG worker) go in separate files loaded only when used, and are
   added to `web/sw.js` so they work offline.
2. **Light on the web.** The start page must stay small (target ≤ 150 KB gzipped). No new runtime dependencies from
   npm in the web app; libraries are loaded on demand from a CDN, with a version pinned.
3. **Touch and keyboard.** Every command must work with a finger (tap / swipe / pinch, the on-screen tool bars) and
   with an AutoCAD-style keyboard alias. Add new aliases to the shortcut table.
4. **Units are millimetres, y up.** Drawings must stay readable by older and newer versions: add fields, don't rename
   or remove them; give defaults for missing fields.
5. **DXF round trip.** Anything you add to a drawing must be written to DXF (so AutoCAD shows it) and come back
   complete through the embedded MyCAD project (`999` / `MYCAD:` lines).
6. **Tests.** Add or update a test in `tests/` (Playwright for UI, Node for pure functions) and run all tests before
   you open the pull request. For the desktop version also run `desktop/tests/desktop-test.mjs`.
7. **Content you may share.** Don't add drawings, standard details, tables or text copied from standards, public
   agencies, manufacturers, clients or employers unless their licence allows redistribution under the AGPL – say where
   it comes from in the pull request.
8. **Trademarks.** Follow [TRADEMARKS.md](TRADEMARKS.md), including the project rule for the word "DWG": it names the
   file format only, never a product or feature name.
9. **Style.** Match the surrounding code (compact JavaScript, short user-facing prompts such as "Base point", British
   spelling in the interface). User-facing text has no explanations inside commands – keep prompts short.

## Pull requests
- Branch from `main`, keep the change focused, describe what and why, and add a screenshot for visible changes.
- The maintainer may edit your pull request before merging.
