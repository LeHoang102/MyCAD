// Copies the MyCAD web app (../web in this repo) into ./app and applies the desktop patches.
// Run again after every change to the web app:   node scripts/sync-web.mjs ../web
// Every patch must match exactly once; if the web code changed so a patch no longer fits, the script stops and says which.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const src = path.resolve(process.argv[2] || path.join(root, '..', 'web'));
const dst = path.join(root, 'app');
if (!fs.existsSync(path.join(src, 'index.html'))) { console.error('MyCAD web app not found at ' + src); process.exit(1); }

const SKIP = new Set(['sw.js', 'manifest.webmanifest', 'selftest.html']); // web-only files
fs.rmSync(dst, { recursive: true, force: true });
(function copy(a, b) {
  fs.mkdirSync(b, { recursive: true });
  for (const e of fs.readdirSync(a, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const s = path.join(a, e.name), d = path.join(b, e.name);
    e.isDirectory() ? copy(s, d) : fs.copyFileSync(s, d);
  }
})(src, dst);

function patch(file, list) {
  const f = path.join(dst, file);
  let t = fs.readFileSync(f, 'utf8');
  for (const [name, from, to] of list) {
    const n = t.split(from).length - 1;
    if (n !== 1) { console.error(`Patch "${name}" in ${file}: expected 1 match, found ${n}. Update scripts/sync-web.mjs.`); process.exit(2); }
    t = t.replace(from, () => to);
    console.log('  ✓ ' + name);
  }
  fs.writeFileSync(f, t);
}

console.log('index.html');
patch('index.html', [
  ['DWG opening on (desktop only)',
    'let DWG_IMPORT=false;',
    'let DWG_IMPORT=!!window.mycadDesktop;'],
  ['pdf.js from the local cache',
    "const B='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/';",
    "const B=(window.mycadDesktop?'cdn/':'https://')+'cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/';"],
  ['jsPDF from the local cache',
    "loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js')",
    "loadScript((window.mycadDesktop?'cdn/':'https://')+'cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js')"],
  ['web fonts from the local cache',
    'href="https://fonts.googleapis.com/css2?',
    'href="cdn/fonts.googleapis.com/css2?'],
  ['live-session links point to mycad.work',
    'function coLink(code){const u=new URL(location.href);',
    "function coLink(code){const u=new URL(window.mycadDesktop?'https://mycad.work/':location.href);"],
  ['Google login in the web browser',
    "location.href=SB.url+'/auth/v1/authorize?provider=google&redirect_to='",
    "if(window.mycadDesktop){mycadDesktopGoogle();return}location.href=SB.url+'/auth/v1/authorize?provider=google&redirect_to='"],
  ['Windows Save dialogs instead of the browser folder picker',
    'const canDir=()=>!!window.showDirectoryPicker&&!DL;',
    'const canDir=()=>!!window.showDirectoryPicker&&!DL&&!window.mycadDesktop;'],
  ['Windows Save dialog for every saved file',
    'function fileSave(name,data,el){',
    'function fileSave(name,data,el){if(window.mycadDesktop)return mycadDesktopSave(name,data,el);'],
  ['.mycad files',
    "f.name.replace(/\\.(dxf|dwg|json|txt)+$/i,'')",
    "f.name.replace(/\\.(dxf|dwg|json|txt|mycad)+$/i,'')"],
  ['.mycad in the file picker',
    'accept=".dxf,.DXF,.dwg,.DWG,.json,',
    'accept=".dxf,.DXF,.dwg,.DWG,.mycad,.json,'],
  ['File menu: "This computer" items',
    "mi('savedxf','Save as DXF…')+",
    "mi('savedxf','Save as DXF…')+(window.mycadDesktopMenu?mycadDesktopMenu():'')+"],
  ['File menu: desktop actions',
    "if(a==='settings'){openSet();return}",
    "if(a&&a.startsWith('d-')&&window.mycadDesktopMenuAct){mycadDesktopMenuAct(a);return}if(a==='settings'){openSet();return}"],
  // MyCAD's script is one { … } block, so its names are only visible inside it: the desktop part goes in at its end
  ['desktop script (inside MyCAD\'s script block)',
    '\n}\n</script>',
    '\n/* ===== MyCAD for Windows (desktop/desktop.js) ===== */\n' + fs.readFileSync(path.join(root, 'desktop', 'desktop.js'), 'utf8') + '\n}\n</script>'],
]);

console.log('dwg/dwg-worker.js');
patch('dwg/dwg-worker.js', [
  ['LibreDWG from the local cache (offline after the first DWG, or bundled)',
    'const LIB = `https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@${VER}/wasm/`;',
    'const LIB = new URL(`../cdn/cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@${VER}/wasm/`, self.location.href).href;'],
]);

const ver = (/VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(src, 'sw.js'), 'utf8')) || [])[1];
fs.writeFileSync(path.join(dst, 'WEB-VERSION.txt'), `Synced from ${src}\nWeb service-worker version: ${ver}\nDate: ${new Date().toISOString()}\n`);
console.log('App copied to ' + dst + ' (web version ' + ver + ')');
