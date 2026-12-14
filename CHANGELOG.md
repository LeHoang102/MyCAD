# Changelog

## MyCAD for Windows 1.0.0 – initial release (14 Dec 2026)

First public version of the PC software, built from this repository.

**Workspace and layouts**
- The drawing area is called the **Workspace** (model space). **Layouts** are paper sheets (A4–A0, portrait or
  landscape): tabs at the bottom left (*Workspace · Layout1 · + Layout*), or the *Layout* menu (on phones: *Sheet ▾*).
- **Viewports** show the Workspace on the sheet at their own scale (1:1 … 1:10000 or custom). Several viewports with
  different scales on one sheet. Move / resize with grips; Properties: scale, centre, size, lock; *Pan inside*
  (drag, mouse wheel zooms), *Fit the drawing*. New viewports pick a standard scale that fits the drawing. Command MV.
- **Title block** with fields `{SCALE}`, `{DATE}`, `{SHEET}`, `{DRAWING}` that fill in by themselves; **scale bar**
  (follows the viewport scale) and **north arrow**.
- **Plot to PDF** at true scale (100 %, sheet size), one layout or all layouts in one PDF, monochrome and plotted
  lineweights optional. Command PLOT / PRINT.
- Layouts are saved with the drawing (MyCAD files and the project embedded in DXF). DXF export holds the Workspace.

**Lineweights and linetypes**
- Layer menu: lineweight (0.00–2.00 mm) and linetype (Continuous, Dashed, Hidden, Center, Phantom, Dot, Dash dot,
  Border, Divide) per layer. Properties: per-object override (By layer) and linetype scale.
- Settings → Lines: linetype scale for the Workspace, *Show line weights*. On layouts and in plots dash lengths and
  lineweights are paper millimetres.
- DXF: LTYPE table, layer and object linetypes, `$LTSCALE`; AutoCAD linetypes and lineweights are read from DXF / DWG.

**Drawing and measuring**
- Arc through 3 points (A), Ellipse (EL), Match properties (MA), Distance (DI), Point coordinates (ID), Area (AA).
- Typed points while drawing: `X,Y`, `@dx,dy`, `distance<angle`, or a distance along the cursor direction.

**Windows program**
- Library packs: official builds load extra library items (the agency standard details) from mycad.work; they are not
  part of the open source.
- Checks once a day for a newer version (GitHub Releases) and offers the download page.
- Autosaved copies on disk every 2 minutes (File → *Autosaved copies…*).
- Web links open in the web browser; the web version's "Download PC version" link is hidden in the program.
- Opens AutoCAD DWG files (GNU LibreDWG), DXF and `.mycad` from Explorer; native Save dialogs; recent files; Start menu
  and "Open with" registration; works offline.

## Open-source core – 14 Dec 2026
Published under the AGPL-3.0 from the mycad.work release R70, without the agency standard-detail library.
