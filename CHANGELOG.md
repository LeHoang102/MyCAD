# Changelog

## MyCAD 1.0.0 – first public version (15 Dec 2026)

The first public release of MyCAD for Windows, and the same features in the web app. It holds everything below
"Initial revision", plus:

**Working faster**
- **Properties** are no longer a button: with objects selected, a Properties table sits below the action buttons.
  Its title line folds it to one line (arrow at the end); PR or Ctrl+1 unfolds it. Remembered on PC and phone.
- **Space (and Enter) finish, they do not cancel**: Polyline / Line / dimensions end the current object and stay in the
  command for the next one; Space again ends the command; Space with nothing running repeats the last command.
- **Command settings in the top bar** while a command runs: layer, linetype, lineweight (drawing commands), text style
  and height (Text, Leader), dimension style (dimensions), pattern (Hatch).
- **Side bars (PC)**: fold the command bar to icons, put it left, top or right; fold or pin the action bar.
- **Your own typed commands and key combinations**: Help → *Commands and shortcuts* (F1) lists every command; change
  its letters or keys there, export / import them. The shortcut panel shows your letters.
- **Your own styles for all drawings, and templates**: File → *Templates and my styles*. "My styles" (text and
  dimension styles) go into every drawing you start or open; a template also holds layers, settings and layouts with
  title blocks; a default template starts new drawings and can also be applied when opening someone else's drawing.
  Same names: MyCAD asks once whether to keep the drawing's or use yours. Kept with your account when logged in.
- **Object snaps** one by one (Settings → Object snaps; F3 all on / off), new **perpendicular, tangent, nearest**
  and **node** snaps, **polar tracking** (F10, angle steps 5°–90°), intersections with circles.

**Drawing and editing**
- **Revision cloud by points** like a polyline (C closes, U undoes a point); reshape it later by moving its corner
  grips; arc length in Properties. Rectangle mode still there.
- **Associative dimensions**: dimensions made on object points follow when the object moves or changes (radius and
  diameter follow their circle).
- **Stretch** (S), **Break** (BR, also "at one point"), **Lengthen** (LEN: difference, total, percent),
  **Divide** (DIV) and **Measure** (ME) with points or ticks, **Point** (PO).
- **Quick select** (QS) with filters: type, layer, colour, linetype, lineweight, text / dimension style, block name
  and values (text, height, length, area, radius with = ≠ < > contains), new / add / remove. **Select similar**.
- **Find and replace** (Ctrl+F) in text, leaders, dimension text and block attributes – whole drawing, this space or
  the selection; zoom to each result; Replace all is one undo step.
- **Copy and paste between drawings with a base point** (Ctrl+C, Ctrl+Shift+C, Ctrl+V, paste to original
  coordinates) – also between tabs and windows; layers and styles come along.
- **Purge** (PU) unused layers, text styles and dimension styles.
- Civil: **chainage** along an alignment (CH k+mmm), **spot levels** (typed or from a datum), **slope labels**
  (1:n, %, °), **area table** of the selected shapes with total and CSV (Excel) export.

**AutoCAD drawings**
- **Dimensions stay dimensions**: linear, aligned, angular, radius and diameter dimensions are read as MyCAD
  dimensions with their dimension style (sizes × DIMSCALE) and text override, instead of loose lines.
- **Blocks stay blocks**: each INSERT becomes one named block (insertion point, scale, rotation shown in Properties),
  attributes inside it; explode to edit the parts.
- **Hatches** keep AutoCAD's own pattern lines (exact look); polyline boundaries where only some vertices have a
  bulge were read wrongly and are fixed. Points are read.

**Windows program**
- **Update in place**: File → *Update MyCAD* (offered when a new version is out, or *Check for updates*) downloads the
  new installer, checks it against the release's SHA256SUMS, installs it over the existing MyCAD and starts it again.
  Drawings, settings and recent files stay. Running a newer Setup by hand also updates in place.
- Help menu; **Send feedback** with an optional error log and drawing (crash notices point to it).

**Web**
- Drop drawings, photos or PDFs on the window to open them; recent drawings in the File menu.
- Windows: one *Recent* list in the File menu – files on the computer first, then drawings saved only inside MyCAD (marked).

## MyCAD for Windows 1.0.0 – initial revision (14 Dec 2026)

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
