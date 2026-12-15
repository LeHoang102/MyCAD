/* MyCAD for Windows – page side of the desktop features.
 * Loaded after MyCAD's own script (scripts/sync-web.mjs adds the <script> tag), so it can use MyCAD's functions
 * (tabNew, askSave, dxfOut, snapDoc …). Does nothing in a normal browser.
 */
(() => {
  const D = window.mycadDesktop;
  if (!D) return;
  document.documentElement.classList.add('desktop');

  /* where each open drawing came from / was saved to (key = the drawing's docm object, kept per tab by MyCAD) */
  const FILE = new WeakMap();
  let RECENT = [];
  const refreshRecent = async () => { try { RECENT = await D.recent(); } catch (_) { RECENT = []; } };
  refreshRecent();

  /* window title: drawing name • when not saved */
  let lastT = '';
  setInterval(() => {
    const f = FILE.get(docm), t = (docm && docm.name || 'Untitled') + (dirty ? ' •' : '') + (f && f.path ? ' – ' + f.path : '') + ' – MyCAD';
    if (t !== lastT) { lastT = t; D.setTitle(t); }
  }, 600);

  /* ---------- opening files from Explorer, the Open dialog, recent list or a drop ---------- */
  const queue = [];
  let busy = false;
  function intoFreshTab(go) {
    if (!ents.length && !dirty) { go(); return; }
    if (!CO && TABS.length < TMAX) { tabNew(); go(); return; }
    askSave(go); // no free tab (or in a live session): ask to save, then replace the current drawing
  }
  async function openNext() {
    if (busy || !queue.length) return;
    busy = true; busyT = Date.now();
    const m = queue.shift();
    intoFreshTab(async () => {
      const before = docm;
      try {
        await openOpen(); // shows the Open window so progress and messages are visible; it closes by itself on success
        const inp = $('f-open'), dt = new DataTransfer();
        dt.items.add(new File([m.data], m.name));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change'));
        // MyCAD reads the file asynchronously (a DWG can take a while): wait for the new drawing, then remember its file
        const t0 = Date.now();
        while (docm === before && Date.now() - t0 < 200000 && !$('omsg').textContent.match(/^(Could not|Nothing|That DWG|DWG files)/)) await new Promise(r => setTimeout(r, 150));
        if (docm !== before) FILE.set(docm, { path: m.path, own: !!m.own });
      } catch (err) { flash('Could not open ' + m.name + ': ' + (err && err.message || err), 8000); }
      busy = false;
      refreshRecent();
      openNext();
    });
  }
  let busyT = 0;
  const sheetOpen = () => ['sh-confirm', 'sh-saveas', 'sh-open'].some(id => $(id) && !$(id).hidden);
  D.onOpenFile(m => {
    // a save question that was closed without an answer leaves nothing running: release the queue
    if (busy && Date.now() - busyT > 3000 && !sheetOpen()) busy = false;
    queue.push(m); openNext();
  });
  let UPD = '';
  D.onCommand(c => {
    if (c && c.t === 'flash') flash(String(c.msg || ''), 7000);
    if (c && c.t === 'update' && /^[0-9][0-9a-z.-]*$/i.test(c.ver || '')) { UPD = c.ver; flash('MyCAD ' + UPD + ' is available – File → Update MyCAD', 9000); }
    if (c && c.t === 'updprog') flash(c.st === 'sums' ? 'Update: checking the release…' : c.st === 'get' ? 'Update: downloading MyCAD ' + UPD + (c.pct >= 0 ? ' – ' + c.pct + ' %' : '…') : 'Update: installing – MyCAD closes and opens again by itself', 60000);
  });
  /* owner 14 Dec 2026: update the installed MyCAD in place (the installer replaces this version in its own folder; drawings and
     settings in AppData stay). Unsaved drawings are saved or confirmed first, because MyCAD closes while it updates. */
  async function updateFlow(ask) {
    let info = null;
    try { info = await D.updateCheck(); } catch (_) {}
    if (!info || !info.newer) { flash(info && info.latest ? 'MyCAD ' + D.version + ' is the latest version' : 'Could not check for updates – are you online?', 5000); return; }
    UPD = info.latest;
    if (info.portable) { flash('This is the portable MyCAD: download the new version from the download page', 6000); D.openDownload(); return; }
    const others = TABS.some((t, i) => i !== TI && t && t.dirty && t.ents.length);
    if (others) { flash('Save the other open drawings first (they have changes), then update', 7000); return; }
    askSave(async () => {
      const ok = await confirmBox('Update MyCAD ' + D.version + ' to ' + UPD + '? MyCAD closes, installs the new version over this one and opens again. Your drawings and settings are kept.', 'Update now', 'Later');
      if (!ok) return;
      dirty = false;
      const r = await D.updateInstall();
      if (!r || !r.ok) flash(r && r.why === 'error' ? 'Update failed: ' + r.msg : r && r.why === 'noasset' ? 'The new version has no installer yet – try again later or use the download page' : 'Update not started', 9000);
    });
  }
  window.mycadUpdate = updateFlow;

  /* autosave copies on disk every 2 minutes while a drawing has unsaved changes */
  const AKEY = new WeakMap();
  setInterval(() => {
    try {
      if (!dirty || !(modelEnts().length || LOS.length)) return;
      if (!AKEY.has(docm)) AKEY.set(docm, docm.id || Math.random().toString(36).slice(2, 10));
      D.autosave(docm.name, AKEY.get(docm), new TextEncoder().encode(JSON.stringify(snapDoc())).buffer).catch(() => {});
    } catch (_) {}
  }, 120000);
  // the Confirm sheet's Cancel leaves the queue blocked – release it
  const cfx = $('cf-x');
  if (cfx) cfx.addEventListener('click', () => { if (busy) { busy = false; queue.length = 0; } });

  /* files dropped on the window */
  addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  addEventListener('drop', async e => {
    if (!e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    let n = 0;
    for (const f of e.dataTransfer.files) {
      if (!/\.(dxf|dwg|mycad|json)$/i.test(f.name)) continue;
      const p = D.pathFor(f);
      if (p) { await D.openPath(p); n++; }
      else { queue.push({ name: f.name, data: await f.arrayBuffer(), path: '', own: false }); openNext(); n++; }
    }
    if (!n) flash('Drop .dxf, .dwg or .mycad files here to open them (photos and PDFs: Insert menu)', 5000);
  });

  /* ---------- saving to a file on the computer ---------- */
  const toBuf = async d => d instanceof Blob ? d.arrayBuffer() : typeof d === 'string' ? new TextEncoder().encode(d).buffer
    : d instanceof ArrayBuffer ? d : ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : new TextEncoder().encode(String(d)).buffer;
  const dirOf = p => p ? p.replace(/[\\/][^\\/]*$/, '') : '';

  // used by MyCAD's own Save as DXF / Export (patched fileSave): a normal Windows Save dialog
  window.mycadDesktopSave = async (name, data, el) => {
    const say = t => { if (el) el.textContent = t; };
    say('Choose where to save…');
    try {
      const f = FILE.get(docm), p = await D.saveAs(name, await toBuf(data), f && dirOf(f.path));
      say(p ? 'Saved ' + p : 'Cancelled');
      if (p && /\.dxf$/i.test(p) && /\.dxf$/i.test(name) && $('sh-saveas') && !$('sh-saveas').hidden) { FILE.set(docm, { path: p, own: true }); refreshRecent(); }
      return !!p;
    } catch (err) { say('Could not save: ' + (err && err.message || err)); return false; }
  };

  const fileData = p => /\.(mycad|json)$/i.test(p) ? JSON.stringify(snapDoc()) : dxfOut(true);
  async function saveToFile(ask) {
    const f = FILE.get(docm);
    try {
      let p;
      if (f && f.own && f.path && !ask) p = await D.writeFile(f.path, await toBuf(fileData(f.path)));
      else {
        const base = (f && f.path ? f.path.replace(/^.*[\\/]/, '').replace(/\.(dwg|dxf|json|mycad)$/i, '') : '') || safeName(docm.name) || 'drawing';
        const ext = f && /\.mycad$/i.test(f.path) ? '.mycad' : '.dxf';
        p = await D.saveAs(base + ext, await toBuf(ext === '.mycad' ? JSON.stringify(snapDoc()) : dxfOut(true)), f && dirOf(f.path));
        if (!p) return;
        if (!/\.(dxf|mycad)$/i.test(p)) { flash('Saved ' + p); return; }
        // if another format was picked in the dialog, write the right content for it
        if (/\.mycad$/i.test(p) !== (ext === '.mycad')) await D.writeFile(p, await toBuf(fileData(p)));
      }
      FILE.set(docm, { path: p, own: true });
      dirty = false; autosave(); ui();
      flash('Saved to ' + p, 3500);
      refreshRecent();
    } catch (err) { flash('Could not save: ' + (err && err.message || err), 7000); }
  }

  /* web links (logo, help, notices) open in the web browser – never navigate the app away (that would ask about unsaved work) */
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || !/^https?:/i.test(a.href) || a.href.startsWith(location.origin)) return;
    e.preventDefault(); e.stopPropagation(); window.open(a.href, '_blank');
  }, true);

  /* ---------- keyboard ---------- */
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (c && !e.shiftKey && !e.altKey && k === 'o') { e.preventDefault(); e.stopImmediatePropagation(); D.openDialog(); }
    else if (c && e.shiftKey && !e.altKey && k === 's') { e.preventDefault(); e.stopImmediatePropagation(); saveToFile(false); }
  }, true);

  /* ---------- extra File menu items (added by the sync patch to renderMenu) ---------- */
  const short = p => p.replace(/^.*[\\/]/, '');
  window.mycadDesktopMenu = () => {
    const f = FILE.get(docm);
    let h = '<div class="msep"></div><div class="mh">This computer</div>' +
      mi('d-open', 'Open file… <small class="dk">Ctrl+O</small>') +
      mi('d-save', (f && f.own ? 'Save to ' + esc(short(f.path)) : 'Save to file…') + ' <small class="dk">Ctrl+Shift+S</small>') +
      mi('d-saveas', 'Save to file as…');
    /* one Recent list (owner 15 Dec 2026): files on this computer first, then drawings saved only inside MyCAD (marked) */
    const inApp = (typeof RECW !== 'undefined' ? RECW : []).slice(0, 4);
    if (RECENT.length || inApp.length) h += '<div class="mh">Recent</div>' + RECENT.slice(0, 6).map((p, i) => mi('d-r:' + i, esc(short(p)) + '<small class="dk">' + esc(dirOf(p)) + '</small>')).join('') +
      inApp.map(r => mi('rw:' + esc(r.id), esc(r.name) + '<small class="dk">saved in MyCAD' + (r.f ? ' · ' + esc(r.f) : '') + '</small>')).join('');
    h += '<div class="msep"></div>' + mi('d-autos', 'Autosaved copies…') + mi('d-join', 'Join a live session…') + mi('d-types', 'Windows file types…') + mi('d-about', 'About MyCAD for Windows') + (UPD ? mi('d-upd', '⬆ Update MyCAD to ' + esc(UPD)) : mi('d-chk', 'Check for updates'));
    return h;
  };
  window.mycadDesktopMenuAct = a => {
    if (a === 'd-open') D.openDialog();
    else if (a === 'd-save') saveToFile(false);
    else if (a === 'd-saveas') saveToFile(true);
    else if (a.startsWith('d-r:')) { const p = RECENT[+a.slice(4)]; if (p) D.openRecent(p); }
    else if (a === 'd-join') openJoin();
    else if (a === 'd-types') openSheet('sh-dtypes');
    else if (a === 'd-about') openSheet('sh-dabout');
    else if (a === 'd-autos') D.openAutosaves();
    else if (a === 'd-upd' || a === 'd-chk') updateFlow();
  };

  /* ---------- small windows (same look as MyCAD's own sheets) ---------- */
  const st = document.createElement('style');
  st.textContent = '.mi .dk{float:right;margin-left:18px;color:var(--mut);font-size:12px;font-weight:400;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.lbdl{display:none!important}.dj{width:100%;height:44px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);font:inherit;padding:0 10px}';
  document.head.appendChild(st);
  const wrap = document.createElement('div');
  wrap.innerHTML =
    '<div class="sheet ctr" id="sh-djoin" hidden><div class="pan"><div class="ph"><h2>Join a live session</h2><button class="ib" data-dclose>Close</button></div>' +
    '<p class="note">Paste the link the host sent you (https://mycad.work/?join=…) or type the session code.</p>' +
    '<input class="dj" id="dj-in" placeholder="Link or code" autocomplete="off" spellcheck="false">' +
    '<div class="btns"><button class="ib pri" id="dj-ok">Join</button></div><p class="msg" id="dj-m"></p></div></div>' +
    '<div class="sheet ctr" id="sh-dtypes" hidden><div class="pan"><div class="ph"><h2>Windows file types</h2><button class="ib" data-dclose>Close</button></div>' +
    '<p class="note">Adds MyCAD to the Start menu and the desktop, makes .mycad files open in MyCAD, and puts MyCAD in the "Open with" list for .dxf and .dwg files. ' +
    'To make MyCAD the program that always opens DXF or DWG files: right-click a file → Open with → Choose another app → MyCAD → Always.</p>' +
    '<div class="btns"><button class="ib pri" id="dt-on">Add MyCAD</button><button class="ib" id="dt-off">Remove</button></div><p class="msg" id="dt-m"></p></div></div>' +
    '<div class="sheet ctr" id="sh-dabout" hidden><div class="pan"><div class="ph"><h2>MyCAD for Windows</h2><button class="ib" data-dclose>Close</button></div>' +
    '<p class="note" id="da-v"></p>' +
    '<p class="note">Opening DWG files uses GNU LibreDWG (free software, GNU GPL v3 or later), which runs as a separate program on this computer and turns the DWG into DXF. ' +
    'Nothing is uploaded. <button class="lk" id="da-n">Licence notice</button></p>' +
    '<p class="note">Drawings saved with File → Save stay in MyCAD on this computer (and in your account when logged in). Save to file writes a .dxf (opens in AutoCAD, and in MyCAD with all its details) or a .mycad file.</p>' +
    '<p class="note">© 2026 Hoang Le Minh (Myformulas.net). MyCAD is free software under the GNU AGPL-3.0; the name and logo are trademarks. Library items of public agencies are not part of the open source and are loaded from mycad.work.</p>' +
    '<p class="note">AutoCAD and DWG are registered trademarks of Autodesk, Inc. MyCAD is not affiliated with, endorsed by or sponsored by Autodesk.</p></div></div>';
  document.body.append(...wrap.children);
  function openSheet(id) { openSh(id); }
  document.querySelectorAll('[data-dclose]').forEach(b => b.addEventListener('click', () => { b.closest('.sheet').hidden = true; }));
  addEventListener('keydown', e => { if (e.key === 'Escape') ['sh-djoin', 'sh-dtypes', 'sh-dabout'].forEach(id => { const s = $(id); if (s && !s.hidden) s.hidden = true; }); });

  $('da-v').textContent = 'MyCAD for Windows ' + D.version + ' · Electron ' + D.electron + ' · Source code: github.com/LeHoang102/myCAD (AGPL-3.0)';
  $('da-n').onclick = () => window.open('https://mycad.work/dwg/THIRD-PARTY-NOTICES.txt', '_blank');

  function openJoin() { $('dj-in').value = ''; $('dj-m').textContent = ''; openSh('sh-djoin'); setTimeout(() => $('dj-in').focus(), 50); }
  $('dj-ok').onclick = async () => {
    const v = $('dj-in').value.trim(), m = /(?:[?&]join=)?([a-z0-9]{6,20})\s*$/i.exec(v);
    if (!m) { $('dj-m').textContent = 'Paste the whole link, or the code after join='; return; }
    if (CO) { $('dj-m').textContent = 'Leave the current live session first'; return; }
    try { await D.join(m[1]); } catch (err) { $('dj-m').textContent = err.message; }
  };
  $('dj-in').addEventListener('keydown', e => { if (e.key === 'Enter') $('dj-ok').click(); });
  const types = on => async () => {
    $('dt-m').textContent = '…';
    try { await D.fileTypes(on); $('dt-m').textContent = on ? 'Done – MyCAD is in the Start menu, on the desktop and in "Open with".' : 'Removed.'; }
    catch (err) { $('dt-m').textContent = 'Could not change it: ' + err.message; }
  };
  $('dt-on').onclick = types(true);
  $('dt-off').onclick = types(false);

  /* ---------- Google login: in the user's web browser, then back here ---------- */
  window.mycadDesktopGoogle = async () => {
    if (!SB) return;
    const acc = $('sh-acc');
    if (acc) acc.hidden = true;
    flash('Finish the Google login in your web browser, then come back to MyCAD', 12000);
    try {
      const h = await D.googleLogin(SB.url);
      history.replaceState(null, '', location.pathname + location.search + '#' + h);
      await oauthReturn();
      try { renderAcc(); } catch (_) {}
    } catch (err) {
      const msg = String(err && err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
      flash('Google login: ' + msg + '. You can also log in with e-mail and password.', 9000);
    }
  };

  if (D.test) window.__t = code => eval(code); // automated tests only (MYCAD_TEST=1)
  D.ready();
})();
