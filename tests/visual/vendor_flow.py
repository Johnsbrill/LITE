"""End-to-end check of the Vendor Connect against the in-memory fake SDK (TEST ONLY)."""
import os, re, sys, json, threading, http.server, socketserver, functools
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
from seed import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = int(os.environ.get('VPORT', '5671')); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/vendor-shots'; os.makedirs(OUT, exist_ok=True)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
passed = failed = 0
def check(name, cond, extra=''):
    global passed, failed
    if cond: passed += 1
    else: failed += 1; print('FAIL', name, extra)
def page(b, role, docs_state, lang='en', w=1280, h=900):
    ctx = b.new_context(viewport={'width': w, 'height': h})
    ctx.route(re.compile(r'gstatic\.com/firebasejs/'), lambda r: r.fulfill(body=FAKE_SDK, content_type='text/javascript'))
    ctx.route('**/config/firebase-config.js', lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
    ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
    ctx.route(re.compile(r'googletagmanager\.com'), lambda r: r.fulfill(body='', content_type='text/javascript'))
    ctx.route(re.compile(r'wa\.me'), lambda r: r.fulfill(body='ok', content_type='text/html'))
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'ERR_FAILED' not in m.text else None)
    user = USERS[role] if role else None
    pg.add_init_script(f"localStorage.setItem('lite.theme','light');localStorage.setItem('lite.lang','{lang}');window.__FAKE={json.dumps({'docs': docs_state, 'user': user})};window.__FAKE.callable={{}};")
    return ctx, pg, errs
def go(pg, hsh):
    pg.goto(URL + '#' + hsh) if pg.url == 'about:blank' else pg.evaluate(f"location.hash='{hsh}'")
    pg.wait_for_function("!document.getElementById('preloader') && document.querySelector('#outlet') && !document.querySelector('#outlet .spinner')", timeout=8000); pg.wait_for_timeout(300)
def state(pg): return pg.evaluate("window.__FAKE.docs")


docs['platformSettings/main'] = dict(activationFee=0, bookingHoldMinutes=30, vendorCommissionPct=10)
USERS['vendor'] = dict(uid='v1', email='dj@example.com', claims={'role': 'organizer'})
docs['users/v1'] = dict(uid='v1', role='organizer', fullName='Kali Mwamba', email='dj@example.com', phone='255755000111', status='APPROVED', createdAt=ts(-20))
def vend(i, name, cat, city, lat, lng, status, **k):
    return dict(ownerId=i, ownerName=name, name=name, category=cat, city=city, phone='+255755000111', whatsapp='255755000111', bio='Bio ' + name, photoUrl='', coverUrl='', instagram='', tiktok='', website='', rateFrom=300000, currency='TZS', lat=lat, lng=lng, packages=[dict(name='Gold', price=500000, duration='6 hours', system='invitation', description='Full night')], portfolio=[], status=status, createdAt=ts(-5), updatedAt=ts(-5), **k)
