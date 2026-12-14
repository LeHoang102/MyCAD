import fs from 'fs';
/* R68d – MyCAD DXF reader (also used for DWG after conversion): ellipse, spline, hatch with holes and edge boundaries,
   dimensions, MTEXT formatting, attributes, MINSERT, mirrored blocks, multileaders, code pages, skipped-type report.
   The reader is taken straight from public/mycad/index.html.  Run: node tests/mycad-dxf-test.mjs */
const html = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const a = html.indexOf('/* ---------- R68d: DXF reader'), b = html.indexOf('/* ---------- saving, opening, export');
if (a < 0 || b < a) throw new Error('DXF reader block not found in index.html');
const src = html.slice(a, b);
const pre = `const TAU=Math.PI*2,LS=1.4;const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
function arcPts(c,r,a0,sw,n){const k=n||Math.max(8,Math.ceil(Math.abs(sw)/(Math.PI/24))),o=[];for(let j=0;j<=k;j++){const a=a0+sw*j/k;o.push([c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)])}return o}
function inPoly(q,P){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if(((a[1]>q[1])!==(b[1]>q[1]))&&(q[0]<(b[0]-a[0])*(q[1]-a[1])/(b[1]-a[1])+a[0]))c=!c}return c}`;
const api = new Function(pre + src + ';return {parseDXF,dxfDecode,mtextStr,dxfStr,aciCol,bspline,keyhole,polyArea}')();
const { dxfDecode, mtextStr, aciCol, polyArea } = api;
/* MyCAD 1.0 keeps blocks as groups: the older checks look at the drawn parts, so they read the flattened list */
const fl = e => e.t === 'gr' ? e.items.flatMap(fl) : [e];
const parseRaw = api.parseDXF;
const parseDXF = t => { const r = parseRaw(t); if (!r) return r; const o = r.flatMap(fl); for (const k of ['skip', 'layers', 'space', 'cut', 'dsty']) o[k] = r[k]; return o; };
let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL', m) } };
const near = (a, b, t = 1e-6) => Math.abs(a - b) < t;
const D = (...pairs) => pairs.flat().join('\n');
const ent = (t, ...kv) => { const o = ['0', t]; for (let i = 0; i < kv.length; i += 2) o.push(String(kv[i]), String(kv[i + 1])); return o.join('\n') };
const dxf = (ents, blocks = '', tables = '') => ['0', 'SECTION', '2', 'HEADER', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', tables, '0', 'ENDSEC', '0', 'SECTION', '2', 'BLOCKS', blocks, '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ents, '0', 'ENDSEC', '0', 'EOF'].filter(x => x !== '').join('\n');
const blk = (name, base, ents, fl = 0) => [ent('BLOCK', 8, 0, 2, name, 70, fl, 10, base[0], 20, base[1], 30, 0), ents, ent('ENDBLK', 8, 0)].filter(Boolean).join('\n');
const bb = P => P.reduce((m, q) => [Math.min(m[0], q[0]), Math.min(m[1], q[1]), Math.max(m[2], q[0]), Math.max(m[3], q[1])], [1e9, 1e9, -1e9, -1e9]);

// 1. basic + layers table
{ const t = [ent('TABLE', 2, 'LAYER'), ent('LAYER', 2, 'WALL', 70, 0, 62, 1), ent('LAYER', 2, 'HIDE', 70, 0, 62, -3), ent('LAYER', 2, 'FRZ', 70, 1, 62, 5), ent('ENDTAB')].join('\n');
  const r = parseDXF(dxf([ent('LINE', 8, 'WALL', 10, 0, 20, 0, 11, 100, 21, 0), ent('CIRCLE', 8, 'HIDE', 10, 5, 20, 5, 40, 2)].join('\n'), '', t));
  ok(r.length === 2 && r[0].t === 'ln' && r[1].t === 'ci' && r[1].r === 2, 'line + circle');
  ok(r.layers.WALL.col === 1 && !r.layers.WALL.off && r.layers.HIDE.off && r.layers.FRZ.off, 'layer table: colour, off, frozen'); }
