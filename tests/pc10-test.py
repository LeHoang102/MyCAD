"""MyCAD PC 1.0 – lineweight / linetype, typed points, arc, ellipse, match properties, measuring, Workspace + layouts,
viewports, title block fields, plot, save / reopen.   Serve the app first (python3 tests/serve.py), then run this file"""
from playwright.sync_api import sync_playwright
import json, re
n = f = 0
def ok(c, m):
    global n, f; n += 1
    if not c: f += 1; print('FAIL', m)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 860})
    ctx.add_init_script("try{localStorage.setItem('mycad-hide-shortcuts','1');localStorage.setItem('mycad-test','1')}catch(_){}")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8890/mycad/'); pg.wait_for_timeout(900)
    [s.evaluate("e=>e.hidden=true") for s in pg.query_selector_all('.sheet')]
    E = lambda c: pg.evaluate("c=>window.__ev(c)", c)
    def typ(s):
        pg.keyboard.type(s); pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    def cmd(c):
        pg.keyboard.press('Escape'); typ(c)

    # typed coordinates
    pg.mouse.click(700, 400); cmd('L'); typ('0,0'); typ('@1000,0'); typ('500<90')
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape')
    L = E("ents.filter(e=>e.t==='ln').map(e=>[e.a,e.b])")
    ok(len(L) == 2 and L[0] == [[0, 0], [1000, 0]] and abs(L[1][1][0] - 1000) < 1e-6 and abs(L[1][1][1] - 500) < 1e-6, 'typed points X,Y  @dx,dy  d<angle: ' + json.dumps(L))
    # direct distance along the cursor (rectangle by @w,h)
    cmd('REC'); typ('2000,0'); typ('@600,400'); pg.keyboard.press('Escape')
    R = E("ents.filter(e=>e.t==='pl').map(e=>e.pts)")
    ok(len(R) == 1 and R[0][2] == [2600, 400], 'rectangle by @600,400')

    # arc and ellipse
    cmd('A'); typ('0,0'); typ('500,500'); typ('1000,0'); pg.keyboard.press('Escape')
    a = E("ents.at(-1)")
    ok(a['t'] == 'pl' and not a['cl'] and a['pts'][0] == [0, 0] and a['pts'][-1] == [1000, 0] and len(a['pts']) > 40 and max(q[1] for q in a['pts']) > 499, 'arc through 3 points')
    cmd('EL'); typ('3000,0'); typ('@1000,0'); typ('@0,500'); pg.keyboard.press('Escape')
    e = E("ents.at(-1)")
    xs = [q[0] for q in e['pts']]; ys = [q[1] for q in e['pts']]
    ok(e['cl'] and abs(max(xs) - 4000) < 1 and abs(min(xs) - 2000) < 1 and abs(max(ys) - 500) < 1, 'ellipse 2000 × 1000')

    # layer lineweight / linetype → drawing + DXF
    E("(layers[0].lt='DASHED',layers[0].lw=0.5,ents.forEach(e=>e.L=0),true)")
    d = E("dxfOut(false)")
    ok('\nLTYPE\n' in d and '\nDASHED\n' in d and re.search(r'\nLAYER\n2\n0\n70\n0\n62\n-?\d+\n6\nDASHED', d) is not None, 'DXF: LTYPE table and layer linetype')
    ok(d.index('\nLTYPE\n') < d.index('\nLAYER\n'), 'DXF: LTYPE table before LAYER table')
    E("sel=[ents[0]];startCmd('props')"); pg.wait_for_timeout(150)
    ok(pg.query_selector('#p-lw') is not None and pg.query_selector('#p-lt') is not None, 'Properties: lineweight and linetype')
    pg.select_option('#p-lt', 'CENTER'); pg.wait_for_timeout(100)
    ok(E("ents[0].lt") == 'CENTER', 'object linetype override')
    d = E("dxfOut(false)")
    ok('\nCENTER\n' in d.split('ENTITIES')[1], 'DXF: object linetype')
    E("endCmd()")
    # match properties: line 2 gets line 1's linetype
    E("xCmd('match')"); E("cmd.src=ents[0]"); E("(ents[1].u=ents[1].u||'x1',true)")
    pt = E("toS(mid(ents[1].a,ents[1].b))"); cv = E("__dbg().cv")
    pg.mouse.click(cv['left'] + pt[0], cv['top'] + pt[1]); pg.wait_for_timeout(150)
    ok(E("ents[1].lt") == 'CENTER', 'match properties copies the linetype')
    E("endCmd()")
    # screen draw with lineweights + linetypes does not fail
    E("(ST.slw=true,req(),true)"); pg.wait_for_timeout(150); E("(ST.slw=false,true)")

    # measuring
    E("xCmd('di')"); typ('0,0'); typ('300,400')
    ok('500 mm' in pg.inner_text('#pnl'), 'DI: distance 500')
    E("endCmd()"); E("xCmd('area')"); typ('0,0'); typ('1000,0'); typ('1000,1000'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    ok('0.500 m²' in pg.inner_text('#pnl'), 'AA: area 0.5 m²')
    E("endCmd()")

    # layouts
    nmodel = E("ents.length")
    E("newLayout()"); pg.wait_for_timeout(300)
    ok(E("SP") == 1 and E("LOS.length") == 1, 'new layout opened')
    ok(E("modelEnts().length") == nmodel, 'Workspace objects kept while on the layout')
    vp = E("ents.find(e=>e.t==='vp')")
    ok(vp is not None and vp['s'] in [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500], 'viewport with a standard scale 1:' + str(vp and vp['s']))
    ok(E("ents.filter(e=>e.t==='tx'&&e.s==='{SCALE}').length") == 1 and E("tlines(ents.find(e=>e.s==='{SCALE}'))[0]") == '1:' + str(vp['s']), 'title block {SCALE} field')
    ok(pg.inner_text('#spc').startswith('Workspace') and 'Layout1' in pg.inner_text('#spc'), 'space tabs')
    # viewport scale change through Properties
    E("sel=[ents.find(e=>e.t==='vp')];startCmd('props')"); pg.wait_for_timeout(100)
    pg.select_option('#p-vs', '50'); pg.wait_for_timeout(100)
    ok(E("ents.find(e=>e.t==='vp').s") == 50, 'viewport scale 1:50 from Properties')
    ok(E("tlines(ents.find(e=>e.s==='{SCALE}'))[0]") == '1:50', 'field follows the scale')
    E("endCmd()")
    # pixels: model drawn inside the viewport on screen
    pg.screenshot(path='tests/layout-screen.png')
    # plot: true scale A3 at 100 dpi
    r = E("(()=>{const r=plotCanvas(curLayout(),100,true,true,false),x=r.c.getContext('2d').getImageData(0,0,r.c.width,r.c.height).data;let k=0;for(let i=0;i<x.length;i+=4)if(x[i]<128)k++;return{w:r.c.width,h:r.c.height,k}})()")
    ok(abs(r['w'] - 420 / 25.4 * 100) < 2 and abs(r['h'] - 297 / 25.4 * 100) < 2, 'plot canvas = A3 at 100 dpi ' + str(r))
    ok(r['k'] > 2000, 'plot has drawing pixels ' + str(r['k']))
    # Workspace-only DXF while a layout is open
    d = E("dxfOut(true)")
    ok('{SCALE}' not in d.split('ENTITIES')[1] and '"lo":[' in d.replace('MYCAD:', ''), 'DXF: Workspace objects; layouts only in the embedded project')
    # save → reopen keeps layouts
    doc = E("JSON.parse(JSON.stringify(snapDoc()))")
    ok(len(doc['lo']) == 1 and any(x['t'] == 'vp' for x in doc['lo'][0]['pe']) and len(doc['ents']) == nmodel, 'saved drawing holds Workspace + layout')
    E("spSwitch(0)"); ok(E("SP") == 0 and E("ents.length") == nmodel, 'back to the Workspace')
    E("loadDoc({name:'x'})"); ok(E("LOS.length") == 0, 'new drawing: no layouts')
    E(f"loadDoc({json.dumps(doc)})"); ok(E("LOS.length") == 1 and E("LOS[0].pe.length") > 5, 'reopened drawing has its layout')
    # undo stays per space
    E("spSwitch(1)"); E("commit(()=>ents.push({t:'ln',L:0,a:[10,10],b:[50,10]}))"); n1 = E("ents.length"); E("spSwitch(0)"); E("undo()")
    E("spSwitch(1)"); ok(E("ents.length") == n1, 'undo in the Workspace does not touch the layout')
    E("undo()"); ok(E("ents.length") == n1 - 1, 'undo on the layout')
    # scale bar / north arrow
    E("loAct('losb')"); vpt = E("toS([300,40])"); pg.mouse.click(cv['left'] + vpt[0], cv['top'] + vpt[1]); pg.wait_for_timeout(150)
    ok(E("ents.at(-1).t") == 'gr' and E("ents.at(-1).name").startswith('Scale bar 1:'), 'scale bar placed')
    E("endCmd()"); E("spSwitch(0)")
    ok(errs == [], 'no page errors ' + str(errs))
    b.close()
print(('FAILED %d' % f) if f else 'all %d checks passed – MyCAD PC 1.0 features' % n)
