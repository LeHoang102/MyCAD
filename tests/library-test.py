"""MyCAD core – library: open-source items only, insert works, no page errors.
Serve the app first (python3 tests/serve.py), then run this file"""
from playwright.sync_api import sync_playwright
import os, re
n = f = 0
def ok(c, m):
    global n, f; n += 1
    if not c: f += 1; print('FAIL', m)

html = open(os.path.join(os.path.dirname(__file__), '..', 'web', 'index.html'), encoding='utf8').read()
ok(not re.search(r'\(LTA\)|SDRE14|DRA2|DRA3|CLW3|Precast channel|Box culvert|U-drain|linkway', html, re.I), 'no LTA standard details in the core')
ok('supabase.co' not in open(os.path.join(os.path.dirname(__file__), '..', 'web', 'config.js'), encoding='utf8').read(), 'config.js has no project keys')

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1366, 'height': 860}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('mycad-hide-shortcuts','1')}catch(_){}")
    pg.goto('http://localhost:8890/mycad/'); pg.wait_for_timeout(900)
    pg.evaluate("openLib()"); pg.wait_for_timeout(300)
    txt = pg.inner_text('#libp')
    for fam in ['H-column', 'Steel beam', 'Sheet pile', 'Cofferdam', 'SBP wall', 'D-wall', 'L-wall', 'Gravity wall', 'VIG', 'Barrier']:
        ok(fam in txt, 'library shows ' + fam)
    for fam in ['C-Drain', 'U-Drain', 'Culvert', 'Linkway', 'B-Channel', 'S-Drain']:
        ok(fam not in txt, 'library has no ' + fam)
    n0 = pg.evaluate("__dbg().ents.length")
    tile = pg.locator('#libp >> text=H-column').first; tile.click(); pg.wait_for_timeout(200)
    place = pg.locator('#libp button', has_text=re.compile('Place'))
    if place.count(): place.first.click(); pg.wait_for_timeout(200)
    cv = pg.evaluate("__dbg().cv"); pg.mouse.click(cv['left'] + 500, cv['top'] + 400); pg.wait_for_timeout(300)
    ok(pg.evaluate("__dbg().ents.length") == n0 + 1, 'H-column placed')
    ok(errs == [], 'no page errors ' + str(errs))
    b.close()
print(('FAILED %d' % f) if f else 'all %d checks passed – core library' % n)
