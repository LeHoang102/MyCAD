"""Builds the portable Windows version of MyCAD (a folder with MyCAD.exe, zipped) from the official Electron
Windows download – no Windows computer, Wine or npm needed.

    python3 scripts/make-portable.py <electron-vX-win32-x64.zip> [out-dir]

Steps: unpack Electron → remove its demo app → put MyCAD in resources/app → rename electron.exe to MyCAD.exe and give it
the MyCAD icon and name (scripts/pe_resources.py) → add cdn-seed (if prefetched) → zip.
"""
import json, os, shutil, sys, zipfile, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import pe_resources as PE

src_zip = sys.argv[1]
out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'dist')
pkg = json.load(open(os.path.join(ROOT, 'package.json')))
ver = pkg['version']
name = f'MyCAD-{ver}-Windows-x64'
stage = os.path.join(out_dir, name, 'MyCAD')
shutil.rmtree(os.path.join(out_dir, name), ignore_errors=True)
os.makedirs(stage)

with zipfile.ZipFile(src_zip) as z:
    z.extractall(stage)
os.remove(os.path.join(stage, 'resources', 'default_app.asar'))

app = os.path.join(stage, 'resources', 'app')
os.makedirs(app)
for f in ['main.js', 'preload.js', 'LICENSE.txt']:
    shutil.copy2(os.path.join(ROOT, f), app)
runtime_pkg = {k: pkg[k] for k in ['name', 'productName', 'version', 'description', 'author', 'homepage', 'license', 'main', 'mycad']}
json.dump(runtime_pkg, open(os.path.join(app, 'package.json'), 'w'), indent=2)
shutil.copytree(os.path.join(ROOT, 'app'), os.path.join(app, 'app'))
os.makedirs(os.path.join(app, 'build'))
shutil.copy2(os.path.join(ROOT, 'build', 'icon.ico'), os.path.join(app, 'build', 'icon.ico'))
seed = os.path.join(ROOT, 'cdn-seed')
if os.path.isdir(seed) and os.listdir(seed):
    shutil.copytree(seed, os.path.join(stage, 'resources', 'cdn-seed'))
    print('included cdn-seed (works offline from the first start)')

exe_src = os.path.join(stage, 'electron.exe')
pe = PE.PE(open(exe_src, 'rb').read())
pe.strip_signature()
PE.set_icon(pe, os.path.join(ROOT, 'build', 'icon.ico'))
PE.set_strings(pe, {'FileDescription': 'MyCAD', 'ProductName': 'MyCAD', 'CompanyName': 'Myformulas',
                    'InternalName': 'MyCAD', 'OriginalFilename': 'MyCAD.exe', 'LegalCopyright': '(c) 2026 Hoang Le Minh'})
open(os.path.join(stage, 'MyCAD.exe'), 'wb').write(pe.d)
os.remove(exe_src)

shutil.copy2(os.path.join(ROOT, 'READ-ME-FIRST.txt'), os.path.join(out_dir, name, 'READ-ME-FIRST.txt'))

zpath = os.path.join(out_dir, name + '.zip')
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    base = os.path.join(out_dir, name)
    for dp, dn, fn in os.walk(base):
        for f in sorted(fn):
            p = os.path.join(dp, f)
            z.write(p, os.path.relpath(p, out_dir))
h = hashlib.sha256(open(zpath, 'rb').read()).hexdigest()
print(f'{zpath}  {os.path.getsize(zpath)/1048576:.1f} MB  sha256 {h}')
