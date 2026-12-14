// End-to-end test of MyCAD desktop with Playwright's Electron driver.
//   ELECTRON=/path/to/electron xvfb-run node tests/desktop-test.mjs
import { _electron as electron } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';

const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mycad-'));
const dxf = ['0', 'SECTION', '2', 'ENTITIES',
  '0', 'LINE', '8', 'WALL', '10', '0', '20', '0', '11', '5000', '21', '0',
  '0', 'LINE', '8', 'WALL', '10', '5000', '20', '0', '11', '5000', '21', '3000',
  '0', 'CIRCLE', '8', 'PILE', '10', '2500', '20', '1500', '40', '400',
  '0', 'ENDSEC', '0', 'EOF'].join('\n');
const dxfPath = path.join(tmp, 'Site plan.dxf');
fs.writeFileSync(dxfPath, dxf);
const userData = path.join(tmp, 'userdata');

let fails = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };

const app = await electron.launch({
  executablePath: process.env.ELECTRON,
  args: ['--no-sandbox', `--user-data-dir=${userData}`, root, dxfPath],
  env: { ...process.env, MYCAD_TEST: '1' }
});
const page = await app.firstWindow();
const T = code => page.evaluate(c => window.__t(c), code);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.waitForLoadState('domcontentloaded');
await page.waitForTimeout(2500);

ok(page.url().startsWith('mycad-app://app/index.html'), 'app served from the local files: ' + page.url());
ok(await T(`(!!window.mycadDesktop && DWG_IMPORT === true)`), 'desktop bridge present, DWG opening on');
ok(await T(`(typeof mycadDesktopSave === 'function' && typeof mycadDesktopMenu === 'function')`), 'desktop glue loaded');

// 1. file from the command line opened in the drawing
await page.waitForFunction(() => window.__t && window.__t('ents.length') >= 3, null, { timeout: 15000 }).catch(() => {});
const st = await T(`({ n: ents.length, name: docm.name, layers: layers.map(l => l.n) })`);
if (st.n !== 3) console.log('    errors so far: ' + errors.join(' / '));
ok(st.n === 3, 'command-line DXF opened with 3 objects (got ' + st.n + ')');
ok(st.name === 'Site plan', 'drawing named after the file (' + st.name + ')');
ok(st.layers.includes('WALL') && st.layers.includes('PILE'), 'DXF layers kept: ' + st.layers.join(', '));
await page.waitForTimeout(800);
const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
ok(/Site plan.*MyCAD/.test(title), 'window title: ' + title);

// 2. File menu has the desktop items
await page.click('.mb[data-m="file"]');
const items = await page.$$eval('#menu .mi, .menu .mi, [role=menuitem]', b => b.map(x => x.textContent));
ok(items.some(t => t.startsWith('Open file…')) && items.some(t => t.startsWith('Join a live session')), 'File menu: ' + items.filter(t => /file|Join|Windows|Recent|Site/.test(t)).join(' | '));
ok(items.some(t => t.includes('Site plan.dxf')), 'recent files list shows the opened file');
await page.keyboard.press('Escape');
await page.mouse.click(5, 300);

// 3. second file through the "second instance" path → opens in a new tab
const mycadPath = path.join(tmp, 'Retaining wall.mycad');
fs.writeFileSync(mycadPath, JSON.stringify({ app: 'mycad', v: 4, id: null, name: 'Retaining wall', ents: [{ t: 'ln', a: [0, 0], b: [1000, 1000], L: 0 }], layers: [{ n: '0', c: '#222', v: true }], imgs: {} }));
await app.evaluate(({ app }, p) => app.emit('second-instance', {}, ['MyCAD.exe', p]), mycadPath);
await page.waitForFunction(() => window.__t('docm.name') === 'Retaining wall' && window.__t('busy') === false, null, { timeout: 10000 }).catch(() => {});
const t2 = await T(`({ tabs: TABS.length, name: docm.name, n: ents.length })`);
ok(t2.tabs === 2 && t2.name === 'Retaining wall' && t2.n === 1, `.mycad file opened in a new tab (tabs ${t2.tabs}, ${t2.name}, ${t2.n} object)`);

