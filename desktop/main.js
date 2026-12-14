/* MyCAD for Windows – Electron main process.
 *
 * The drawing app itself is the same index.html as mycad.work (copied into ./app by scripts/sync-web.mjs, with a few
 * small desktop patches). This file adds what a browser cannot do:
 *   - opens .dxf / .dwg / .mycad files from Explorer (double-click, "Open with", drag onto the window, command line)
 *   - native Open / Save dialogs and saving straight back to a file on the computer
 *   - DWG opening switched on, with the GNU LibreDWG converter and the PDF libraries kept on the computer (offline)
 *   - Google login through the user's own web browser (Google does not allow sign-in inside embedded windows)
 *   - Start menu / desktop shortcuts and the Windows "Open with" list for DXF and DWG files
 *   - asks before closing when drawings are not saved
 */
'use strict';
const { app, BrowserWindow, protocol, net, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const http = require('http');
const crypto = require('crypto');
const { execFile } = require('child_process');

const PKG = require('./package.json');
const SCHEME = 'mycad-app';
const ORIGIN = SCHEME + '://app';
const APP_DIR = path.join(__dirname, 'app');
const ICON = path.join(__dirname, 'build', 'icon.ico');
const OPEN_EXT = /\.(dxf|dwg|mycad|json)$/i;
const MAX_OPEN = { dwg: 60e6, other: 250e6 };
// Only these hosts can be reached through the local cache (pdf.js, jsPDF, the DWG converter, the two web fonts)
const CDN_HOSTS = new Set(['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'mycad.work']);
// files on mycad.work (library packs) change: fetch them first, use the cached copy only when offline
const FRESH_HOSTS = new Set(['mycad.work']);
const RELEASES_API = 'https://api.github.com/repos/LeHoang102/myCAD/releases/latest', DOWNLOAD_PAGE = 'https://mycad.work/download/';
const LOOPBACK_PORTS = [53682, 53683, 53684, 53685];
const PROGID = 'MyCAD.Drawing';

app.setName('MyCAD');
if (process.platform === 'win32') app.setAppUserModelId('net.myformulas.mycad');

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true }
}]);

/* ---------- one MyCAD window; a second start passes its files to the first ---------- */
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;
let rendererReady = false;
const pending = [];          // files / commands waiting for the page to be ready
const writable = new Set();  // files MyCAD may overwrite without asking (chosen in Save dialogs, or MyCAD's own files)

/* ---------- small state file: window size, recent files, last folder ---------- */
const STATE_FILE = () => path.join(app.getPath('userData'), 'desktop-state.json');
let state = { bounds: null, maximized: true, recent: [], lastDir: '', firstRunDone: false, updChecked: 0, updSeen: '' };
function loadState() {
  try { state = Object.assign(state, JSON.parse(fs.readFileSync(STATE_FILE(), 'utf8'))); } catch (_) {}
  if (!Array.isArray(state.recent)) state.recent = [];
}
let saveT = null;
function saveState() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { fs.writeFileSync(STATE_FILE(), JSON.stringify(state, null, 1)); } catch (_) {} }, 300);
}
function addRecent(p) {
  state.recent = [p, ...state.recent.filter(x => x.toLowerCase() !== p.toLowerCase())].slice(0, 8);
  state.lastDir = path.dirname(p);
  saveState();
}

