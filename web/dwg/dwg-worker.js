/* MyCAD – DWG to DXF converter (R68d).
 *
 * This worker is a separate program from MyCAD. MyCAD sends it the bytes of a .dwg file and gets back plain DXF text,
 * which MyCAD's own DXF reader then opens. Nothing else is shared between the two.
 *
 * The conversion is done by GNU LibreDWG (https://www.gnu.org/software/libredwg/), free software under the
 * GNU General Public License version 3 or later, compiled to WebAssembly by the libredwg-web project
 * (https://github.com/mlightcad/libredwg-web, npm @mlightcad/libredwg-web). Its files are loaded unmodified from
 * jsDelivr at the pinned version below; the corresponding source code is at the two links above.
 * See THIRD-PARTY-NOTICES.txt in this folder.
 *
 * To host the files on this site instead of jsDelivr, copy the package's wasm/ folder here and set LIB to './lib/'.
 */
const VER = '0.9.10';
const LIB = `https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@${VER}/wasm/`;
let mod = null;

async function load() {
  if (!mod) {
    const m = await import(LIB + 'libredwg-web.js');
    mod = await m.default({ locateFile: f => LIB + f });
  }
  return mod;
}

self.onmessage = async e => {
  const { id, buf } = e.data || {};
  const say = o => self.postMessage(Object.assign({ id }, o));
  try {
    say({ st: 'load' });
    const M = await load();
    say({ st: 'conv' });
    const FS = M.FS, rm = p => { try { FS.unlink(p) } catch (_) {} };
    rm('in.dwg'); rm('out.dxf');
    FS.writeFile('in.dwg', new Uint8Array(buf));
    // LibreDWG returns a bit mask: values below 128 are warnings (for example unknown object classes) and the
    // output is still written; 128 and above is a critical error.
    let rc = -1;
    try { rc = M.dwg_write_dxf('in.dwg', 'out.dxf') } catch (err) { rc = 'exception: ' + (err && err.message || err) }
    let out = null;
    try { out = FS.readFile('out.dxf') } catch (_) {}
    rm('in.dwg'); rm('out.dxf');
    if (!out || out.length < 20) throw new Error('LibreDWG could not convert this file (code ' + rc + ')');
    const b = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    self.postMessage({ id, ok: true, rc, dxf: b }, [b]);
  } catch (err) {
    say({ ok: false, err: String(err && err.message || err) });
  }
};
