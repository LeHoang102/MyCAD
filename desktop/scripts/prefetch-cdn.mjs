// Downloads the libraries MyCAD loads on demand (PDF import/export, the DWG converter, the two fonts) into ./cdn-seed,
// so the installed app works fully offline from the first start. Run on the build computer (needs internet):
//   node scripts/prefetch-cdn.mjs
// The file names are the same hashes main.js uses for its cache (sha256 of the URL, first 40 hex characters).
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'cdn-seed');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const DWG = 'https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@0.9.10/wasm/';
const LIST = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  DWG + 'libredwg-web.js',
  DWG + 'libredwg-web.wasm',
  'https://mycad.work/lib-lta.js',
  'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600;700&family=Roboto:wght@300;400&display=swap'
];
const key = u => crypto.createHash('sha256').update(u).digest('hex').slice(0, 40);

fs.mkdirSync(out, { recursive: true });
let n = 0, bytes = 0;
async function get(u) {
  const r = await fetch(u, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(r.status + ' ' + u);
  const type = r.headers.get('content-type') || 'application/octet-stream', body = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(path.join(out, key(u)), body);
  fs.writeFileSync(path.join(out, key(u) + '.json'), JSON.stringify({ url: u, type, t: Date.now() }));
  n++; bytes += body.length;
  console.log(`  ${(body.length / 1024).toFixed(0).padStart(6)} kB  ${u}`);
  return { type, body };
}
for (const u of LIST) {
  try {
    const r = await get(u);
    if (/text\/css/.test(r.type)) for (const m of r.body.toString('utf8').matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)) await get(m[1]);
  } catch (err) { console.warn('  ! skipped (MyCAD downloads it on first use instead): ' + err.message); }
}
console.log(`${n} files, ${(bytes / 1048576).toFixed(1)} MB in ${out}`);
