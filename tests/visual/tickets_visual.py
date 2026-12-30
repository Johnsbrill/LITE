import os, re, sys, json, threading, http.server, socketserver, functools
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
from seed import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = int(os.environ.get('VPORT', '5671')); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/tk-shots'; os.makedirs(OUT, exist_ok=True)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
COVER = f'http://127.0.0.1:{PORT}/tests/visual/assets/cover.jpg'
d = json.loads(json.dumps(docs))
for k in list(d):
    if k.startswith('events/') and k.count('/') == 1: d[k]['posterUrl'] = COVER; d[k]['accentColor'] = '#7C3AED'; d[k]['gallery'] = [COVER, COVER]
fails = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    def mk(role, w=1280, h=900):
        ctx = b.new_context(viewport={'width': w, 'height': h})
        ctx.route(re.compile(r'gstatic\.com/firebasejs/'), lambda r: r.fulfill(body=FAKE_SDK, content_type='text/javascript'))
        ctx.route('**/config/firebase-config.js', lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
        ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com|google\.com/maps'), lambda r: r.abort())
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(f"localStorage.setItem('lite.theme','light');localStorage.setItem('lite.lang','en');window.__FAKE={json.dumps({'docs': d, 'user': USERS[role] if role else None})};window.__FAKE.callable={{}};")
        return pg, errs
    def go(pg, h):
        pg.goto(URL + '#' + h) if pg.url == 'about:blank' else pg.evaluate(f"location.hash='{h}'")
        pg.wait_for_function("!document.getElementById('preloader') && document.querySelector('#outlet') && !document.querySelector('#outlet .spinner')", timeout=8000); pg.wait_for_timeout(900)
    slug = [v['slug'] for k, v in d.items() if k.startswith('events/') and k.count('/') == 1 and v['status'] == 'ACTIVE'][0]
    for name, w, h in (('desk', 1280, 900), ('phone', 390, 844)):
        pg, errs = mk(None, w, h); go(pg, f'/e/{slug}')
        if not pg.query_selector('.es'): fails.append('no site')
        if not pg.query_selector('.es-secret'): fails.append('no secret')
        pg.screenshot(path=f'{OUT}/site-{name}.png', full_page=True)
        pg.click('.es-secret'); pg.wait_for_timeout(400)
        if 'event-admin/login' not in pg.url: fails.append('secret url ' + pg.url)
        fails += errs
    pg, errs = mk('organizer'); go(pg, '/e/' + slug + '?preview=1')
    pend = [v['slug'] for k, v in d.items() if k.startswith('events/') and k.count('/') == 1 and v['status'] != 'ACTIVE']
    if pend:
        go(pg, '/e/' + pend[0] + '?preview=1'); pg.screenshot(path=f'{OUT}/preview.png')
        if 'Preview' not in pg.inner_text('.es-banner'): fails.append('no banner')
        pg2, e2 = mk(None); go(pg2, '/e/' + pend[0])
        if pg2.query_selector('.es'): fails.append('public sees non-active')
    pgw, ew = mk('organizer')
    pgw.add_init_script("sessionStorage.setItem('lite.wizard', JSON.stringify({phase:'setup',type:{name:'Send-off'},sub:1,v:{currency:'TZS',name:'Neema Send-off',description:'A lovely evening.',date:'2027-05-01',startTime:'18:00',endTime:'23:00',venueName:'Hall',location:'Dar',accentColor:'#DB2777',posterUrl:'%s'},cats:[{name:'VIP',description:'Front',price:'30000',quantity:'50',maxPerCustomer:'5',qtyAuto:true,salesStart:'',salesEnd:''}],poster:'%s',gallery:[]}))" % (COVER, COVER))
    go(pgw, '/organizer/create'); pgw.screenshot(path=f'{OUT}/wizard.png'); fails += ew
    pg3, e3 = mk(None)
    go(pg3, '/')
    pg3.evaluate("""async()=>{const m=await import('./js/utils/eventTicketImage.js');const q=await import('./js/utils/qr.js');
      const ev={name:'Neema Send-off Party',startAt:new Date(Date.now()+864e5).toISOString(),startTime:'18:00',endTime:'23:00',venueName:'Mlimani City Hall',location:'Dar es Salaam',posterUrl:'%s',accentColor:'#7C3AED',currency:'TZS'};
      const qr=await q.qrDataUrl('T-QX0K9ZAB',420);const c=await m.renderEventTicket(ev,'Fatuma Said',{ticketCode:'T-QX0K9ZAB',categoryName:'VIP',price:30000},qr,{index:1,total:2});
      document.body.innerHTML='<img id=x style="width:960px" src="'+c.toDataURL('image/png')+'">';}""" % COVER)
    pg3.wait_for_timeout(500); pg3.screenshot(path=f'{OUT}/ticket.png')
    fails += e3
print('FAILS:', fails or 'none')