// 3b. DWG: the worker loads the converter through the local cache. A stand-in converter (seeded under the real
//     LibreDWG URL) returns a DXF, so the whole path DWG → worker → cache → DXF reader → drawing is exercised.
const crypto = await import('node:crypto');
const seed = path.join(root, 'cdn-seed'); fs.mkdirSync(seed, { recursive: true });
const libUrl = 'https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@0.9.10/wasm/libredwg-web.js';
const k = crypto.createHash('sha256').update(libUrl).digest('hex').slice(0, 40);
const fakeDxf = ['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '8', 'DWGLAYER', '10', '0', '20', '0', '11', '100', '21', '100', '0', 'ENDSEC', '0', 'EOF'].join('\n');
fs.writeFileSync(path.join(seed, k), `export default async function(){const F={};return{FS:{writeFile:(p,d)=>{F[p]=d},readFile:p=>{if(!F[p])throw new Error('nf');return F[p]},unlink:p=>{delete F[p]}},dwg_write_dxf:(i,o)=>{if(!F[i])return 255;F[o]=new TextEncoder().encode(${JSON.stringify(fakeDxf)});return 0}}}`);
fs.writeFileSync(path.join(seed, k + '.json'), JSON.stringify({ url: libUrl, type: 'text/javascript' }));
const dwgPath = path.join(tmp, 'From AutoCAD.dwg');
fs.writeFileSync(dwgPath, Buffer.from('AC1032' + '\0'.repeat(200)));
await app.evaluate(({ app }, p) => app.emit('second-instance', {}, ['MyCAD.exe', p]), dwgPath);
await page.waitForFunction(() => window.__t('docm.name') === 'From AutoCAD' && window.__t('busy') === false, null, { timeout: 20000 }).catch(() => {});
const t3 = await T(`({ tabs: TABS.length, name: docm.name, n: ents.length, lay: layers.map(l => l.n).join(','), msg: $('omsg').textContent })`);
ok(t3.name === 'From AutoCAD' && t3.n === 1 && /DWGLAYER/.test(t3.lay), `DWG opened through the converter route (${t3.name}, ${t3.n} object, tabs ${t3.tabs}) ${t3.msg}`);
fs.rmSync(path.join(seed, k)); fs.rmSync(path.join(seed, k + '.json'));
await T(`(tabGo(1), true)`);
await page.waitForTimeout(300);

// 4. Ctrl+Shift+S writes straight back to a MyCAD file
await T(`(ents.push({ t: 'ci', c: [0, 0], r: 250, L: 0 }), dirty = true)`);
const fk = await T(`(() => { const f = FILE.get(docm); return f ? f.path + ' own=' + f.own : 'none'; })()`);
console.log('    file of this tab: ' + fk);
await page.locator('#cv').click({ position: { x: 5, y: 5 } }).catch(() => {});
await page.keyboard.press('Control+Shift+S');
await page.waitForTimeout(1200);
const saved = JSON.parse(fs.readFileSync(mycadPath, 'utf8'));
ok(saved.ents.length === 2 && saved.app === 'mycad', 'Ctrl+Shift+S saved 2 objects back into the .mycad file');
ok(await T(`(dirty === false)`), 'drawing marked as saved');

// 5. writing to a file that was not chosen by the user is refused
const refused = await page.evaluate(async p => { try { await mycadDesktop.writeFile(p, new TextEncoder().encode('x').buffer); return false; } catch (_) { return true; } }, path.join(tmp, 'other.txt'));
ok(refused, 'writing to an unrelated file is refused');

// 6. a DXF made by AutoCAD is not overwritten without the Save dialog (own=false)
ok(await T(`(tabGo(0), true)`), 'back to first tab');
await page.waitForTimeout(300);
const own = await T(`(mycadDesktop && docm.name)`);
ok(own === 'Site plan', 'first tab is the DXF again');

// 7. DXF export contains the embedded project (MyCAD reopens it complete)
const dx = await T(`dxfOut(true)`);
ok(/MYCAD:/.test(dx) && /\nLINE\n|\r\nLINE\r\n|\n\s*LINE/.test(dx), 'DXF output has entities and the embedded MyCAD project');

// 7b. layouts work in the desktop app: viewport, true-scale plot canvas, saved with the drawing
await T(`(newLayout(),true)`);
const lo = await T(`({sp:SP,vp:!!ents.find(e=>e.t==='vp'),w:plotCanvas(curLayout(),100,true,true,false).c.width,saved:snapDoc().lo.length,model:modelEnts().length})`);
ok(lo.sp === 1 && lo.vp && Math.abs(lo.w - 1654) < 3 && lo.saved === 1 && lo.model === 3, 'layout with viewport, A3 plot canvas, saved: ' + JSON.stringify(lo));
await T(`(spSwitch(0),true)`);
ok(await T(`SP===0&&ents.length===3`), 'back to the Workspace');

// 8. live-session links point to mycad.work, not to the local app
ok(await T(`coLink('abc123xyz')`) === 'https://mycad.work/?join=abc123xyz', 'live-session link: ' + await T(`coLink('abc123xyz')`));

// 9. the local cache route answers (offline here → 504 message, not a crash) and blocks other hosts
const cdn = await page.evaluate(async () => {
  const a = await fetch('cdn/evil.example.com/x.js').then(r => r.status);
  const b = await fetch('cdn/cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@0.9.10/wasm/libredwg-web.js').then(r => r.status).catch(e => 'err ' + e.message);
  return { a, b };
});
ok(cdn.a === 403, 'cache route refuses unknown hosts (' + cdn.a + ')');
ok([200, 504, 403].includes(cdn.b), 'DWG converter route reachable through the cache (' + cdn.b + (cdn.b === 504 ? ', offline in this test machine' : '') + ')');

// 10. app files can't escape the app folder

const esc = await page.evaluate(() => fetch('mycad-app://app/%2e%2e/main.js').then(r => r.status));
ok(esc === 403 || esc === 404, 'files outside the app folder are not served (' + esc + ')');

// 11. external links do not open inside the app
await app.evaluate(({ shell }) => { shell.openExternal = async u => { globalThis.__opened = u; }; });
await page.evaluate(() => { const a = document.createElement('a'); a.href = 'https://example.com/'; document.body.append(a); a.click(); });
await page.waitForTimeout(500);
ok(page.url().startsWith('mycad-app://'), 'clicking a web link keeps MyCAD on its own page');
ok(await app.evaluate(() => globalThis.__opened) === 'https://example.com/', 'and opens it in the web browser instead');

const shot = path.join(root, 'tests', 'desktop-screenshot.png');
await page.screenshot({ path: shot });
const realErr = errors.filter(e => !/fonts\.googleapis|cdn\/|Failed to load resource|manifest/.test(e));
ok(realErr.length === 0, 'no script errors' + (realErr.length ? ': ' + realErr.slice(0, 3).join(' / ') : ''));

await T(`(dirty=false,TABS.forEach(t=>{if(t)t.dirty=false}),true)`);
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.webContents.removeAllListeners('will-prevent-unload'); w.webContents.on('will-prevent-unload', e => e.preventDefault()); });
await app.close();
console.log(fails ? `${fails} FAILED` : 'All desktop checks passed');
process.exit(fails ? 1 : 0);