// 2. ellipse full + arc part, mirrored extrusion
{ const r = parseDXF(dxf([ent('ELLIPSE', 8, 0, 10, 0, 20, 0, 11, 100, 21, 0, 40, 0.5, 41, 0, 42, Math.PI * 2), ent('ELLIPSE', 8, 0, 10, 0, 20, 0, 11, 0, 21, 50, 40, 0.4, 41, 0, 42, Math.PI / 2)].join('\n')));
  const b = bb(r[0].pts); ok(r[0].t === 'pl' && r[0].cl && near(b[2], 100, 1e-6) && near(b[3], 50, 0.2), 'full ellipse 100 × 50');
  const q = r[1].pts; ok(!r[1].cl && near(q[0][0], 0) && near(q[0][1], 50) && near(q.at(-1)[0], -20, 1e-6) && near(q.at(-1)[1], 0, 1e-6), 'quarter ellipse ends right'); }
// 3. spline (clamped cubic through control polygon) + fit-point only
{ const ctrl = [[0, 0], [10, 20], [30, 20], [40, 0]]; const K = [0, 0, 0, 0, 1, 1, 1, 1];
  const r = parseDXF(dxf([ent('SPLINE', 8, 0, 70, 8, 71, 3, 72, 8, 73, 4, ...K.flatMap(k => [40, k]), ...ctrl.flatMap(p => [10, p[0], 20, p[1], 30, 0])), ent('SPLINE', 8, 0, 70, 0, 71, 3, 74, 3, 11, 0, 21, 0, 11, 5, 21, 5, 11, 10, 21, 0)].join('\n')));
  const P = r[0].pts, m = P[Math.floor(P.length / 2)]; ok(near(P[0][0], 0) && near(P.at(-1)[0], 40) && near(m[0], 20, 0.5) && near(m[1], 15, 0.5), 'Bezier spline mid point (20, 15)');
  ok(r[1].pts.length === 3, 'fit-point spline'); }
// 4. MTEXT formatting, continuation (code 3), attachment top-left
{ const r = parseDXF(dxf(ent('MTEXT', 8, 0, 10, 0, 20, 100, 40, 5, 71, 1, 3, '{\\fArial|b1;Pile cap }', 1, 'P1\\PØ600 %%c1200 \\S1^2; 30%%d \\U+00B1')));
  ok(r[0].t === 'tx' && r[0].s === 'Pile cap P1\nØ600 ⌀1200 1/2 30° ±', 'MTEXT text cleaned: ' + JSON.stringify(r[0].s));
  ok(near(r[0].p[1], 95), 'MTEXT top-left → baseline one height down'); }
// 5. INSERT with rotation, scale, nested, attribs, minsert array, mirrored (210 -Z)
{ const b = blk('B1', [10, 10], [ent('LINE', 8, 0, 10, 10, 20, 10, 11, 20, 21, 10), ent('CIRCLE', 8, 'X', 10, 10, 20, 10, 40, 1)].join('\n'));
  const r = parseDXF(dxf([ent('INSERT', 8, 'L1', 2, 'B1', 10, 100, 20, 0, 41, 2, 42, 2, 50, 90, 66, 1), ent('ATTRIB', 8, 'L1', 10, 1, 20, 2, 40, 3, 1, 'TAG-1', 2, 'T', 70, 0), ent('ATTRIB', 8, 'L1', 10, 1, 20, 2, 40, 3, 1, 'HIDDEN', 2, 'H', 70, 1), ent('SEQEND', 8, 'L1'),
    ent('INSERT', 8, 0, 2, 'B1', 10, 0, 20, 0, 70, 3, 71, 2, 44, 50, 45, 30), ent('INSERT', 8, 0, 2, 'B1', 10, 0, 20, 0, 210, 0, 220, 0, 230, -1)].join('\n'), b));
  ok(r[0].t === 'ln' && near(r[0].a[0], 100) && near(r[0].b[0], 100) && near(r[0].b[1], 20) && r[0].ln === 'L1' && r[1].ln === 'X' && r[1].r === 2, 'insert rotated 90°, ×2, layer 0 inherits');
  ok(r[2].t === 'tx' && r[2].s === 'TAG-1' && !r.some(e => e.s === 'HIDDEN'), 'visible attribute only');
  ok(r.filter(e => e.t === 'ci').length === 1 + 6 + 1, 'MINSERT 3 × 2');
  const mir = r.at(-2); ok(near(mir.a[0], 0) && near(mir.b[0], -10), 'mirrored insert (extrusion −Z)'); }
