"""R69b – MyCAD: named dimension styles and text styles (Settings sheet), objects keep the style, arrows / dots, suffix and
decimals per style, font per text style, rename / delete follow to the objects, styles saved with the drawing, DXF STYLE table.
Serve the app first (python3 tests/serve.py), then run this file"""
from playwright.sync_api import sync_playwright
n=f=0
def ok(c,m):
    global n,f; n+=1
    if not c: f+=1; print('FAIL',m)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1366,'height':860}); ctx.add_init_script("try{localStorage.setItem('mycad-hide-shortcuts','1');localStorage.removeItem('mycad-st')}catch(e){}")
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8890/mycad/'); pg.wait_for_timeout(800); [s.evaluate("e=>e.hidden=true") for s in pg.query_selector_all('.sheet')]
    W=lambda x,y: pg.evaluate(f"(()=>{{const d=__dbg(),s=d.toS([{x},{y}]);return[s[0]+d.cv.left,s[1]+d.cv.top]}})()")
    run=lambda c: (pg.keyboard.press('Escape'), pg.keyboard.type(c), pg.keyboard.press('Enter'), pg.wait_for_timeout(200))
    pg.evaluate("__add({t:'pl',L:0,cl:true,pts:[[0,0],[4000,0],[4000,3000],[0,3000]]})")
    pg.click('#fit'); pg.wait_for_timeout(300); pg.mouse.move(683,300); pg.mouse.wheel(0,500); pg.wait_for_timeout(200); pg.click('#o-grid')
    # a dimension in Standard first
    run('DLI'); pg.mouse.click(*W(0,0)); pg.mouse.click(*W(4000,0)); pg.mouse.click(*W(2000,-600)); pg.wait_for_timeout(150)
    e0=pg.evaluate("__dbg().ents.at(-1)"); ok(e0['t']=='dm' and 'ds' not in e0, 'Standard dimension has no style tag')
    # settings: new text style (serif, bold, 120 high) and new dimension style (arrows, suffix mm, 1 decimal, text style = the new one)
    run('SET'); pg.wait_for_timeout(200)
    pg.click('#s-tsnew'); pg.fill('#s-tsn','Notes'); pg.select_option('#s-tf','serif'); pg.check('#s-tb'); pg.fill('#s-txh','120'); pg.fill('#s-wf','1')
    pg.click('#s-dsnew'); pg.fill('#s-dsn','Arrows mm'); pg.select_option('#s-dar','arrow'); pg.fill('#s-su',' mm'); pg.select_option('#s-dd','1'); pg.fill('#s-dh','90')
    pg.select_option('#s-dts','Notes')
    pg.click('#s-ok'); pg.wait_for_timeout(200)
    st=pg.evaluate("__st().ST"); ok(st['cts']=='Notes' and st['cds']=='Arrows mm', 'current styles set: %s / %s'%(st.get('cts'),st.get('cds')))
    ok(any(q['n']=='Notes' and q['f']=='serif' and q['b'] and q['h']==120 for q in st['tss']), 'text style saved: %s'%st['tss'])
    ok(any(q['n']=='Arrows mm' and q['ar']=='arrow' and q['su']==' mm' and q['dd']==1 and q['dh']==90 and q['ts']=='Notes' for q in st['dss']), 'dimension style saved: %s'%st['dss'])
    ok(st['dh']>0 and st['su']=='', 'Standard keeps its own values')
    # new dimension takes the current style; label with style suffix and decimals; exploded export has arrow triangles and the style font
    run('DLI'); pg.mouse.click(*W(0,0)); pg.mouse.click(*W(0,3000)); pg.mouse.click(*W(-700,1500)); pg.wait_for_timeout(150)
    e=pg.evaluate("__dbg().ents.at(-1)"); ok(e.get('ds')=='Arrows mm', 'new dimension tagged with the current style')
    r=pg.evaluate("(()=>{const E=__dbg().ents,e=E.at(-1),a=E.find(x=>x.t==='dm'&&!x.ds);return[dfmt(3000,e),dfmt(4000,a),DS(e).ar,DS(e).h,DS(a).ar]})()")
    ok(r[0]=='3000.0 mm' and r[1]=='4000' and r[2]=='arrow' and r[3]==90 and r[4]=='tick', 'per-style format / ends: %s'%r)
    ok(pg.evaluate("__dbg().ents.filter(e=>e.t==='dm'&&!e.ds).length")==1, 'existing dimension stays Standard')
    # text: text style applied (height default 120), font family serif bold when drawn
    pg.evaluate("(()=>{const e={t:'tx',L:0,ts:'Notes',p:[500,500],s:'NOTE',h:120,wf:1,r:0};__add(e)})()")
    fam=pg.evaluate("__tfont(__dbg().ents.at(-1))"); ok('Times' in fam and fam.startswith('600'), 'text style font: '+fam)
    # rename and delete follow to the objects
    run('SET'); pg.wait_for_timeout(150); pg.select_option('#s-ds','Arrows mm'); pg.fill('#s-dsn','Arrow'); pg.click('#s-ok'); pg.wait_for_timeout(150)
    ok(pg.evaluate("__dbg().ents.at(-2).ds")=='Arrow', 'rename follows to the dimension')
    run('SET'); pg.wait_for_timeout(150); pg.select_option('#s-ts','Notes'); pg.click('#s-tsdel'); pg.click('#s-ok'); pg.wait_for_timeout(150)
    r=pg.evaluate("(()=>{const E=__dbg().ents;return[E.at(-1).ts||null,__st().ST.cts,(__st().ST.dss.find(q=>q.n==='Arrow')||{}).ts]})()")
    ok(r==[None,'Standard','Standard'], 'delete: text back to Standard, dimension style text style reset: %s'%r)
    # saved with the drawing
    ok(len(pg.evaluate("__st().st.dss"))==1, 'styles in the drawing file (st)')
    # properties: change the style of a selected dimension back to Standard
    pg.evaluate("(()=>{const d=__dbg();d.sel.length=0;d.sel.push(d.ents.at(-2))})()")
    # DXF STYLE table
    pg.evaluate("__add({t:'tx',L:0,ts:'Notes',p:[0,0],s:'x',h:10,r:0})")
    run('SET'); pg.wait_for_timeout(150); pg.click('#s-tsnew'); pg.fill('#s-tsn','Title 2'); pg.select_option('#s-tf','mono'); pg.click('#s-ok'); pg.wait_for_timeout(150)
    pg.evaluate("__add({t:'tx',L:0,ts:'Title 2',p:[0,0],s:'y',h:10,r:0})")
    dx=pg.evaluate("dxfOut(false)")
    ok('TITLE_2' in dx and 'cour.ttf' in dx and dx.count('\nSTYLE\n')>=2, 'DXF STYLE table and text style name')
    ok(not errs, 'no page errors: %s'%errs[:2])
    b.close()
print(('r69b: %d of %d checks FAILED'%(f,n)) if f else 'r69b: all %d checks passed'%n)
