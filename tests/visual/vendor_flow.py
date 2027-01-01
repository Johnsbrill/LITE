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
    pg.on('pageerror', lambda e: errs.append(str(e)) if 'localStorage' not in str(e) else None)
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'localStorage' not in m.text and 'ERR_FAILED' not in m.text else None)
    user = USERS[role] if role else None
    pg.add_init_script(f"localStorage.setItem('lite.theme','light');localStorage.setItem('lite.lang','{lang}');window.__FAKE={json.dumps({'docs': docs_state, 'user': user})};window.__FAKE.callable={{}};")
    return ctx, pg, errs
def go(pg, hsh):
    pg.goto(URL + '#' + hsh) if pg.url == 'about:blank' else pg.evaluate(f"location.hash='{hsh}'")
    pg.wait_for_function("!document.getElementById('preloader') && document.querySelector('#outlet') && !document.querySelector('#outlet .spinner')", timeout=8000); pg.wait_for_timeout(300)
def state(pg): return pg.evaluate("window.__FAKE.docs")


docs['platformSettings/main'] = dict(activationFee=0, bookingHoldMinutes=30, invitationUnitPrice=500, invitationMinCards=20, invitationCurrency='TZS', vendorCommissions=dict(invitation=10, ticket=10), vendorPayoutThreshold=1)
USERS['vendor'] = dict(uid='v1', email='dj@example.com', claims={'role': 'organizer'})
docs['users/v1'] = dict(uid='v1', role='organizer', fullName='Kali Mwamba', email='dj@example.com', phone='255755000111', status='APPROVED', createdAt=ts(-20))
def vend(i, name, cat, city, lat, lng, status, **k):
    return dict(ownerId=i, ownerName=name, name=name, category=cat, city=city, phone='+255755000111', whatsapp='255755000111', bio='Bio ' + name, photoUrl='', coverUrl='', instagram='', tiktok='', website='', rateFrom=300000, currency='TZS', lat=lat, lng=lng, packages=[dict(name='Gold', price=500000, duration='6 hours', system='invitation', description='Full night')], portfolio=[], status=status, createdAt=ts(-5), updatedAt=ts(-5), **k)
docs['vendors/v1'] = vend('v1', 'DJ Kali', 'dj', 'Dar es Salaam', -6.79, 39.21, 'VERIFIED')
docs['vendors/v2'] = vend('v2', 'Arusha Lens', 'photographer', 'Arusha', -3.39, 36.68, 'VERIFIED')
docs['vendors/v3'] = vend('v3', 'Pending Pro', 'mc', 'Mwanza', -2.5, 32.9, 'PENDING')