/* ---------- serving the app and the offline copies of the libraries ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf'
};
const resp = (status, text) => new Response(text || String(status), { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

async function serveApp(rel) {
  const file = path.normalize(path.join(APP_DIR, rel));
  if (!file.startsWith(APP_DIR + path.sep)) return resp(403);
  try {
    const buf = await fsp.readFile(file);
    return new Response(buf, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' } });
  } catch (_) { return resp(404, 'Not found'); }
}

const cdnKey = url => crypto.createHash('sha256').update(url).digest('hex').slice(0, 40);
const seedDir = () => app.isPackaged ? path.join(process.resourcesPath, 'cdn-seed') : path.join(__dirname, 'cdn-seed');
const cacheDir = () => path.join(app.getPath('userData'), 'cdn-cache');

async function readCached(dir, key) {
  try {
    const meta = JSON.parse(await fsp.readFile(path.join(dir, key + '.json'), 'utf8'));
    const body = await fsp.readFile(path.join(dir, key));
    return { type: meta.type, body };
  } catch (_) { return null; }
}

async function serveCdn(rest) {
  // rest = "cdnjs.cloudflare.com/ajax/libs/…" (+ query)
  const host = rest.split('/')[0];
  if (!CDN_HOSTS.has(host)) return resp(403, 'Host not allowed');
  const url = 'https://' + rest;
  const key = cdnKey(url);
  let hit = FRESH_HOSTS.has(host) ? null : await readCached(seedDir(), key) || await readCached(cacheDir(), key);
  if (!hit && FRESH_HOSTS.has(host)) {
    try {
      const r = await net.fetch(url, { signal: AbortSignal.timeout(6000) });
      if (r.ok) {
        hit = { type: r.headers.get('content-type') || 'text/javascript', body: Buffer.from(await r.arrayBuffer()) };
        await fsp.mkdir(cacheDir(), { recursive: true });
        await fsp.writeFile(path.join(cacheDir(), key), hit.body);
        await fsp.writeFile(path.join(cacheDir(), key + '.json'), JSON.stringify({ url, type: hit.type, t: Date.now() }));
      } else if (r.status === 404) return resp(404, 'Not found');
    } catch (_) {}
    if (!hit) hit = await readCached(cacheDir(), key) || await readCached(seedDir(), key);
    if (!hit) return resp(504, 'Offline');
  }
  if (!hit) {
    try {
      const r = await net.fetch(url);
      if (!r.ok) return resp(r.status, 'Download failed');
      hit = { type: r.headers.get('content-type') || 'application/octet-stream', body: Buffer.from(await r.arrayBuffer()) };
      await fsp.mkdir(cacheDir(), { recursive: true });
      await fsp.writeFile(path.join(cacheDir(), key), hit.body);
      await fsp.writeFile(path.join(cacheDir(), key + '.json'), JSON.stringify({ url, type: hit.type, t: Date.now() }));
    } catch (err) {
      return resp(504, 'Offline – this part of MyCAD needs the internet the first time it is used');
    }
  }
  let body = hit.body;
  if (/text\/css/.test(hit.type)) {
    // web fonts: point the font files at the local cache too
    body = Buffer.from(body.toString('utf8').replace(/https:\/\/fonts\.gstatic\.com\//g, ORIGIN + '/cdn/fonts.gstatic.com/'));
  }
  return new Response(body, { headers: { 'content-type': hit.type, 'access-control-allow-origin': '*' } });
}

function registerProtocol() {
  protocol.handle(SCHEME, async req => {
    const u = new URL(req.url);
    if (u.host !== 'app') return resp(404);
    let p = decodeURIComponent(u.pathname);
    if (p.startsWith('/cdn/')) return serveCdn(p.slice(5) + u.search);
    if (p === '/' || p === '') p = '/index.html';
    return serveApp(p);
  });
}

/* ---------- opening files ---------- */
function filesFromArgs(argv) {
  const out = { files: [], join: null };
  for (const a of argv.slice(1)) {
    if (!a || a.startsWith('--')) continue;
    const m = /[?&]join=([a-z0-9]{6,20})\b/i.exec(a);
    if (m) { out.join = m[1]; continue; }
    if (OPEN_EXT.test(a)) { try { if (fs.statSync(a).isFile()) out.files.push(path.resolve(a)); } catch (_) {} }
  }
  return out;
}

async function sendFile(p) {
  let st;
  try { st = await fsp.stat(p); } catch (_) { notify('Cannot find ' + p); return; }
  const isDwg = /\.dwg$/i.test(p);
  if (st.size > (isDwg ? MAX_OPEN.dwg : MAX_OPEN.other)) { notify(path.basename(p) + ' is too large to open in MyCAD.'); return; }
  const buf = await fsp.readFile(p);
  // MyCAD's own files may be saved back in place: .mycad / .json projects, and DXF files written by MyCAD (they carry MYCAD: lines)
  let own = /\.(mycad|json)$/i.test(p);
  if (!own && /\.dxf$/i.test(p)) own = buf.indexOf('\nMYCAD:') >= 0;
  if (own) writable.add(p.toLowerCase());
  addRecent(p);
  const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  win.webContents.send('open-file', { name: path.basename(p), path: p, own, data });
}

