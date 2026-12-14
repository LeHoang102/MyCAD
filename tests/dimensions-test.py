"""R68i – MyCAD: dimension sizes in drawing units (PDF = drawing), Settings sheet, linear / aligned / continue dimensions.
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
    pg.evaluate("__add({t:'pl',L:0,cl:true,pts:[[0,0],[4000,0],[4000,3000],[0,3000]]});__add({t:'ln',L:0,a:[0,0],b:[4000,3000]})")
    pg.click('#fit'); pg.wait_for_timeout(300); pg.mouse.move(683,300); pg.mouse.wheel(0,500); pg.wait_for_timeout(200)
    pg.click('#o-grid')  # snap to objects only
    # linear horizontal: two corners, line placed below
    run('DLI'); pg.mouse.click(*W(0,0)); pg.mouse.click(*W(4000,0)); pg.mouse.click(*W(2000,-600)); pg.wait_for_timeout(150)
    e=pg.evaluate("__dbg().ents.at(-1)"); ok(e['t']=='dm' and e.get('d')==0 and abs(e['o']+600)<60, 'linear horizontal dimension, 3 picks: %s'%e)
    # linear vertical picked on the diagonal points
    run('DLI'); pg.mouse.click(*W(0,0)); pg.mouse.click(*W(4000,3000)); pg.mouse.click(*W(4700,1500)); pg.wait_for_timeout(150)
    e=pg.evaluate("__dbg().ents.at(-1)"); g=pg.evaluate("(()=>{const e=__dbg().ents.at(-1);return dimGeo(e).len})()")
    ok(abs(e.get('d',9)-1.5707963)<1e-6 and abs(g-3000)<1e-6, 'linear vertical measures 3000 (%s)'%g)
    # aligned
    run('DAL'); pg.mouse.click(*W(0,0)); pg.mouse.click(*W(4000,3000)); pg.mouse.click(*W(1500,2500)); pg.wait_for_timeout(150)
    g=pg.evaluate("(()=>{const e=__dbg().ents.at(-1);return [e.d===undefined,dimGeo(e).len]})()"); ok(g[0] and abs(g[1]-5000)<1e-6, 'aligned measures 5000')
    # continue from the first (horizontal) dimension
    pg.evaluate("__add({t:'ln',L:0,a:[6000,0],b:[6000,1000]})")
    run('DCO'); pg.click('#bar [data-a=dm-cb], #rbar [data-a=dm-cb]'); pg.mouse.click(*W(2000,-600)); pg.mouse.click(*W(6000,0)); pg.wait_for_timeout(150)
    r=pg.evaluate("(()=>{const E=__dbg().ents.filter(e=>e.t==='dm'),a=E[0],c=E.at(-1),A=dimGeo(a),C=dimGeo(c);return[E.length,c.a,C.len,Math.abs(A.A[1]-C.A[1])]})()")
    ok(r[0]==4 and r[1]==[4000,0] and abs(r[2]-2000)<1e-6 and r[3]<1e-6, 'continued dimension 2000 on the same line: %s'%r)
    # undo removes the continued one
    pg.keyboard.press('Escape'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(100)
    ok(pg.evaluate("__dbg().ents.filter(e=>e.t==='dm').length")==3, 'undo continued dimension')
    # settings: dimension text 100 mm, grid 500
    pg.click('#setb'); pg.wait_for_timeout(150); ok(pg.is_visible('#sh-set'), 'settings sheet opens from the gear icon')
    pg.fill('#s-dh','100'); pg.fill('#s-grid','500'); pg.select_option('#s-dd','1'); pg.fill('#s-su',' mm'); pg.click('#s-ok'); pg.wait_for_timeout(150)
    ok(pg.evaluate("__st().st.dh")==100 and pg.evaluate("__st().step")==500, 'settings stored with the drawing; grid step 500')
    ok(pg.evaluate("dfmt(2000)")=='2000.0 mm', 'decimals and suffix')
    # export: the dimension text height relative to the drawing is the same on screen and in the exported image
    rel=pg.evaluate("""(()=>{const out=[];const orig=CanvasRenderingContext2D.prototype.fillText;const fonts=[];CanvasRenderingContext2D.prototype.fillText=function(t,x,y){fonts.push([t,parseFloat(this.font.match(/([\\d.]+)px/)[1])]);return orig.apply(this,arguments)};
      const list=__dbg().ents,b=bbAll(list);for(const w of [1400,3200]){fonts.length=0;const c=document.createElement('canvas');c.width=w;c.height=w;const v=viewFor(b,w,w,w*.04);renderScene(c,w,w,v,{list,lw:1.6,fs:w/1400,mono:true});
      const f=fonts.find(q=>q[0].startsWith('4000'));out.push(f[1]/v.s)}CanvasRenderingContext2D.prototype.fillText=orig;return out})()""")
    ok(abs(rel[0]-100)<0.5 and abs(rel[1]-100)<0.5, 'exported dimension text = 100 mm at any export size: %s'%rel)
    # DXF: the exploded dimension text has the set height and the suffix
    d=pg.evaluate("parseDXF(dxfOut(false)).filter(e=>e.t==='tx'&&e.s==='4000.0 mm')")
    ok(len(d)==1 and abs(d[0]['h']-100)<1e-6, 'DXF dimension text 100 mm')
    # per-dimension text height override in properties, and scaling keeps the direction
    pg.evaluate("(()=>{const e=__dbg().ents.find(e=>e.t==='dm'&&e.d===0);const n=xf({...e,th:50},[0,1,-1,0,0,0]);window.__r=[n.d,n.th]})()")
    r=pg.evaluate("window.__r"); ok(abs(r[0]-1.5707963)<1e-6 and r[1]==50, 'rotating a horizontal dimension turns its direction')
    # reload keeps the settings
    pg.wait_for_timeout(900); pg.reload(); pg.wait_for_timeout(900); [s.evaluate("e=>e.hidden=true") for s in pg.query_selector_all('.sheet')]
    run("OPEN"); pg.wait_for_timeout(500); pg.click('#sh-open [data-o=__cur]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("__st().st.dh")==100 and pg.evaluate("__st().step")==500, 'settings kept after reload')
    ok(errs==[], 'no page errors '+str(errs))
    print(('FAILED %d'%f) if f else 'all %d checks passed – mycad R68i'%n); b.close()
