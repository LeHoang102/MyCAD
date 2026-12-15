// MyCAD offline helper. Change VERSION whenever you upload a new index.html.
const VERSION = 'mycad-1.0.0-2026-12-15b';   /* MyCAD webapp R6 – same files on www.myformulas.net/mycad/ and mycad.work */
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './mf-logo.webp'];
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];
// R68d: cdn.jsdelivr.net serves the DWG converter (LibreDWG, about 8 MB), kept after first use. R68f: DWG is off in the web version.
const EXTERNAL = /^(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    // PDF tools are cached too, so they work offline. A failure here is not fatal.
    await Promise.all(LIBS.map(u => fetch(u).then(r => r.ok && c.put(u, r)).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin && !EXTERNAL.test(u.hostname)) return;
  // R68e: a request that asks for no cache (e.g. dwg/selftest.html reading index.html) goes straight to the network.
  if (r.cache === 'no-store') return;
  // Settings file: always try the network first so edits apply straight away.
  if (u.origin === location.origin && u.pathname.endsWith('/config.js')) {
    e.respondWith(fetch(r).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(r, copy)); return res; }).catch(() => caches.match(r)));
    return;
  }
  // Pages: try the network first so updates show up, fall back to the saved copy offline.
  // R68e: only the app page itself is kept as the offline copy. Before, opening any page under /mycad/ (the licence notice,
  // dwg/selftest.html) replaced the saved MyCAD page, so MyCAD offline could show that page instead.
  const scope = new URL(self.registration.scope).pathname;
  if (r.mode === 'navigate' && u.origin === location.origin && !(u.pathname === scope || u.pathname === scope + 'index.html' || u.pathname === '/')) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put('./index.html', copy));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  // Everything else: saved copy first, refreshed in the background.
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(res => {
      if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