function queueOpen(files) {
  for (const f of files) pending.push(f);
  flush();
}
function flush() {
  if (!win || !rendererReady) return;
  while (pending.length) sendFile(pending.shift());
}
function notify(msg) {
  if (win) win.webContents.send('command', { t: 'flash', msg });
}

/* ---------- the window ---------- */
function createWindow(join) {
  const b = state.bounds;
  win = new BrowserWindow({
    width: b ? b.width : 1400, height: b ? b.height : 900, x: b ? b.x : undefined, y: b ? b.y : undefined,
    minWidth: 820, minHeight: 560, show: false, title: 'MyCAD', icon: fs.existsSync(ICON) ? ICON : undefined,
    backgroundColor: '#f5f4f1', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false,
      spellcheck: false, backgroundThrottling: false
    }
  });
  Menu.setApplicationMenu(null);
  const wc = win.webContents;

  win.once('ready-to-show', () => { if (state.maximized) win.maximize(); win.show(); firstRun(); });
  const keep = () => { if (!win.isMaximized() && !win.isMinimized() && !win.isFullScreen()) state.bounds = win.getBounds(); state.maximized = win.isMaximized(); saveState(); };
  win.on('resize', keep); win.on('move', keep); win.on('maximize', keep); win.on('unmaximize', keep);
  win.on('page-title-updated', e => e.preventDefault());
  win.on('closed', () => { win = null; });

  // links to websites open in the user's own browser; nothing else may open a window or navigate away
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => {
    if (url.startsWith(ORIGIN + '/')) return;
    e.preventDefault();
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  });
  // unsaved drawings: the page asks via beforeunload, Windows-style question here
  wc.on('will-prevent-unload', e => {
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning', buttons: ['Close without saving', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true, title: 'MyCAD',
      message: 'Some drawings have changes that are not saved.',
      detail: 'Close anyway and lose those changes? Choose Cancel, then File → Save or Save to file.'
    });
    if (r === 0) e.preventDefault();
  });
  wc.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') { wc.toggleDevTools(); e.preventDefault(); }
  });
  wc.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit') return;
    const r = dialog.showMessageBoxSync(win, { type: 'error', buttons: ['Reload', 'Close'], title: 'MyCAD', message: 'MyCAD stopped unexpectedly (' + d.reason + ').', detail: 'Reload to continue – the last drawing is recovered from autosave.' });
    if (r === 0) wc.reload(); else win.close();
  });

  const sess = wc.session;
  const ALLOW = new Set(['media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'pointerLock']);
  sess.setPermissionRequestHandler((w, perm, cb) => cb(ALLOW.has(perm) && w.getURL().startsWith(ORIGIN)));
  sess.setPermissionCheckHandler((w, perm, origin) => ALLOW.has(perm) && String(origin || '').startsWith(ORIGIN));
  sess.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({ title: 'Save', defaultPath: path.join(state.lastDir || app.getPath('documents'), item.getFilename()) });
    item.once('done', (_ev, s) => { if (s === 'completed') { state.lastDir = path.dirname(item.getSavePath()); saveState(); } });
  });

  rendererReady = false;
  wc.on('did-start-loading', () => { rendererReady = false; });
  win.loadURL(ORIGIN + '/index.html' + (join ? '?join=' + encodeURIComponent(join) : ''));
}

/* ---------- first start: offer shortcuts and the Open-with list ---------- */
async function firstRun() {
  if (state.firstRunDone || process.platform !== 'win32') return;
  state.firstRunDone = true; saveState();
  const r = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Yes', 'Not now'], defaultId: 0, cancelId: 1, noLink: true, title: 'Welcome to MyCAD',
    message: 'Add MyCAD to the Start menu and the desktop, and to the "Open with" list for DXF and DWG files?',
    detail: 'You can change this any time in File → Windows file types.'
  });
  if (r.response === 0) { try { await fileTypes(true); notify('MyCAD added to the Start menu, the desktop and "Open with" for DXF / DWG'); } catch (err) { notify('Could not add the shortcuts: ' + err.message); } }
}

