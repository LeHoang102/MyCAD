"""MyCAD 1.0 public release (owner backlog 14 Dec 2026): docked Properties, Space finishes, command settings bar, side bars,
revision cloud by points, associative dimensions, stretch / break / lengthen / divide, quick select, select similar, find and
replace, clipboard with base point, purge, chainage / level / slope / area table, editable shortcuts, my styles and templates,
object snaps and polar tracking, AutoCAD blocks and dimensions through the page.
Serve the app first (python3 tests/serve.py), then run this file"""
from playwright.sync_api import sync_playwright
import json
n = f = 0
def ok(c, m):
    global n, f; n += 1
    if not c: f += 1; print('FAIL', m)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 860})
    ctx.add_init_script("try{localStorage.setItem('mycad-hide-shortcuts','1');localStorage.setItem('mycad-test','1')}catch(_){}")
    pg = ctx.new_page(); pg.set_default_timeout(8000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8890/mycad/'); pg.wait_for_timeout(900)
    [s.evaluate("e=>e.hidden=true") for s in pg.query_selector_all('.sheet')]
    E = lambda c: pg.evaluate("c=>window.__ev(c)", c)
    W = lambda x, y: pg.evaluate(f"(()=>{{const d=__dbg(),s=d.toS([{x},{y}]);return[s[0]+d.cv.left,s[1]+d.cv.top]}})()")
    def typ(s):
        pg.keyboard.type(s); pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    def cmd(c):
        pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); typ(c)
    def reset():
        E("(loadDoc({name:'T'}),V.s=.1,V.ox=300,V.oy=600,UPRO.tss=[],UPRO.dss=[],UPRO.tpl=[],UPRO.dt='',UPRO.ao=false,true)")
    def click(x, y):
        pg.mouse.click(*W(x, y)); pg.wait_for_timeout(120)

    # 1. Properties below the action buttons, folding to one line
    reset(); E("__add({t:'ln',L:0,a:[0,0],b:[1000,0]})"); E("(sel=[ents[0]],selChanged(),true)"); pg.wait_for_timeout(100)
    ok('Properties' not in pg.inner_text('#bar'), 'no Properties button in the action panel')
    ok(not E("$('prp').hidden") and E("$('prp').parentNode.id") == 'rtop' and pg.query_selector('#prp #p-len') is not None, 'Properties table below the actions (PC right bar)')
    pg.fill('#p-len', '2500'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    ok(abs(E("ents[0].b[0]") - 2500) < 1e-6, 'editing in the docked table changes the object')
    pg.click('#prp .prh'); pg.wait_for_timeout(100)
    ok(pg.query_selector('#prp #p-len') is None and 'Properties' in pg.inner_text('#prp'), 'folds to one line')
    E("(PROPS_OPEN=null,PRH='',true)"); pg.wait_for_timeout(50)
    ok(E("localStorage.getItem('mycad-prp-pc')") == '0', 'fold state remembered')
    E("act('props')"); pg.wait_for_timeout(100)
    ok(pg.query_selector('#prp #p-len') is not None, 'PR / Ctrl+1 unfolds it')
    E("(sel=[],selChanged(),true)"); ok(E("$('prp').hidden"), 'hidden without a selection')

    # 4. Space finishes the object but keeps the command
    reset(); cmd('PL'); typ('0,0'); typ('1000,0'); typ('1000,1000'); pg.keyboard.press('Space'); pg.wait_for_timeout(120)
    ok(E("ents.length") == 1 and E("tool") == 'pl', 'Space: polyline finished, Polyline still running')
    typ('2000,0'); typ('3000,0'); pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    ok(E("ents.length") == 2 and E("tool") == 'pl', 'second polyline in the same command')
    pg.keyboard.press('Space'); pg.wait_for_timeout(100); ok(E("tool") == 'sel', 'Space again ends the command')
    cmd('L'); typ('0,5000'); typ('1000,5000'); pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    ok(E("tool") == 'ln' and E("draft") is None, 'Line: Space ends the chain, Line stays')

    # 5. command settings in the top bar
    reset(); cmd('L')
    ok(not E("$('ctxb').hidden") and pg.query_selector('#ctxb [data-cx=lt]') is not None, 'Line shows layer / linetype / lineweight in the top bar')
    pg.select_option('#ctxb [data-cx=lt]', 'DASHED'); pg.select_option('#ctxb [data-cx=lw]', '0.5')
    typ('0,0'); typ('1000,0'); pg.keyboard.press('Escape')
    ok(E("ents[0].lt") == 'DASHED' and E("ents[0].lw") == 0.5, 'new line gets the chosen linetype and lineweight')
    E("(CUR.lt=null,CUR.lw=null,true)")
    cmd('T'); ok(pg.query_selector('#ctxb [data-cx=ts]') is not None and pg.query_selector('#ctxb [data-cx=th]') is not None, 'Text shows text style and height')
    cmd('DLI'); ok(pg.query_selector('#ctxb [data-cx=ds]') is not None, 'Dimension shows the dimension style')
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); ok(E("$('ctxb').hidden"), 'top bar settings hidden without a command')

    # 8. side bars
    E("(BARS.lpos='right',layoutBars(),true)")
    ok(E("getComputedStyle($('lbar')).gridColumnStart") == '3', 'command bar moved to the right')
    E("(BARS.lpos='top',layoutBars(),true)"); ok(E("getComputedStyle($('lbar')).gridRowStart") == '2' and E("document.body.style.gridTemplateRows").startswith('auto auto'), 'command bar on top')
    E("(BARS.lpos='left',BARS.lmini=true,layoutBars(),true)"); ok(E("document.body.style.gridTemplateColumns").startswith('64px'), 'command bar folded to icons')
    E("(BARS.lmini=false,layoutBars(),true)")

    # 9. revision cloud by points, reshaped by its grips
    reset(); cmd('REVCLOUD'); E("(cmd.mode='pts',ROPT.m='pts',panel(),true)")
    for q in ['0,0', '4000,0', '4000,3000', '0,3000']: typ(q)
    typ('C'); pg.wait_for_timeout(100)
    c = E("ents.at(-1)")
    ok(c['t'] == 'pl' and c['cl'] and c['cv']['v'] == [[0, 0], [4000, 0], [4000, 3000], [0, 3000]] and len(c['pts']) > 40, 'cloud from 4 points, closed with C')
    E("(endCmd(),setTool('sel'),sel=[ents.at(-1)],selChanged(),true)")
    ok(len(E("gripsOf(ents.at(-1))")) == 4, 'its grips are the 4 corner points')
    E("(()=>{const e=ents.at(-1),g=gripsOf(e)[2],n=g[1]([6000,5000]);commit(()=>{ents[ents.length-1]=n});return true})()")
    c2 = E("ents.at(-1)"); ok(c2['cv']['v'][2] == [6000, 5000] and max(q[0] for q in c2['pts']) > 5900, 'moving a corner grip reshapes the cloud')
    E("(sel=[ents.at(-1)],selChanged(),true)"); pg.fill('#p-cva', '400'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    ok(abs(E("ents.at(-1).cv.a") - 400) < 1e-9, 'arc length changed in Properties')

    # 10g. associative dimension follows the line
    reset(); E("__add({t:'ln',L:0,a:[0,0],b:[2000,0]})"); E("(V.s=.2,V.ox=200,V.oy=500,true)")
    cmd('DLI'); click(0, 0); click(2000, 0); click(1000, 500)
    d = E("ents.find(e=>e.t==='dm')"); ok(d and d.get('as') and d['as'][0] and d['as'][1], 'dimension linked to the line ends')
    E("(()=>{const l=ents.find(e=>e.t==='ln');commit(()=>{l.b=[3000,0]});return true})()")
    ok(E("ents.find(e=>e.t==='dm').b[0]") == 3000, 'dimension follows when the line changes')
    E("undo()"); ok(E("ents.find(e=>e.t==='dm').b[0]") == 2000, 'undo restores both')
    E("(()=>{const dm=ents.find(e=>e.t==='dm'),c=xf(dm,Mt(0,3000));commit(()=>ents.push(c));const l=ents.find(e=>e.t==='ln');commit(()=>{l.b=[2500,0]});return true})()")
    ok(E("ents.filter(e=>e.t==='dm')[1].b[0]") == 2000, 'a copied dimension is not linked to the original line')
    E("(()=>{const c={t:'ci',L:0,c:[0,0],r:500};commit(()=>ents.push(c));const r=dimAssoc({t:'rd',L:0,c:[0,0],r:500,ang:0});commit(()=>ents.push(r));const ci=ents.find(e=>e.t==='ci');commit(()=>{ci.r=800});return true})()")
    ok(E("ents.find(e=>e.t==='rd').r") == 800, 'radius dimension follows its circle')

    # 10h. stretch, break, lengthen, divide
    reset(); E("__add({t:'ln',L:0,a:[0,0],b:[2000,0]})"); E("__add({t:'pl',L:0,cl:true,pts:[[3000,0],[5000,0],[5000,1000],[3000,1000]]})")
    cmd('S'); typ('4500,-500'); typ('5500,1500'); typ('5000,0'); typ('6000,0')
    q = E("ents[1].pts"); ok(q[1] == [6000, 0] and q[2] == [6000, 1000] and q[0] == [3000, 0], 'stretch moves only the corners in the window')
    cmd('BR'); typ('500,0'); typ('1500,0'); pg.keyboard.press('Escape')
    L = E("ents.filter(e=>e.t==='ln').map(e=>[e.a,e.b]).sort((a,b)=>a[0][0]-b[0][0])")
    ok(len(L) == 2 and abs(L[0][1][0] - 500) < 1 and abs(L[1][0][0] - 1500) < 1, 'break removes the part between the points: ' + json.dumps(L))
    cmd('LEN'); E("(LOPT.mode='to',LOPT.val=1000,panel(),true)"); pg.fill('#x-lv', '1000'); click(1950, 0); pg.keyboard.press('Escape')
    L2 = E("ents.filter(e=>e.t==='ln').map(e=>[e.a,e.b]).sort((a,b)=>a[0][0]-b[0][0])[1]")
    ok(abs(L2[1][0] - 2500) < 1e-6, 'lengthen to a total of 1000 at the tapped end: ' + json.dumps(L2))
    pg.keyboard.press('Escape'); E("(sel=[ents.find(e=>e.t==='pl')],selChanged(),startX('divide'),true)"); pg.fill('#x-dn', '4'); pg.click('#pnl [data-a=xdiv]'); pg.wait_for_timeout(100)
    ok(E("ents.filter(e=>e.t==='po').length") == 4, 'divide a closed polyline into 4: 4 points')
    ok(E("keys(ents.find(e=>e.t==='po'))[0][1]") == 'node', 'points snap as nodes')

    # 10i. quick select, select similar
    reset(); E("for(let i=0;i<5;i++)__add({t:'ln',L:i%2,a:[i*100,0],b:[i*100,1000+i*100]})"); E("__add({t:'tx',L:4,p:[0,0],s:'PILE P1',h:100,r:0})")
    E("(sel=[ents[0]],selChanged(),true)"); E("act('similar')"); ok(E("sel.length") == 3, 'select similar: same type and layer')
    E("openQS()"); pg.select_option('#qs-where', 'all'); pg.select_option('#qs-t', 'ln'); pg.select_option('#qs-p', 'len'); pg.select_option('#qs-op', '>'); pg.fill('#qs-v', '1150'); pg.click('#qs-go'); pg.wait_for_timeout(100)
    ok(E("sel.length") == 3 and E("sel.every(e=>dist(e.a,e.b)>1150)"), 'quick select: lines longer than 1150')
    pg.select_option('#qs-how', 'rem'); pg.select_option('#qs-L', '1'); pg.select_option('#qs-p', ''); pg.click('#qs-go'); pg.wait_for_timeout(100)
    ok(E("sel.length") == 2, 'quick select: remove layer 1 from the selection'); E("$('sh-qs').hidden=true")

    # 11. find and replace (text, attributes, dimension override)
    E("__add({t:'gr',L:0,name:'PILE',blk:{n:'PILE',p:[0,0],s:[1,1],r:0},items:[{t:'tx',L:0,p:[0,0],s:'P1',h:100,r:0,at:'MARK'}]})"); E("__add({t:'dm',L:0,a:[0,0],b:[1000,0],o:300,ov:'P1 = <>'})")
    E("openFind()"); pg.select_option('#fr-w', 'all'); pg.fill('#fr-f', 'P1'); pg.check('#fr-ww'); pg.click('#fr-go'); pg.wait_for_timeout(100)
    ok('3 found' in pg.inner_text('#frmsg'), 'find: text, block attribute and dimension override: ' + pg.inner_text('#frmsg'))
    pg.fill('#fr-r', 'P7'); pg.click('#fr-ra'); pg.wait_for_timeout(100)
    ok(E("ents.find(e=>e.t==='tx').s") == 'PILE P7' and E("ents.find(e=>e.t==='gr').items[0].s") == 'P7' and E("ents.find(e=>e.t==='dm').ov") == 'P7 = <>', 'replace all')
    E("undo()"); ok(E("ents.find(e=>e.t==='tx').s") == 'PILE P1', 'replace all is one undo step'); E("$('sh-find').hidden=true")

    # 10j. copy with base point, paste in another drawing tab
    reset(); E("__add({t:'ci',L:2,c:[1000,1000],r:200})"); E("(sel=[ents[0]],selChanged(),true)")
    cmd('CB'); E("(sel=[ents[0]],selChanged(),startX('copybase'),true)"); typ('1000,1000')
    E("tabNew()"); pg.wait_for_timeout(100); E("(layers=[{n:'0',c:'ink',v:true}],curL=0,true)")
    pg.keyboard.press('Control+v'); pg.wait_for_timeout(100); typ('5000,5000')
    c = E("ents.find(e=>e.t==='ci')"); ok(c and c['c'] == [5000, 5000] and E("layers[ents[0].L].n") == 'Detail', 'pasted by its base point into another drawing, layer brought along')
    E("tabClose(TI)"); pg.wait_for_timeout(200); [s.evaluate("e=>e.hidden=true") for s in pg.query_selector_all('.sheet')]

    # 10k. purge
    reset(); E("__add({t:'ln',L:1,a:[0,0],b:[1,0]})"); E("(ST.tss=[{n:'Unused',h:0,wf:.8,f:'sans',b:false}],true)")
    pg.evaluate("()=>{window.__cb=null}"); E("(purgeRun(),true)"); pg.wait_for_timeout(150); pg.click('#ask-y'); pg.wait_for_timeout(150)
    ok(E("layers.map(l=>l.n).join()") == '0,Outline' and E("ents[0].L") == 1 and E("ST.tss.length") == 0, 'purge removes unused layers and styles, objects keep their layer')

    # 10l, 10m. civil
    reset(); E("__add({t:'pl',L:0,cl:false,pts:[[0,0],[45000,0],[45000,30000]]})")
    E("(sel=[ents[0]],selChanged(),startX('chain'),true)"); pg.fill('#x-ci', '20'); pg.click('#pnl [data-a=xch]'); pg.wait_for_timeout(100)
    g = E("ents.find(e=>e.name==='Chainage')"); tx = [i['s'] for i in g['items'] if i['t'] == 'tx']
    ok(tx[:3] == ['CH 0+000', 'CH 0+020', 'CH 0+040'] and tx[-1] == 'CH 0+075', 'chainage labels every 20 m and at the end: ' + json.dumps(tx))
    cmd('LV'); E("(LVOPT.mode='datum',LVOPT.dL=100,LVOPT.dY=0,panel(),true)"); typ('0,2500')
    ok(any(i['t'] == 'tx' and i['s'] == '+102.500' for i in E("ents.at(-1).items")), 'spot level from a datum')
    cmd('SLP'); typ('0,0'); typ('2000,-1000')
    ok(any(i['t'] == 'tx' and i['s'] == '1:2' for i in E("ents.at(-1).items")), 'slope label 1:2')
    pg.keyboard.press('Escape')
    E("__add({t:'pl',L:0,cl:true,pts:[[0,0],[2000,0],[2000,1000],[0,1000]]})"); E("__add({t:'ci',L:0,c:[5000,0],r:1000})")
    E("(sel=ents.slice(-2),selChanged(),startX('atable'),true)"); typ('10000,10000')
    t = E("ents.find(e=>e.name==='Area table').items.filter(e=>e.t==='tx').map(e=>e.s)")
    ok('2.000' in t and '3.142' in t and '5.142' in t, 'area table with total: ' + json.dumps(t[-4:]))
    ok(E("atCSV(atRows().length?atRows():[])") is not None, 'CSV export available')

    # 6. editable typed commands and keys
    E("(UPRO.al={'!stretch':['STR']},buildCmds(),true)")
    ok(E("CMDS.STR") == '!stretch' and E("CMDS.S") is None, 'own letters for Stretch replace the default S')
    E("(UPRO.al={},UPRO.hk={polar:'F9'},buildCmds(),true)"); pg.keyboard.press('Escape'); pg.keyboard.press('F9'); pg.wait_for_timeout(100)
    ok(E("POL.on") is True, 'own key for polar tracking'); pg.keyboard.press('F9'); E("(UPRO.hk={},buildCmds(),true)")
    E("openHelp()"); ok(len(pg.query_selector_all('#hl-c tr')) > 60 and len(pg.query_selector_all('#hl-k tr')) == 15, 'help lists the commands and key combinations')
    pg.fill('#hl-c input[data-al="!break"]', 'BR, BRK'); pg.click('#hl-ok'); pg.wait_for_timeout(100)
    ok(E("CMDS.BRK") == '!break' and json.loads(E("localStorage.getItem('mycad-profile')"))['al']['!break'] == ['BR', 'BRK'], 'help: letters changed and saved in the profile')
    pg.fill('#hl-c input[data-al="!break"]', 'L'); pg.click('#hl-ok'); pg.wait_for_timeout(100)
    ok('Used twice' in pg.inner_text('#hlmsg'), 'a clash with another command is refused')
    E("(UPRO.al={},buildCmds(),$('sh-help').hidden=true)")

    # 7, 10c. my styles and templates
    reset(); E("(ST.tss=[{n:'Notes',h:250,wf:.8,f:'sans',b:false}],ST.dss=[{n:'Civil',dh:250,dt:150,dx:100,dx:100,de:100,dd:0,lf:1,su:'',ar:'tick',ts:'Standard'}],true)")
    E("openTpl()"); pg.click('[data-tp=msave]'); pg.wait_for_timeout(100)
    ok(E("UPRO.tss.length") == 1 and E("UPRO.dss[0].n") == 'Civil', 'styles saved as my styles')
    E("(layers.push({n:'Piles',c:'#d93a2b',v:true}),true)"); pg.fill('#tp-n', 'Civil A3'); pg.click('[data-tp=save]'); pg.wait_for_timeout(100)
    ok(E("UPRO.tpl[0].n") == 'Civil A3' and E("UPRO.dt") == 'Civil A3', 'template saved and made the default'); E("$('sh-tpl').hidden=true")
    E("(newDoc('N'),true)"); ok(E("layers.some(l=>l.n==='Piles')") and E("ST.dss.some(q=>q.n==='Civil')"), 'new drawing from the default template')
    E("(loadDoc({name:'Other',st:{tss:[{n:'Notes',h:100,wf:.8,f:'sans',b:false}]}}),afterOpen(),true)"); pg.wait_for_timeout(200)
    ok(not E("$('sh-ask').hidden"), 'same style name in an opened drawing: asks keep / use mine'); pg.click('#ask-y'); pg.wait_for_timeout(150)
    ok(E("ST.tss.find(q=>q.n==='Notes').h") == 250 and E("ST.dss.some(q=>q.n==='Civil')"), 'use mine: my definition replaces the drawing one, my other styles added')
    E("(UPRO.tpl=[],UPRO.dt='',UPRO.tss=[],UPRO.dss=[],profSave(),true)")

    # 10f. object snaps: perpendicular, polar tracking
    reset(); E("__add({t:'ln',L:0,a:[0,0],b:[4000,0]})"); E("(V.s=.2,V.ox=200,V.oy=500,opt.grid=false,true)")
    r = E("snap(toS([1500,30]),[1500,2000])"); ok(r['t'] == 'per' and r['p'] == [1500, 0], 'perpendicular snap: ' + json.dumps(r))
    E("(OSN.per=false,true)"); r = E("snap(toS([1500,30]),[1500,2000])"); ok(r['t'] != 'per', 'a snap can be switched off'); E("(OSN.per=true,true)")
    E("(ents=[],POL.on=true,POL.inc=30,true)"); r = E("snap(toS([866+3,500]),[0,0])"); ok(r['t'] == 'polar' and abs(r['ang'] * 180 / 3.141592653589793 - 30) < 1e-9, 'polar tracking holds 30°')
    E("(POL.on=false,opt.grid=true,true)")

    # 2. AutoCAD file through the page: blocks stay blocks, dimensions stay dimensions with their style
    dx = '\n'.join(['0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'DIMSTYLE', '0', 'DIMSTYLE', '2', 'CIVIL', '70', '0', '40', '100', '140', '2.5', '41', '2', '42', '1', '44', '1', '271', '0', '0', 'ENDTAB', '0', 'ENDSEC',
                    '0', 'SECTION', '2', 'BLOCKS', '0', 'BLOCK', '8', '0', '2', 'PILE', '70', '0', '10', '0', '20', '0', '0', 'CIRCLE', '8', '0', '10', '0', '20', '0', '40', '300', '0', 'ENDBLK', '0', 'ENDSEC',
                    '0', 'SECTION', '2', 'ENTITIES', '0', 'INSERT', '8', 'PILES', '2', 'PILE', '10', '1000', '20', '0', '0', 'INSERT', '8', 'PILES', '2', 'PILE', '10', '3000', '20', '0',
                    '0', 'DIMENSION', '8', 'DIM', '2', '*D1', '3', 'CIVIL', '10', '0', '20', '800', '13', '1000', '23', '0', '14', '3000', '24', '0', '70', '32', '50', '0', '0', 'ENDSEC', '0', 'EOF'])
    E("importDXF(" + json.dumps(dx) + ",'piles','DXF')")
    ok(E("ents.filter(e=>e.t==='gr'&&e.blk&&e.blk.n==='PILE').length") == 2, 'blocks imported as 2 PILE blocks')
    dm = E("ents.find(e=>e.t==='dm')"); ok(dm and dm['ds'] == 'CIVIL' and E("dsOf(ents.find(e=>e.t==='dm')).dh") == 250 and E("ST.cds") == 'CIVIL', 'dimension imported as a dimension with the CIVIL style (text 2.5 × 100)')
    E("(sel=[ents.find(e=>e.t==='gr')],selChanged(),true)"); ok('PILE' in pg.inner_text('#prp'), 'block name shown in Properties')

    pg.keyboard.press('Escape')
    ok(not errs, 'no page errors: ' + '; '.join(errs[:3]))
    b.close()
print(f'FAILED {f} of {n}' if f else f'all {n} checks passed – MyCAD 1.0 release features')
if f: raise SystemExit(1)