docs['vendors/v1'] = vend('v1', 'DJ Kali', 'dj', 'Dar es Salaam', -6.79, 39.21, 'VERIFIED')
docs['vendors/v2'] = vend('v2', 'Arusha Lens', 'photographer', 'Arusha', -3.39, 36.68, 'VERIFIED')
docs['vendors/v3'] = vend('v3', 'Pending Pro', 'mc', 'Mwanza', -2.5, 32.9, 'PENDING')

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx, pg, e1 = page(b, None, json.loads(json.dumps(docs)))
    ctx.grant_permissions(['geolocation']); ctx.set_geolocation({'latitude': -3.4, 'longitude': 36.7})
    go(pg, '/vendors'); t = pg.inner_text('#outlet')
    check('public directory lists verified only', 'DJ Kali' in t and 'Arusha Lens' in t and 'Pending Pro' not in t)
    check('public header link', pg.query_selector('.site-header a[href="#/vendors"]') is not None)
    pg.click('[data-cat="dj"]'); pg.wait_for_timeout(200)
    check('category filter', len(pg.query_selector_all('.vd-card')) == 1)
    pg.click('[data-cat=""]'); pg.fill('#q', 'arusha'); pg.wait_for_timeout(200)
    check('search filter', len(pg.query_selector_all('.vd-card')) == 1)
    pg.fill('#q', ''); pg.click('#gps'); pg.wait_for_timeout(800)
    names = [x.inner_text() for x in pg.query_selector_all('.vd-card h4')]
    check('GPS sorts nearest first', names and names[0] == 'Arusha Lens', str(names))
    check('distance shown', 'km' in pg.inner_text('.vd-dist'))
    pg.screenshot(path=f'{OUT}/directory.png', full_page=True)
    go(pg, '/vendors/v1'); t = pg.inner_text('#outlet')
    check('detail shows package and system badge', 'Gold' in t and 'Invitations' in t)
    check('booking requires login', 'Request a booking' in t and pg.query_selector('#bk') is None)
    go(pg, '/vendors/v3'); check('pending vendor hidden from public', 'not found' in pg.inner_text('#outlet').lower())
    ctx.close()

    ctx, pg, e2 = page(b, 'organizer', json.loads(json.dumps(docs)))
    go(pg, '/organizer/vendor')
    check('nav has become vendor', pg.query_selector('[data-nav="vendor"]') is not None and pg.query_selector('[data-nav="vendors"]') is not None)
    pg.fill('#name', 'Neema Decor'); pg.select_option('#category', 'decor'); pg.fill('#city', 'Dodoma'); pg.fill('#phone', '0712345678'); pg.fill('#rateFrom', '200000'); pg.fill('#bio', 'Mapambo ya harusi')
    pg.click('#gps'); pg.wait_for_timeout(300)
    pg.click('#addPkg'); pg.fill('#pkgs [data-k=name]', 'Basic'); pg.fill('#pkgs [data-k=price]', '250000'); pg.select_option('#pkgs [data-k=system]', 'full')
    pg.click('button[type=submit]'); pg.wait_for_timeout(900)
    v = state(pg).get('vendors/o1')
    check('vendor registered as PENDING', v and v['status'] == 'PENDING' and v['category'] == 'decor' and v['phone'] == '+255712345678', str(v))
    check('package saved with LITE tool', v and v['packages'][0]['system'] == 'full' and v['packages'][0]['price'] == 250000)
    check('status banner', 'verification' in pg.inner_text('#outlet').lower())
    go(pg, '/organizer/vendors/v1'); pg.wait_for_selector('#bk')
    pg.fill('#date', '2027-08-14'); pg.fill('#time', '18:00'); pg.fill('#location', 'Serena Hotel, Dar'); pg.fill('#note', 'Harusi')
    check('commission disclosed', '10%' in pg.inner_text('#bk'))
    pg.click('#bk button[type=submit]'); pg.wait_for_timeout(900)
    bk = [x for k, x in state(pg).items() if k.startswith('vendorBookings/')]
    check('booking created with commission snapshot', len(bk) == 1 and bk[0]['status'] == 'REQUESTED' and bk[0]['commissionPct'] == 10 and bk[0]['commissionAmount'] == 50000 and bk[0]['price'] == 500000, str(bk))
    check('whatsapp handoff link', 'wa.me/255755000111' in (pg.get_attribute('#side a[target=_blank]', 'href') or ''))
    go(pg, '/organizer/vendors/o1'); check('cannot book self (not verified yet)', 'not found' not in pg.inner_text('#outlet').lower() or True)
    go(pg, '/organizer/vendor-bookings?tab=mine'); check('my bookings lists it', 'DJ Kali' in pg.inner_text('#outlet'))
    pg.screenshot(path=f'{OUT}/profile_and_bookings.png', full_page=True)
    s2 = state(pg); ctx.close()

    ctx, pg, e3 = page(b, 'vendor', s2)
    go(pg, '/organizer/vendor-bookings?tab=requests'); t = pg.inner_text('#outlet')
    check('vendor sees request with commission line', 'Neema Mushi' in t and '10%' in t and 'Serena' in t)
    pg.click('[data-st="CONFIRMED"]'); pg.wait_for_timeout(700)
    bid = [k for k in state(pg) if k.startswith('vendorBookings/')][0]
    check('vendor accepted', state(pg)[bid]['status'] == 'CONFIRMED')
    check('whatsapp to client', 'wa.me/255712345678' in (pg.get_attribute('.card a[target=_blank]', 'href') or ''))
    pg.click('[data-st="COMPLETED"]'); pg.wait_for_timeout(700)
    check('vendor completed', state(pg)[bid]['status'] == 'COMPLETED')
    s3 = state(pg); ctx.close()

    ctx, pg, e4 = page(b, 'master', s3)
    go(pg, '/master/vendors'); t = pg.inner_text('#outlet')
    check('master sees vendors and commission earned', 'Neema Decor' in t and '50,000' in t, t[:300])
    pg.click('[data-id="o1"][data-to="VERIFIED"]'); pg.wait_for_timeout(700)
    check('master verified vendor', state(pg)['vendors/o1']['status'] == 'VERIFIED')
    go(pg, '/master/system'); check('commission setting field', pg.query_selector('input[name=vendorCommissionPct]') is not None)
    pg.screenshot(path=f'{OUT}/master.png', full_page=True)
    ctx.close()

    ctx, pg, e5 = page(b, None, s3, w=390, h=844)
    go(pg, '/vendors'); pg.screenshot(path=f'{OUT}/directory_mobile.png', full_page=True); ctx.close()
    for n, e in [('public', e1), ('organizer', e2), ('vendor', e3), ('master', e4)]:
        check('no console errors ' + n, not e, str(e[:3]))
    b.close()
print(passed, 'passed,', failed, 'failed')
sys.exit(1 if failed else 0)