/* ---------- Windows: shortcuts and file types (current user only, no administrator rights needed) ---------- */
const reg = args => new Promise((res, rej) => execFile('reg', args, { windowsHide: true }, (err, _o, se) => err ? rej(new Error(String(se || err.message).trim())) : res()));
const regTry = args => reg(args).catch(() => {});
async function fileTypes(on) {
  if (process.platform !== 'win32') throw new Error('Only on Windows');
  const exe = process.execPath, icon = !ICON.includes('.asar') && fs.existsSync(ICON) ? ICON : exe, C = 'HKCU\\Software\\Classes\\';
  const startLnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'MyCAD.lnk');
  const deskLnk = path.join(app.getPath('desktop'), 'MyCAD.lnk');
  if (on) {
    const cmd = `"${exe}" "%1"`;
    await reg(['add', C + PROGID, '/ve', '/d', 'MyCAD drawing', '/f']);
    await reg(['add', C + PROGID + '\\DefaultIcon', '/ve', '/d', icon, '/f']);
    await reg(['add', C + PROGID + '\\shell\\open\\command', '/ve', '/d', cmd, '/f']);
    await reg(['add', C + 'Applications\\' + path.basename(exe) + '\\shell\\open\\command', '/ve', '/d', cmd, '/f']);
    await reg(['add', C + 'Applications\\' + path.basename(exe), '/v', 'FriendlyAppName', '/d', 'MyCAD', '/f']);
    for (const ext of ['.dxf', '.dwg', '.mycad']) {
      await reg(['add', C + ext + '\\OpenWithProgids', '/v', PROGID, '/d', '', '/f']);
      await reg(['add', C + 'Applications\\' + path.basename(exe) + '\\SupportedTypes', '/v', ext, '/d', '', '/f']);
    }
    await reg(['add', C + '.mycad', '/ve', '/d', PROGID, '/f']); // MyCAD's own type opens in MyCAD directly
    const opts = { target: exe, icon, iconIndex: 0, appUserModelId: 'net.myformulas.mycad', description: 'MyCAD – CAD for civil engineers' };
    shell.writeShortcutLink(startLnk, 'create', opts);
    shell.writeShortcutLink(deskLnk, 'create', opts);
  } else {
    await regTry(['delete', C + PROGID, '/f']);
    await regTry(['delete', C + 'Applications\\' + path.basename(exe), '/f']);
    for (const ext of ['.dxf', '.dwg', '.mycad']) await regTry(['delete', C + ext + '\\OpenWithProgids', '/v', PROGID, '/f']);
    await regTry(['delete', C + '.mycad', '/ve', '/f']);
    for (const l of [startLnk, deskLnk]) { try { fs.unlinkSync(l); } catch (_) {} }
  }
  return true;
}

