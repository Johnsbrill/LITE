import os, re, sys, json, threading, http.server, socketserver, functools
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
from seed import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = int(os.environ.get('VPORT', '5651')); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/dz-shots'; os.makedirs(OUT, exist_ok=True)
only = sys.argv[2].split(',') if len(sys.argv) > 2 else ['royal','emerald','floral','blush','wine','gold','cream','minimal']
socketserver.ThreadingTCPServer.allow_reuse_address = True
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
COVER = f'http://127.0.0.1:{PORT}/tests/visual/assets/cover.jpg'
ACC = {'royal': '#E2BF6B', 'emerald': '#E0BB62', 'floral': '#3B6EA5', 'blush': '#B5307A', 'wine': '#E8C9A0', 'gold': '#E3C277', 'cream': '#B8913F', 'minimal': '#2563EB'}
docs = json.loads(json.dumps(docs))
for k in only:
    docs[f'invitations/dz{k[:6]}00'] = dict(status='ACTIVE', ownerId='o1', ownerName='Neema', eventType='Send-off', title='Your Event Title', hosts='Familia ya Assenga', message='Tunakualika kwa furaha kushiriki nasi siku hii maalum ya Send-off.', date='2027-03-20', time='16:30', venueName='Kuringe Social Hall', location='Moshi, Kilimanjaro', mapsUrl='', dressCode='Blue & Gold', contactPhone='0712345678', cards=100, template=k, accent=ACC[k], coverUrl=COVER, msgTemplateSw='', msgTemplateEn='', currency='TZS', price=100000)
    docs[f'invitations/dz{k[:6]}00/guests/g{k[:6]}000000'] = dict(name='Johnsbrill Mushi', phone='+255712345626', seats=2, status='INVITED', partySize=0, checkedIn=False)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    for k in only:
        for tag, w, h in (('phone', 390, 844), ('desk', 1180, 900)):
            ctx = b.new_context(viewport={'width': w, 'height': h})
            ctx.route(re.compile(r'gstatic\.com/firebasejs/'), lambda r: r.fulfill(body=FAKE_SDK, content_type='text/javascript'))
            ctx.route('**/config/firebase-config.js', lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
            ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
            ctx.route(re.compile(r'maps\.google\.com'), lambda r: r.fulfill(body='<html><body style="margin:0;background:linear-gradient(135deg,#dfe8d5,#c9dcec)">map</body></html>', content_type='text/html'))
            pg = ctx.new_page()
            pg.add_init_script(f"localStorage.setItem('lite.theme','light');localStorage.setItem('lite.lang','en');sessionStorage.setItem('lite.intro.dz{k[:6]}00.g{k[:6]}000000','1');window.__FAKE={json.dumps({'docs': docs, 'user': None})};window.__FAKE.callable={{}};")
            pg.goto(URL + f'#/i/dz{k[:6]}00/g{k[:6]}000000'); pg.wait_for_selector('.iv', timeout=8000); pg.wait_for_timeout(1800)
            pg.screenshot(path=f'{OUT}/{k}-{tag}.png', full_page=True); ctx.close()
    b.close()
print('done')
