import os, re, sys, json, threading, http.server, socketserver, functools, time
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
from seed import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = int(os.environ.get('VPORT', '5681')); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/site-shots'; os.makedirs(OUT, exist_ok=True)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'; COVER = f'http://127.0.0.1:{PORT}/tests/visual/assets/cover.jpg'
d = json.loads(json.dumps(docs)); passed = failed = 0
def check(n, c, x=''):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', n, x)
now = time.time()
for k, v in d.items():
    if k.startswith('events/') and k.count('/') == 1:
        v['posterUrl'] = COVER; v['accentColor'] = '#7C3AED'
        v['startAt'] = {'seconds': now + 86400 * 20}; v['endAt'] = {'seconds': now + 86400 * 20 + 18000}
d['events/e1']['startAt'] = d['events/e1']['endAt'] = None
slug = d['events/e1']['slug']
import datetime
iso = lambda dt: dt.astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
d['events/e1']['startAt'] = iso(datetime.datetime.now() + datetime.timedelta(days=20)); d['events/e1']['endAt'] = iso(datetime.datetime.now() + datetime.timedelta(days=20, hours=5))
d['events/e1']['status'] = 'ACTIVE'
for c in ('vip', 'std'): d[f'events/e1/ticketCategories/{c}'].update(salesEnd=d['events/e1']['endAt'], salesStart=iso(datetime.datetime.now() - datetime.timedelta(days=1)))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1100, 'height': 900})
    ctx.route(re.compile(r'gstatic\.com/firebasejs/'), lambda r: r.fulfill(body=FAKE_SDK, content_type='text/javascript'))
    ctx.route('**/config/firebase-config.js', lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
    ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com|google\.com/maps'), lambda r: r.abort())
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(f"localStorage.setItem('lite.theme','light');localStorage.setItem('lite.lang','en');window.__FAKE={json.dumps({'docs': d, 'user': None})};window.__FAKE.callable={{}};")
    def go(h):
        pg.goto(URL + '#' + h) if pg.url == 'about:blank' else pg.evaluate(f"location.hash='{h}'")
        pg.wait_for_function("!document.getElementById('preloader') && document.querySelector('#outlet') && !document.querySelector('#outlet .spinner')", timeout=8000); pg.wait_for_timeout(500)
    hash_ = lambda: pg.evaluate('location.hash')
    go(f'/e/{slug}')
    check('site has no platform header or my tickets', not pg.query_selector('.site-header') and 'My tickets' not in pg.inner_text('body'))
    check('register/sign in on site', pg.query_selector('a[href$="/register"]') is not None)
    go(f'/e/{slug}/book'); check('booking requires account', '/register' in hash_(), hash_())
    pg.fill('#fullName', 'Asha Juma'); pg.fill('#phone', '0712345678'); pg.fill('#email', 'asha@example.com'); pg.fill('#password', 'Str0ng-pass!')
    pg.click('button[type=submit]'); pg.wait_for_timeout(1200)
    check('after register returns to booking', '/book' in hash_(), hash_())
    pg.screenshot(path=f'{OUT}/book.png')
    users = [k for k, v in pg.evaluate('window.__FAKE.docs').items() if k.startswith('users/c')]
    check('customer profile stored with role customer', len(users) == 1 and pg.evaluate('window.__FAKE.docs')[users[0]]['role'] == 'customer')
    pg.fill('#quantity', '2'); pg.click('button[type=submit]'); pg.wait_for_timeout(1200)
    check('goes to pay page', '/pay/' in hash_(), hash_())
    ref = re.search(r'/pay/([A-Z0-9-]+)', hash_()).group(1)
    bk = pg.evaluate('window.__FAKE.docs')[f'events/e1/bookings/{ref}']
    check('booking owned by customer', bk['customerUid'] == users[0].split('/')[1] and bk['quantity'] == 2)
    pg.screenshot(path=f'{OUT}/pay.png')
    pg.click('#cancelBk'); pg.wait_for_timeout(400); pg.click('[data-yes]'); pg.wait_for_timeout(900)
    check('order can be cancelled', pg.evaluate('window.__FAKE.docs')[f'events/e1/bookings/{ref}']['status'] == 'CANCELLED' and '/account' in hash_(), hash_())
    go(f'/e/{slug}/book'); pg.fill('#quantity', '2'); pg.click('button[type=submit]'); pg.wait_for_timeout(1200)
    ref = re.search(r'/pay/([A-Z0-9-]+)', hash_()).group(1)
    pg.fill('#smsText', 'Confirmed. TZS 60,000.00 sent to NEEMA MUSHI. Ref ABC12345 ok'); pg.click('button[type=submit]'); pg.wait_for_timeout(1000)
    check('waiting verification', 'Waiting' in pg.inner_text('body') or 'verif' in pg.inner_text('body').lower())
    pg.evaluate("""(ref)=>{const d=window.__FAKE.docs;const k='events/e1/bookings/'+ref;d[k].status='APPROVED';d[k].issuedTickets=[1,2].map(i=>({ticketId:'tt'+i,ticketCode:'T-ABCDE0000'+i,qr:'LITE1|e1|tt'+i+'|T-ABCDE0000'+i,categoryName:d[k].categoryName,customerName:d[k].customerName,status:'ISSUED'}));}""", ref)
    go(f'/e/{slug}/account'); check('dashboard shows order', ref in pg.inner_text('body') and 'Hello' in pg.inner_text('body'))
    pg.screenshot(path=f'{OUT}/account.png')
    go(f'/e/{slug}/tickets/{ref}'); pg.wait_for_selector('.tk-img img', timeout=8000); pg.wait_for_timeout(500)
    check('two ticket pictures', len(pg.query_selector_all('.tk-img img')) == 2)
    pg.screenshot(path=f'{OUT}/tickets.png', full_page=True)
    go('/event-admin'); check('customer cannot open event admin', '/event-admin' not in hash_() or 'login' in hash_(), hash_())
    go('/organizer'); check('customer cannot open organizer', hash_() != '/organizer', hash_())
    go('/event-admin/login'); pg.fill('#email', 'asha@example.com'); pg.fill('#password', 'Str0ng-pass!'); pg.click('#loginBtn'); pg.wait_for_timeout(800)
    check('customer rejected on admin login', 'login' in hash_(), hash_())
    go('/login'); pg.fill('#email', 'asha@example.com'); pg.fill('#password', 'Str0ng-pass!'); pg.click('button[type=submit]'); pg.wait_for_timeout(800)
    check('customer rejected on organizer login', 'login' in hash_(), hash_())
    go(f'/e/{slug}/login'); pg.fill('#email', 'asha@example.com'); pg.fill('#password', 'Str0ng-pass!'); pg.click('button[type=submit]'); pg.wait_for_timeout(900)
    check('customer login works', '/account' in hash_(), hash_())
    ctx2 = b.new_context(viewport={'width': 1000, 'height': 700}); 
    # expired site
    pg.evaluate("""()=>{const d=window.__FAKE.docs;const past=new Date(Date.now()-3*864e5).toISOString();d['events/e1'].endAt=past;d['events/e1'].startAt=past;d['events/e1'].expiresAt=new Date(Date.now()-864e5).toISOString();}""")
    go(f'/e/{slug}'); check('expired website is disabled', not pg.query_selector('.es') and ('not available' in pg.inner_text('body').lower() or 'unavailable' in pg.inner_text('body').lower()), pg.inner_text('#outlet')[:100])
print(f'{passed} passed, {failed} failed', errs[:3])