/* ---------- Google login in the user's web browser (loopback address) ---------- */
let loginBusy = null;
function googleLogin(sbUrl) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(sbUrl || '')) return Promise.reject(new Error('Accounts are not set up'));
  if (loginBusy) { loginBusy.cancel(); }
  return new Promise((resolve, reject) => {
    let port = null, done = false;
    const page = `<!doctype html><meta charset="utf-8"><title>MyCAD login</title><body style="font:16px system-ui;padding:40px;color:#222">
<p id="m">Finishing the login…</p><script>
const h=location.hash.slice(1)||location.search.slice(1);
fetch('/tok',{method:'POST',body:h}).then(()=>{document.getElementById('m').textContent=/access_token=/.test(h)?'You are logged in to MyCAD. You can close this tab and go back to MyCAD.':'Login did not finish. Go back to MyCAD and try again.'});
history.replaceState(null,'','/done');</script>`;
    const server = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url.startsWith('/cb')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(page); return; }
      if (req.method === 'POST' && req.url === '/tok') {
        if (req.headers.origin && req.headers.origin !== `http://127.0.0.1:${port}`) { res.writeHead(403); res.end(); return; }
        let body = '';
        req.on('data', c => { body += c; if (body.length > 32768) req.destroy(); });
        req.on('end', () => { res.writeHead(204); res.end(); finish(null, body); });
        return;
      }
      res.writeHead(404); res.end();
    });
    const timer = setTimeout(() => finish(new Error('Login timed out – try again')), 5 * 60 * 1000);
    function finish(err, body) {
      if (done) return; done = true; clearTimeout(timer); loginBusy = null;
      setTimeout(() => server.close(), 500);
      if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
      if (err) reject(err);
      else if (/error=/.test(body) && !/access_token=/.test(body)) reject(new Error(decodeURIComponent((/error_description=([^&]*)/.exec(body) || [, 'Google login was cancelled'])[1]).replace(/\+/g, ' ')));
      else resolve(body);
    }
    loginBusy = { cancel: () => finish(new Error('Cancelled')) };
    const tryPort = i => {
      if (i >= LOOPBACK_PORTS.length) { finish(new Error('Could not start the login helper on this computer')); return; }
      server.once('error', () => tryPort(i + 1));
      server.listen(LOOPBACK_PORTS[i], '127.0.0.1', () => {
        port = LOOPBACK_PORTS[i];
        const redirect = `http://127.0.0.1:${port}/cb`;
        shell.openExternal(`${sbUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirect)}`);
      });
    };
    tryPort(0);
  });
}

/* ---------- messages from the page ---------- */
const toBuf = d => Buffer.from(d instanceof ArrayBuffer ? new Uint8Array(d) : d);
const safeFile = n => String(n || 'drawing').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(0, 120) || 'drawing';
const FILTERS = {
  dxf: [{ name: 'DXF drawing (opens in AutoCAD and MyCAD)', extensions: ['dxf'] }],
  mycad: [{ name: 'MyCAD drawing', extensions: ['mycad'] }],
  pdf: [{ name: 'PDF', extensions: ['pdf'] }], png: [{ name: 'PNG image', extensions: ['png'] }], jpg: [{ name: 'JPEG image', extensions: ['jpg', 'jpeg'] }],
  json: [{ name: 'JSON', extensions: ['json'] }], txt: [{ name: 'Text', extensions: ['txt'] }]
};

