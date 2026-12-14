"""R66b – MyCAD commands: Fillet, Chamfer, Array (rectangular, polar), Revision cloud, Hatch, export footer, desktop bars.
Serve the app first (python3 tests/serve.py), then run this file"""
from playwright.sync_api import sync_playwright
n=f=0
def ok(c,m):
    global n,f; n+=1
    if not c: f+=1; print('FAIL',m)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1366,'height':860}); ctx.add_init_script("try{localStorage.setItem('mycad-hide-shortcuts','1')}catch(e){}")
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8890/mycad/'); pg.wait_for_timeout(800); [s.evaluate("e=>e.hidden=true") for s in pg.query_selector_all('.sheet')]
    W=lambda x,y: pg.evaluate(f"(()=>{{const d=__dbg(),s=d.toS([{x},{y}]);return[s[0]+d.cv.left,s[1]+d.cv.top]}})()")
    run=lambda c: (pg.keyboard.press('Escape'), pg.keyboard.type(c), pg.keyboard.press('Enter'), pg.wait_for_timeout(200))
    keep=lambda c: (pg.keyboard.type(c), pg.keyboard.press('Enter'), pg.wait_for_timeout(200))
    ok(pg.evaluate("getComputedStyle(document.getElementById('rbar')).display")!='none' and pg.evaluate("document.getElementById('pnl').parentNode.id")=='rtop', 'desktop: right bar holds the panel')
    pg.evaluate("__add({t:'ln',L:0,a:[0,0],b:[3000,0]});__add({t:'ln',L:0,a:[0,-500],b:[0,2500]});__add({t:'ln',L:0,a:[5000,0],b:[8000,0]});__add({t:'ln',L:0,a:[5200,200],b:[5200,2500]});__add({t:'ci',L:0,c:[1500,5000],r:400})")
    pg.click('#fit'); pg.wait_for_timeout(300)
    run('F'); pg.fill('#c-fr','500'); pg.mouse.click(*W(2000,0)); pg.mouse.click(*W(0,1500)); pg.wait_for_timeout(200)
    e=pg.evaluate("__dbg().ents"); ok(abs(e[0]['b'][0]-500)<1e-6 and abs(e[1]['b'][1]-500)<1e-6 and any(x['t']=='pl' for x in e), 'fillet R500: lines end at the tangent points, arc added')
    run('CHA'); pg.fill('#c-c1','300'); pg.fill('#c-c2','300'); pg.mouse.click(*W(7000,0)); pg.mouse.click(*W(5200,1500)); pg.wait_for_timeout(200)
    e=pg.evaluate("__dbg().ents"); ok(e[-1]['t']=='ln' and e[-1]['a']==[5500,0] and e[-1]['b']==[5200,300], 'chamfer 300 × 300 line')
    pg.keyboard.press('Escape'); pg.mouse.click(*W(1900,5000)); keep('AR'); pg.fill('#c-ar','2'); pg.fill('#c-ac','3'); pg.fill('#c-adx','1200'); pg.fill('#c-ady','1200'); pg.click('#pnl [data-a=arrap]'); pg.wait_for_timeout(200)
    ok(pg.evaluate("__dbg().ents.filter(e=>e.t==='ci').length")==6, 'rectangular array 2 × 3')
    pg.keyboard.press('Escape'); pg.mouse.click(*W(1900,5000)); keep('AR'); pg.click('#pnl [data-a=arr-p]'); pg.mouse.click(*W(1500,3800)); pg.fill('#c-an','4'); pg.fill('#c-aa','360'); pg.click('#pnl [data-a=arrap]'); pg.wait_for_timeout(200)
    ok(pg.evaluate("__dbg().ents.filter(e=>e.t==='ci').length")==9, 'polar array of 4 about a picked centre')
    pg.click('#fit'); pg.wait_for_timeout(200); run('REVCLOUD'); pg.click('#pnl [data-a=rvm-r]'); pg.mouse.click(*W(4000,2000)); pg.mouse.click(*W(7000,4000)); pg.wait_for_timeout(200)
    c=pg.evaluate("__dbg().ents.at(-1)"); ok(c['t']=='pl' and c['cl'] and len(c['pts'])>50, 'revision cloud')
    d=pg.evaluate("dxfOut(false)"); ok('Drawn with MyCAD' in d and pg.evaluate("parseDXF(dxfOut(false)).every(e=>!(e.s||'').includes('Drawn with'))"), 'DXF footer, not read back')
    ok(errs==[], 'no page errors '+str(errs))
    print(('FAILED %d'%f) if f else 'all %d checks passed – mycad commands'%n); b.close()