def seed_sale(pg, booking_id):
    pg.evaluate("""(bid) => { const d = window.__FAKE.docs;
      d['invitations/inv1'] = { ownerId: 'o1', ownerName: 'Neema Mushi', title: 'Harusi', status: 'PENDING_PAYMENT', vendorId: 'v1', vendorBookingId: bid };
      d['invitationPayments/pay1'] = { invId: 'inv1', invTitle: 'Harusi', ownerId: 'o1', ownerName: 'Neema Mushi', amount: 40000, currency: 'TZS', purpose: 'initial', status: 'PENDING_VERIFICATION', reference: 'R1' }; }""", booking_id)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx, pg, e1 = page(b, None, json.loads(json.dumps(docs)))
    ctx.grant_permissions(['geolocation']); ctx.set_geolocation({'latitude': -3.4, 'longitude': 36.7})
    go(pg, '/vendors'); t = pg.inner_text('#outlet')
    check('public directory lists verified only', 'DJ Kali' in t and 'Arusha Lens' in t and 'Pending Pro' not in t)
    pg.click('[data-cat="dj"]'); pg.wait_for_timeout(200)
    check('category filter', len(pg.query_selector_all('.vd-card')) == 1)
    pg.click('[data-cat=""]'); pg.fill('#q', ''); pg.click('#gps'); pg.wait_for_timeout(800)
    names = [x.inner_text() for x in pg.query_selector_all('.vd-card h4')]
    check('GPS sorts nearest first', names and names[0] == 'Arusha Lens', str(names))
    go(pg, '/vendors/v1?pkg=0'); t = pg.inner_text('#outlet')
    check('detail shows split between vendor and LITE', 'Pay the vendor directly' in t and 'Pay LITE online' in t, t[:400])
    check('login link keeps next', 'next=' in (pg.get_attribute('#side a.btn', 'href') or ''))
    go(pg, '/vendors/v3'); check('pending vendor hidden from public', 'not found' in pg.inner_text('#outlet').lower())
    ctx.close()

    ctx, pg, e2 = page(b, 'organizer', json.loads(json.dumps(docs)))
    ctx.grant_permissions(['geolocation']); ctx.set_geolocation({'latitude': -6.79, 'longitude': 39.21})
    go(pg, '/organizer')
    check('dashboard offers become vendor', 'become a lite vendor' in pg.inner_text('#outlet').lower() and 'active events' in pg.inner_text('#outlet').lower())
    go(pg, '/vendor')
    check('vendor area prompts registration', 'not a LITE vendor' in pg.inner_text('#outlet'))
    go(pg, '/vendor/setup')
    pg.fill('#name', 'Neema Decor'); pg.select_option('#category', 'decor'); pg.fill('#city', 'Dodoma'); pg.fill('#phone', '0712345678'); pg.fill('#rateFrom', '200000'); pg.fill('#bio', 'Mapambo ya harusi')
    pg.select_option('#payMode', 'cash')
    pg.click('#gps'); pg.wait_for_timeout(400)
    check('location shows map pin', pg.query_selector('#mapSlot iframe') is not None)
    pg.click('#addPkg'); pg.fill('#pkgs [data-k=name]', 'Basic'); pg.fill('#pkgs [data-k=price]', '250000'); pg.select_option('#pkgs [data-k=system]', 'full')
    pg.click('button[type=submit]'); pg.wait_for_timeout(1000)
    v = state(pg).get('vendors/o1')
    check('vendor registered as PENDING with pay mode', v and v['status'] == 'PENDING' and v['payMode'] == 'cash' and v['packages'][0]['system'] == 'full', str(v))
    check('redirected to vendor dashboard', pg.evaluate('location.hash') == '#/vendor', pg.evaluate('location.hash'))
    check('pending banner', 'verification' in pg.inner_text('#outlet').lower())
    go(pg, '/organizer'); check('dashboard offers enter vendor dashboard', 'enter my lite vendor dashboard' in pg.inner_text('#outlet').lower())
    go(pg, '/vendors/v1?pkg=0'); pg.wait_for_selector('#bk')
    check('wizard preselects package from link', pg.is_checked('input[name=packageIndex][value="0"]'))
    pg.click('#next'); pg.fill('#date', '2027-08-14'); pg.fill('#time', '18:00'); pg.fill('#location', 'Serena Hotel, Dar'); pg.wait_for_timeout(600)
    check('event map shown', pg.query_selector('#evMap iframe') is not None)
    pg.click('#next'); pg.fill('#note', 'Harusi')
    check('review shows both payments', 'Pay LITE online' in pg.inner_text('#review'))
    pg.click('#bk button[type=submit]'); pg.wait_for_timeout(1000)
    bk = {k: x for k, x in state(pg).items() if k.startswith('vendorBookings/')}
    one = list(bk.values())[0] if bk else {}
    check('booking saved in system', len(bk) == 1 and one['status'] == 'REQUESTED' and one['liteProduct'] == 'invitation' and one['price'] == 500000 and 'commissionPct' not in one, str(bk))
    check('next step to set up invitation', pg.query_selector('#side a[href*="invitation/new?vendor=v1&booking="]') is not None)
    bid = list(bk)[0].split('/')[1]
    go(pg, '/organizer/vendor-bookings'); check('my bookings lists it with split', 'DJ Kali' in pg.inner_text('#outlet') and 'Pay the vendor directly' in pg.inner_text('#outlet'))
    seed_sale(pg, bid); s2 = state(pg); ctx.close()

    ctx, pg, e4 = page(b, 'master', s2)
    go(pg, '/master/system'); check('per-system commission fields', pg.query_selector('input[name=commInvitation]') is not None and pg.query_selector('input[name=commTicket]') is not None and pg.query_selector('input[name=vendorPayoutThreshold]') is not None)
    go(pg, '/master/vendors')
    pg.click('[data-id="o1"][data-to="VERIFIED"]'); pg.wait_for_timeout(600)
    check('master verified vendor', state(pg)['vendors/o1']['status'] == 'VERIFIED')
    pg.evaluate("import('./js/services/invitations.js').then(m => m.reviewInvitationPayment({ paymentId: 'pay1', decision: 'APPROVE' })).then(() => window.__done = 1)"); pg.wait_for_function('window.__done === 1'); pg.wait_for_timeout(300)
    cm = state(pg).get('vendorCommissions/pay1')
    check('commission = LITE price x system percent', cm and cm['amount'] == 4000 and cm['pct'] == 10 and cm['vendorId'] == 'v1' and cm['clientUid'] == 'o1' and cm['status'] == 'EARNED', str(cm))
    s3 = state(pg); ctx.close()

    ctx, pg, e3 = page(b, 'vendor', s3)
    go(pg, '/vendor'); t = pg.inner_text('#outlet')
    check('vendor dashboard progress and commission', '1 / 1' in t and '4,000' in t and 'Payout unlocked' in t, t[:500])
    check('vendor nav', pg.query_selector('[data-nav="earnings"]') is not None and pg.query_selector('[data-nav="packages"]') is not None)
    pg.screenshot(path=f'{OUT}/vendor_dashboard.png', full_page=True)
    go(pg, '/vendor/bookings'); t = pg.inner_text('#outlet'); check('vendor sees client booking', 'Neema Mushi' in t and 'Serena' in t)
    pg.click('[data-st="CONFIRMED"]'); pg.wait_for_timeout(600)
    pg.click('[data-pay]'); pg.fill('#pf input[name=amount]', '500000'); pg.click('#pf [type=submit]'); pg.wait_for_timeout(700)
    b0 = state(pg)['vendorBookings/' + bid]
    check('vendor confirmed and recorded payment', b0['status'] == 'CONFIRMED' and b0['paidAmount'] == 500000 and b0['paymentMethod'] == 'cash', str(b0))
    go(pg, '/vendor/earnings'); t = pg.inner_text('#outlet'); check('earnings per customer', 'Neema Mushi' in t and '4,000' in t and 'Invitation' in t)
    go(pg, '/vendor/packages'); t = pg.inner_text('#outlet'); check('package link and split', 'pkg=0' in pg.inner_html('#outlet') and 'Pay LITE online' in t)
    go(pg, '/vendor/settings')
    pg.fill('#payoutNumber', '0755000111'); pg.select_option('#payoutNetwork', 'M-Pesa'); pg.fill('#payoutName', 'Kali Mwamba'); pg.click('#pout [type=submit]'); pg.wait_for_timeout(600)
    check('payout number saved', state(pg).get('vendorPayoutInfo/v1', {}).get('payoutNumber') == '+255755000111' or state(pg).get('vendorPayoutInfo/v1', {}).get('payoutNumber', '').endswith('755000111'), str(state(pg).get('vendorPayoutInfo/v1')))
    s4 = state(pg); ctx.close()

    ctx, pg, e5 = page(b, 'master', s4)
    go(pg, '/master/vendors'); t = pg.inner_text('#outlet'); check('master sees payout number and unpaid', '755000111' in t and '4,000' in t and 'Mark as paid' in t, t[:500])
    pg.click('[data-pay="v1"]'); pg.fill('#pf input[name=reference]', 'MP123'); pg.click('#pf [type=submit]'); pg.wait_for_timeout(800)
    st = state(pg); po = [x for k, x in st.items() if k.startswith('vendorPayouts/')]
    check('payout recorded and commission marked paid', st['vendorCommissions/pay1']['status'] == 'PAID' and len(po) == 1 and po[0]['amount'] == 4000 and po[0]['reference'] == 'MP123', str(po))
    go(pg, '/master/revenue'); t = pg.inner_text('#outlet'); check('revenue shows net profit and per-service', 'Net profit' in t and 'Invitation cards' in t and '36,000' in t, t[:600])
    pg.screenshot(path=f'{OUT}/master_revenue.png', full_page=True)
    s5 = state(pg); ctx.close()

    ctx, pg, e6 = page(b, 'vendor', s5, w=390, h=844)
    go(pg, '/vendor/earnings'); check('vendor sees paid status', 'paid' in pg.inner_text('#outlet').lower())
    pg.screenshot(path=f'{OUT}/vendor_mobile.png', full_page=True); ctx.close()
    ctx, pg, e7 = page(b, None, s5, w=390, h=844)
    go(pg, '/vendors/v1'); pg.screenshot(path=f'{OUT}/detail_mobile.png', full_page=True); ctx.close()
    for n, e in [('public', e1), ('organizer', e2), ('vendor', e3), ('master', e4), ('master2', e5), ('vendor2', e6)]:
        check('no console errors ' + n, not e, str(e[:3]))
    b.close()
print(passed, 'passed,', failed, 'failed')
sys.exit(1 if failed else 0)
