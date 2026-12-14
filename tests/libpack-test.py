"""MyCAD – library packs (MYCAD_CONFIG.libPacks + MYCAD_LIBPACK). A small test pack is served instead of a real one.
Serve the app first (python3 tests/serve.py), then run this file.   PACK=path/to/pack.js runs it with that pack instead."""
from playwright.sync_api import sync_playwright
import os
n = f = 0
def ok(c, m):
    global n, f; n += 1
    if not c: f += 1; print('FAIL', m)

TEST_PACK = r'''MYCAD_LIBPACK(function(A){const{PL,LN,TX,fmt}=A;
function slab(Q){return[PL([[0,0],[Q.W,0],[Q.W,Q.T],[0,Q.T]]),TX([0,-Q.T],'SLAB '+fmt(Q.W),Q.T*.4)]}
return{items:[{name:'Test slab',cat:'Test pack',params:[{k:'W',label:'Width',def:2000},{k:'T',label:'Thickness',def:200}],sizes:[{name:'2 m',W:2000,T:200}],gen:slab}],meta:{'Test slab':{fam:'Test slab',cp:'top'}}}});'''
pack = open(os.environ['PACK']).read() if os.environ.get('PACK') else TEST_PACK

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 860})
    ctx.add_init_script("try{localStorage.setItem('mycad-hide-shortcuts','1');localStorage.setItem('mycad-test','1')}catch(_){}")
    ctx.route('**/mycad/config.js', lambda r: r.fulfill(content_type='text/javascript', body='window.MYCAD_CONFIG={supabaseUrl:"",supabaseAnonKey:"",libPacks:["pack-test.js"]};'))
    ctx.route('**/mycad/pack-test.js', lambda r: r.fulfill(content_type='text/javascript', body=pack))
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8890/mycad/'); pg.wait_for_timeout(1200)
    E = lambda c: pg.evaluate("c=>window.__ev(c)", c)
    names = E("LIB.map(x=>x.name)")
    extra = [x for x in names if x not in E("['Steel column (H)']") ]
    if os.environ.get('PACK'):
        lta = [x for x in names if 'Precast' in x or 'culvert' in x.lower() or 'linkway' in x.lower() or 'drain' in x.lower()]
        ok(len(lta) >= 8, 'LTA pack items loaded: ' + ', '.join(lta))
        # every pack item builds at its default size and at each listed size
        bad = E("(()=>{const o=[];for(const it of LIB.filter(x=>x.lta)){try{const Q=defQ(it);const a=buildItem(it,Q);if(!a.length)o.push(it.name+': empty');for(const s of it.sizes||[]){const b=buildItem(it,{...Q,...pickNums(s)});if(!b.length)o.push(it.name+' '+s.name)}}catch(e){o.push(it.name+': '+e.message)}}return o})()")
        ok(bad == [], 'all LTA items build ' + str(bad))
        ok(E("LIB.filter(x=>x.lta).length") >= 8 and E("LIB.filter(x=>x.lta).every(x=>x.fam)"), 'metadata (family, fixed detail) applied')
    else:
        ok('Test slab' in names, 'test pack item added to the library')
        it = E("(()=>{const it=LIB.find(x=>x.name==='Test slab');return{fam:it.fam,cp:it.cp,n:buildItem(it,defQ(it)).length}})()")
        ok(it['fam'] == 'Test slab' and it['cp'] == 'top' and it['n'] >= 1, 'pack metadata and drawing ' + str(it))
    E("openLib()"); pg.wait_for_timeout(300)
    ok(('Test slab' in pg.inner_text('#libp')) or os.environ.get('PACK'), 'shown in the Library window')
    ok(errs == [], 'no page errors ' + str(errs))
    b.close()
print(('FAILED %d' % f) if f else 'all %d checks passed – library packs' % n)