// 6. DIMENSION via its block, missing block counted
{ const b = blk('*D1', [0, 0], [ent('LINE', 8, 0, 10, 0, 20, 0, 11, 0, 21, 10), ent('MTEXT', 8, 0, 10, 50, 20, 12, 40, 2.5, 71, 8, 1, '1000')].join('\n'));
  const r = parseDXF(dxf([ent('DIMENSION', 8, 'DIM', 2, '*D1', 10, 100, 20, 10, 70, 32), ent('DIMENSION', 8, 'DIM', 2, '*D9')].join('\n'), b));
  ok(r.length === 2 && r[0].ln === 'DIM' && r[1].s === '1000' && r.skip.DIMENSION === 1, 'dimension drawn from its block, missing one counted'); }
// 7. HATCH: polyline boundary with a hole (solid), edge boundary with line + arcs (ANSI31), scale and angle
{ const sq = (x, y, w) => [[x, y], [x + w, y], [x + w, y + w], [x, y + w]];
  const pathPl = P => [92, 3, 72, 0, 73, 1, 93, P.length, ...P.flatMap(p => [10, p[0], 20, p[1]]), 97, 0];
  const r = parseDXF(dxf([ent('HATCH', 8, 'H', 10, 0, 20, 0, 30, 0, 2, 'SOLID', 70, 1, 71, 0, 91, 2, ...pathPl(sq(0, 0, 100)), ...pathPl(sq(40, 40, 20)), 75, 0, 76, 1, 98, 0),
    ent('HATCH', 8, 'H', 2, 'ANSI31', 70, 0, 71, 0, 91, 1, 92, 1, 93, 4, 72, 1, 10, 0, 20, 0, 11, 100, 21, 0, 72, 2, 10, 100, 20, 50, 40, 50, 50, 270, 51, 90, 73, 1, 72, 1, 10, 100, 20, 100, 11, 0, 21, 100, 72, 2, 10, 0, 20, 50, 40, 50, 50, 90, 51, 270, 73, 1, 97, 0, 75, 0, 76, 1, 52, 30, 41, 10, 77, 0, 78, 1)].join('\n')));
  const h = r[0]; ok(h.t === 'ha' && h.pat === 'solid' && h.pts.length === 4 + 4 + 2, 'solid hatch with hole joined into one boundary');
  ok(near(Math.abs(polyArea(h.pts)), 100 * 100 - 20 * 20, 1e-6), 'area with hole = 9600');
  const g = r[1], b2 = bb(g.pts); ok(g.pat === 'ansi31' && near(g.sc, 31.75) && g.ang === 30 && near(b2[0], -50, 0.5) && near(b2[2], 150, 0.5), 'stadium boundary from line/arc edges, ANSI31 ×10 at 30°: ' + JSON.stringify(b2)); }
// 7b. clockwise arc edge (73 = 0)
{ const r = parseDXF(dxf(ent('HATCH', 8, 0, 2, 'SOLID', 70, 1, 91, 1, 92, 1, 93, 2, 72, 1, 10, -50, 20, 0, 11, 50, 21, 0, 72, 2, 10, 0, 20, 0, 40, 50, 50, 0, 51, 180, 73, 0, 97, 0)));
  const b = bb(r[0].pts); ok(near(b[1], -50, 0.5) && near(b[3], 0, 1e-6), 'clockwise arc edge goes below the line (half disc y ≤ 0): ' + JSON.stringify(b)); }