function ipc() {
  ipcMain.on('ready', e => { if (win && e.sender === win.webContents) { rendererReady = true; flush(); setTimeout(checkUpdate, 6000); } });
  ipcMain.on('set-title', (_e, t) => { if (win) win.setTitle(String(t || 'MyCAD').slice(0, 200)); });
  ipcMain.on('info', e => { e.returnValue = { version: PKG.version, web: PKG.mycad.webRelease, electron: process.versions.electron, platform: process.platform, test: process.env.MYCAD_TEST === '1' }; });

  ipcMain.handle('open-dialog', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Open drawing', defaultPath: state.lastDir || app.getPath('documents'), properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Drawings (DXF, DWG, MyCAD)', extensions: ['dxf', 'dwg', 'mycad', 'json'] }, { name: 'All files', extensions: ['*'] }]
    });
    if (r.canceled) return 0;
    queueOpen(r.filePaths.filter(p => OPEN_EXT.test(p)));
    return r.filePaths.length;
  });
  ipcMain.handle('recent', () => state.recent.filter(p => { try { return fs.statSync(p).isFile(); } catch (_) { return false; } }));
  ipcMain.handle('open-recent', (_e, p) => {
    if (!state.recent.some(x => x === p)) return false;
    queueOpen([p]); return true;
  });
  ipcMain.handle('open-path', (_e, p) => {
    // a file dropped on the window (its path comes from Electron, not from page text)
    if (typeof p !== 'string' || !OPEN_EXT.test(p) || !path.isAbsolute(p)) return false;
    queueOpen([p]); return true;
  });
  ipcMain.handle('save-dialog', async (_e, { name, data, dir }) => {
    const nm = safeFile(name), ext = (path.extname(nm).slice(1) || 'dxf').toLowerCase();
    const r = await dialog.showSaveDialog(win, {
      title: 'Save', defaultPath: path.join(dir && fs.existsSync(dir) ? dir : (state.lastDir || app.getPath('documents')), nm),
      filters: (FILTERS[ext] || []).concat([{ name: 'All files', extensions: ['*'] }])
    });
    if (r.canceled || !r.filePath) return null;
    await fsp.writeFile(r.filePath, toBuf(data));
    if (/\.(dxf|mycad)$/i.test(r.filePath)) { writable.add(r.filePath.toLowerCase()); addRecent(r.filePath); }
    else { state.lastDir = path.dirname(r.filePath); saveState(); }
    return r.filePath;
  });
  ipcMain.handle('write-file', async (_e, { path: p, data }) => {
    if (typeof p !== 'string' || !writable.has(p.toLowerCase())) throw new Error('Choose where to save first');
    const tmp = p + '.mycad-tmp';
    await fsp.writeFile(tmp, toBuf(data));
    await fsp.rename(tmp, p);
    addRecent(p);
    return p;
  });
  ipcMain.handle('file-types', (_e, on) => fileTypes(!!on));
  // autosave copies on disk (in addition to MyCAD's own recovery in the app): %APPDATA%\MyCAD\autosave, newest 20 kept
  ipcMain.handle('autosave', async (_e, { name, id, data }) => {
    const dir = path.join(app.getPath('userData'), 'autosave');
    await fsp.mkdir(dir, { recursive: true });
    const f = path.join(dir, safeFile(name || 'Untitled').replace(/\.+$/, '') + ' (' + String(id || 'new').replace(/[^a-z0-9]/gi, '').slice(0, 12) + ').mycad');
    await fsp.writeFile(f + '.tmp', toBuf(data)); await fsp.rename(f + '.tmp', f);
    writable.add(f.toLowerCase());
    const all = (await fsp.readdir(dir)).filter(x => x.endsWith('.mycad')).map(x => ({ x, t: fs.statSync(path.join(dir, x)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const o of all.slice(20)) { try { await fsp.unlink(path.join(dir, o.x)); } catch (_) {} }
    return f;
  });
  ipcMain.handle('open-autosaves', async () => { const dir = path.join(app.getPath('userData'), 'autosave'); await fsp.mkdir(dir, { recursive: true }); shell.openPath(dir); });
  ipcMain.handle('open-download', () => shell.openExternal(DOWNLOAD_PAGE));
  ipcMain.handle('update-install', () => installUpdate());
  ipcMain.handle('update-check', async () => { await checkUpdate(true); return { cur: PKG.version, latest: state.updSeen || '', newer: !!(state.updSeen && newer(state.updSeen, PKG.version)), portable: isPortable() }; });
  ipcMain.handle('google-login', (_e, sbUrl) => googleLogin(sbUrl));
  ipcMain.handle('join', (_e, code) => {
    if (!/^[a-z0-9]{6,20}$/i.test(code || '')) throw new Error('That is not a session code');
    win.loadURL(ORIGIN + '/index.html?join=' + code);
    return true;
  });
  ipcMain.handle('show-folder', (_e, p) => { if (typeof p === 'string' && (writable.has(p.toLowerCase()) || state.recent.includes(p))) shell.showItemInFolder(p); });
}

/* ---------- start ---------- */
app.on('second-instance', (_e, argv) => {
  const a = filesFromArgs(argv);
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  if (a.files.length) queueOpen(a.files);
  else if (a.join && win) win.loadURL(ORIGIN + '/index.html?join=' + a.join);
});

/* ---------- new version? (GitHub Releases of the open-source repo; once a day) ---------- */
const newer = (a, b) => { const p = v => String(v).replace(/^v/, '').split(/[.-]/).map(x => parseInt(x, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkUpdate(force) {
  if (!force && Date.now() - (state.updChecked || 0) < 20 * 3600e3) { if (state.updSeen && newer(state.updSeen, PKG.version)) tellUpdate(state.updSeen); return; }
  try {
    const r = await net.fetch(RELEASES_API, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'MyCAD/' + PKG.version }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return;
    const j = await r.json(), v = String(j.tag_name || '').replace(/^v/, '');
    const A = Array.isArray(j.assets) ? j.assets : [], url = n => { const a = A.find(x => x && x.name === n); return a ? String(a.browser_download_url || '') : ''; };
    state.updChecked = Date.now(); state.updSeen = v;
    state.updSetup = url('MyCAD-Setup-' + v + '.exe'); state.updSums = url('SHA256SUMS.txt'); saveState();
    if (v && newer(v, PKG.version)) tellUpdate(v);
  } catch (_) {}
}
/* ---------- updating the installed MyCAD in place (owner 14 Dec 2026) ----------
   "Update now" downloads MyCAD-Setup-<new>.exe from the GitHub release, checks it against the release's SHA256SUMS.txt,
   then runs it silently (/S): the installer finds the existing installation and replaces it in the same folder – drawings,
   settings, recent files and autosaved copies (all in the user's AppData) are kept. --force-run starts the new MyCAD when done.
   The portable .exe cannot replace itself: it opens the download page instead. */
const isPortable = () => !!process.env.PORTABLE_EXECUTABLE_FILE || !app.isPackaged;
const okUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === 'github.com' || x.hostname.endsWith('.githubusercontent.com')); } catch (_) { return false; } };
let updating = false;
async function installUpdate() {
  if (isPortable()) { shell.openExternal(DOWNLOAD_PAGE); return { ok: false, why: 'portable' }; }
  if (updating) return { ok: false, why: 'busy' };
  updating = true;
  const say = (st, pct) => { if (win) win.webContents.send('command', { t: 'updprog', st, pct }); };
  try {
    await checkUpdate(true);
    const v = state.updSeen;
    if (!v || !newer(v, PKG.version)) return { ok: false, why: 'latest' };
    if (!okUrl(state.updSetup) || !okUrl(state.updSums)) return { ok: false, why: 'noasset' };
    say('sums');
    const sr = await net.fetch(state.updSums, { signal: AbortSignal.timeout(30000) });
    if (!sr.ok) throw new Error('checksum list: HTTP ' + sr.status);
    const name = 'MyCAD-Setup-' + v + '.exe', line = (await sr.text()).split(/\r?\n/).find(l => l.trim().endsWith(name)), want = line ? line.trim().split(/\s+/)[0].toLowerCase() : '';
    if (!/^[0-9a-f]{64}$/.test(want)) throw new Error('no checksum for ' + name);
    say('get', 0);
    const r = await net.fetch(state.updSetup, { signal: AbortSignal.timeout(15 * 60e3) });
    if (!r.ok || !r.body) throw new Error('download: HTTP ' + r.status);
    const total = +r.headers.get('content-length') || 0, dir = path.join(app.getPath('temp'), 'mycad-update'), file = path.join(dir, name);
    await fsp.mkdir(dir, { recursive: true });
    const h = crypto.createHash('sha256'), out = fs.createWriteStream(file), rd = r.body.getReader();
    let got = 0, lastPct = -1;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      h.update(value); got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
      const pct = total ? Math.floor(got / total * 100) : -1; if (pct !== lastPct) { lastPct = pct; say('get', pct); }
    }
    await new Promise((res, rej) => out.end(err => err ? rej(err) : res()));
    if (h.digest('hex') !== want) { try { await fsp.unlink(file); } catch (_) {} throw new Error('the download is damaged (checksum does not match) – try again'); }
    say('run');
    const { spawn } = require('child_process');
    const ch = spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: false });
    ch.unref();
    setTimeout(() => app.quit(), 400);
    return { ok: true };
  } catch (err) {
    return { ok: false, why: 'error', msg: String(err && err.message || err) };
  } finally { updating = false; }
}
function tellUpdate(v) { if (win) win.webContents.send('command', { t: 'update', ver: v, url: DOWNLOAD_PAGE }); }

app.whenReady().then(() => {
  loadState();
  registerProtocol();
  ipc();
  const a = filesFromArgs(process.argv);
  pending.push(...a.files);
  createWindow(a.join);
});
app.on('window-all-closed', () => app.quit());