// 8. SOLID, LEADER, POLYLINE with bulge, skipped types, paper space fallback, invisible
{ const r = parseDXF(dxf([ent('SOLID', 8, 0, 10, 0, 20, 0, 11, 10, 21, 0, 12, 0, 22, 10, 13, 10, 23, 10), ent('LEADER', 8, 0, 10, 0, 20, 0, 10, 5, 20, 5, 10, 10, 20, 5),
  ent('POLYLINE', 8, 0, 66, 1, 70, 0), ent('VERTEX', 8, 0, 10, 0, 20, 0, 42, 1), ent('VERTEX', 8, 0, 10, 10, 20, 0), ent('SEQEND'), ent('3DSOLID', 8, 0), ent('IMAGE', 8, 0), ent('POINT', 8, 0, 10, 1, 20, 1), ent('LINE', 8, 0, 60, 1, 10, 0, 20, 0, 11, 1, 21, 1)].join('\n')));
  ok(r[0].t === 'ha' && r[0].pts.length === 4 && near(Math.abs(polyArea(r[0].pts)), 100), 'SOLID → filled square (corner order 1-2-4-3)');
  ok(r[1].t === 'pl' && r[1].pts.length === 3, 'leader line');
  const arc = r[2].pts; ok(arc.length > 5 && near(Math.min(...arc.map(q => q[1])), -5, 0.05), 'polyline vertex bulge → half circle below');
  ok(r.skip['3DSOLID'] === 1 && r.skip.IMAGE === 1 && !r.skip.POINT && r.length === 4 && r[3].t === 'po', 'skipped types counted, points kept (MyCAD 1.0), invisible line left out');
  const p = parseDXF(dxf([ent('LINE', 8, 0, 67, 1, 10, 0, 20, 0, 11, 1, 21, 0)].join('\n'))); ok(p.length === 1 && p.space === 'paper', 'paper space used only when model space is empty'); }
// 9. MULTILEADER text + leader line
{ const r = parseDXF(dxf(ent('MULTILEADER', 8, 0, 300, 'CONTEXT_DATA{', 40, 1, 10, 50, 20, 50, 41, 3, 304, 'PILE P1', 12, 52, 22, 53, 302, 'LEADER{', 10, 50, 20, 50, 304, 'LEADER_LINE{', 10, 0, 20, 0, 305, '}', 303, '}', 301, '}')));
  ok(r.length === 2 && r[0].t === 'pl' && r[0].pts.length === 2 && r[1].s === 'PILE P1' && near(r[1].h, 3), 'multileader: line to the landing + text'); }
// 10. code pages
{ const vn = new Uint8Array([0x30, 0x0a, 0xd0, 0xe3]); ok(dxfDecode(new TextEncoder().encode('0\nÀ€')) === '0\nÀ€', 'UTF-8 kept');
  const t = new TextEncoder().encode('  9\n$DWGCODEPAGE\n  3\nANSI_1258\n'); const m = new Uint8Array([...t, 0xd0, 0xe3]); ok(dxfDecode(m).endsWith('Đă'), 'ANSI_1258 Vietnamese');
  ok(aciCol(7) === 'ink' && aciCol(1).startsWith('#') && /^#[0-9a-f]{6}$/.test(aciCol(134)) && aciCol(256) === null, 'ACI colours'); }
// 11. cap & non-uniform circle
{ const b = blk('E', [0, 0], ent('CIRCLE', 8, 0, 10, 0, 20, 0, 40, 10)); const r = parseDXF(dxf(ent('INSERT', 8, 0, 2, 'E', 10, 0, 20, 0, 41, 2, 42, 1), b));
  const q = bb(r[0].pts); ok(r[0].t === 'pl' && near(q[2], 20) && near(q[3], 10), 'circle in a 2 × 1 insert becomes an ellipse');
  const many = Array.from({ length: 1200 }, (_, i) => ent('LINE', 8, 0, 10, i, 20, 0, 11, i, 21, 1)).join('\n'); ok(parseDXF(dxf(many)).length === 1200, '1200 lines'); }
// 12. MLINE (2 lines at ±0.5 offsets), ARC_DIMENSION block, POINT inside a block not counted, 3DLINE
{ const b = blk('*D2', [0, 0], [ent('LINE', 8, 0, 10, 0, 20, 0, 11, 1, 21, 0), ent('POINT', 8, 'Defpoints', 10, 0, 20, 0)].join('\n'));
  const r = parseDXF(dxf([ent('MLINE', 8, 0, 40, 1, 70, 0, 71, 1, 72, 2, 73, 2, 10, 0, 20, 0, 11, 0, 21, 0, 12, 1, 22, 0, 13, 0, 23, 1, 74, 2, 41, -0.5, 41, 0, 75, 0, 74, 2, 41, 0.5, 41, 0, 75, 0, 11, 10, 21, 0, 12, 1, 22, 0, 13, 0, 23, 1, 74, 2, 41, -0.5, 41, 0, 75, 0, 74, 2, 41, 0.5, 41, 0, 75, 0),
    ent('ARC_DIMENSION', 8, 0, 2, '*D2'), ent('3DLINE', 8, 0, 10, 0, 20, 5, 11, 3, 21, 5)].join('\n'), b));
  ok(r[0].t === 'pl' && near(r[0].pts[0][1], -0.5) && near(r[1].pts[1][0], 10) && near(r[1].pts[1][1], 0.5), 'multiline drawn as its two lines');
  ok(r[2].t === 'ln' && !r.skip.POINT && r[3].t === 'ln' && near(r[3].b[0], 3), 'arc dimension block, block points quiet, 3DLINE'); }
// PC 1.0: linetypes and lineweights of layers and objects
{ const t = [ent('TABLE', 2, 'LAYER'), ent('LAYER', 2, 'AXES', 70, 0, 62, 1, 6, 'CENTER2', 370, 35), ent('ENDTAB')].join('\n');
  const r = parseDXF(dxf([ent('LINE', 8, 'AXES', 10, 0, 20, 0, 11, 100, 21, 0), ent('LINE', 8, 'AXES', 6, 'ACAD_ISO02W100', 370, 50, 48, 2, 10, 0, 20, 5, 11, 100, 21, 5)].join('\n'), '', t));
  ok(r.layers.AXES.lt === 'CENTER2' && r.layers.AXES.lw === 35, 'layer linetype and lineweight read');
  ok(!r[0].lt && r[1].lt === 'DASHED' && r[1].lw === 0.5 && r[1].lts === 2, 'object linetype (ISO name), lineweight, linetype scale'); }
// 15. MyCAD 1.0: blocks stay blocks (named group, insertion data, attributes inside)
{ const b = blk('PILE', [0, 0], [ent('CIRCLE', 8, 0, 10, 0, 20, 0, 40, 300), ent('LINE', 8, 0, 10, -300, 20, 0, 11, 300, 21, 0)].join('\n'));
  const r = parseRaw(dxf([ent('INSERT', 8, 'PILES', 2, 'PILE', 10, 1000, 20, 500, 50, 90, 66, 1), ent('ATTRIB', 8, 'PILES', 10, 1000, 20, 900, 40, 100, 1, 'P12', 2, 'MARK', 70, 0), ent('SEQEND', 8, 'PILES'), ent('LINE', 8, 0, 10, 0, 20, 0, 11, 1, 21, 0)].join('\n'), b));
  const g = r[0];
  ok(r.length === 2 && g.t === 'gr' && g.name === 'PILE' && g.ln === 'PILES' && g.blk && near(g.blk.p[0], 1000) && near(g.blk.r, Math.PI / 2), 'INSERT kept as one block group: ' + JSON.stringify(r.map(e => e.t)));
  ok(g.items.length === 3 && g.items.some(e => e.t === 'ci' && e.ln === 'PILES') && g.items.some(e => e.t === 'tx' && e.s === 'P12' && e.at === 'MARK'), 'block parts and attribute inside the group'); }
// 16. MyCAD 1.0: dimensions become MyCAD dimensions with the style's sizes
{ const t = [ent('TABLE', 2, 'DIMSTYLE'), ent('DIMSTYLE', 2, 'CIVIL', 70, 0, 40, 100, 41, 2.5, 42, 1, 44, 1.5, 140, 2.5, 142, 0, 144, 1, 271, 0), ent('ENDTAB')].join('\n');
  const r = parseRaw(dxf([ent('DIMENSION', 8, 'DIM', 2, '*D1', 3, 'CIVIL', 10, 0, 20, 800, 13, 0, 20 + 3, 0, 14, 5000, 24, 0, 70, 32, 50, 0),
    ent('DIMENSION', 8, 'DIM', 2, '*D2', 3, 'CIVIL', 1, 'L = <>', 10, 0, 20, 500, 13, 0, 23, 0, 14, 3000, 24, 4000, 70, 33),
    ent('DIMENSION', 8, 'DIM', 2, '*D3', 10, 100, 20, 100, 15, 400, 25, 500, 70, 36),
    ent('DIMENSION', 8, 'DIM', 2, '*D4', 10, 0, 20, 0, 15, 200, 25, 0, 70, 35),
    ent('DIMENSION', 8, 'DIM', 2, '*D5', 13, 0, 23, 0, 14, 100, 24, 0, 15, 0, 25, 0, 10, 0, 20, 100, 16, 70, 26, 70, 70, 34)].join('\n'), '', t));
  const [li, al, ra, di, an] = r;
  ok(li.t === 'dm' && near(li.d, 0) && near(li.o, 800) && li.b[0] === 5000 && li.dsn === 'CIVIL', 'linear dimension: ' + JSON.stringify(li));
  ok(al.t === 'dm' && al.d === undefined && al.ov === 'L = <>' && near(al.o, 300, 1e-6), 'aligned dimension with text override: ' + JSON.stringify(al));
  ok(ra.t === 'rd' && near(ra.r, 500) && !ra.dia && di.t === 'rd' && di.dia && near(di.r, 100), 'radius and diameter');
  ok(an.t === 'an' && near(an.rr, Math.hypot(70, 70)) && near(an.c[0], 0) && near(an.c[1], 0), 'angular dimension (2 lines): ' + JSON.stringify(an));
  ok(r.dsty.CIVIL.sc === 100 && r.dsty.CIVIL.txt === 2.5, 'dimension style table read'); }
// 17. MyCAD 1.0: hatch polyline boundary where only some vertices carry a bulge; pattern lines read from the DXF
{ const r = parseRaw(dxf(ent('HATCH', 8, 0, 2, 'ANSI31', 70, 0, 91, 1, 92, 3, 72, 1, 73, 1, 93, 4, 10, 0, 20, 0, 10, 100, 20, 0, 42, 0.5, 10, 100, 20, 100, 10, 0, 20, 100, 97, 0,
    75, 0, 76, 1, 52, 0, 41, 1, 77, 0, 78, 1, 53, 45, 43, 0, 44, 0, 45, -2.2450640303, 46, 2.2450640303, 79, 0, 98, 0)));
  const h = r[0], xs = h.pts.map(q => q[0]);
  ok(h.t === 'ha' && Math.max(...xs) > 110 && h.pts.length > 6, 'optional per-vertex bulge read in order');
  ok(h.pat === 'dxf' && h.pn === 'ANSI31' && h.pd.length === 1 && near(h.pd[0].a, 45) && near(h.sc, 3.175, 1e-3), 'pattern lines kept: ' + JSON.stringify(h.pd)); }
console.log(f ? `FAILED ${f} of ${n}` : `all ${n} checks passed – MyCAD DXF / DWG reader`);
if (f) process.exit(1);
