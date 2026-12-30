"""End-to-end check of the Contribution system against the in-memory fake SDK (TEST ONLY)."""
import os, re, sys, json, threading, http.server, socketserver, functools
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
from seed import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = int(os.environ.get('VPORT', '5662')); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/con-shots'; os.makedirs(OUT, exist_ok=True)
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

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx, pg, e1 = page(b, 'organizer', json.loads(json.dumps(docs)))
    go(pg, '/organizer/contribution/new')
    pg.fill('#c-title', 'Asha & John Wedding Committee'); pg.fill('#c-description', 'Kamati ya harusi'); pg.fill('#c-goal', '5000000'); pg.fill('#c-deadline', '2027-06-01')
    pg.fill('#c-payNumber', '0712345678'); pg.fill('#c-payName', 'Neema Mushi'); pg.check('#c-allowSelfJoin')
    check('live preview', 'asha & john' in pg.inner_text('#pv').lower())
    pg.click('button[type=submit]'); pg.wait_for_url(re.compile(r'/organizer/contribution/[a-z0-9]{8}$'), timeout=6000); pg.wait_for_timeout(500)
    cid = re.search(r'contribution/([a-z0-9]{8})$', pg.url).group(1)
    check('contribution saved', state(pg)[f'contributions/{cid}']['goal'] == 5000000 and state(pg)[f'contributions/{cid}']['status'] == 'ACTIVE')
    pg.fill('#mn', 'Fatuma Said'); pg.fill('#mp', '0712 000 111'); pg.fill('#mg', '100000'); pg.click('#mf button'); pg.wait_for_timeout(600)
    pg.click('summary'); pg.fill('#bulk', 'Juma Ali, 0755123456, 50000\nBad\nNeema, , 20000'); pg.click('#bulkgo'); pg.wait_for_timeout(700)
    ms = [k for k in state(pg) if k.startswith(f'contributions/{cid}/members/')]
    check('members added', len(ms) == 4, str(len(ms)))
    check('phone stored privately', sum(1 for k in state(pg) if k.startswith(f'contributions/{cid}/private/')) == 4)
    fat = [k for k in ms if state(pg)[k]['name'] == 'Fatuma Said'][0]; fid = fat.split('/')[-1]
    pg.click(f'[data-pay="{fid}"]'); pg.wait_for_selector('#rf'); pg.fill('#ra', '60000'); pg.click('#rf button'); pg.wait_for_timeout(700)
    check('payment recorded', state(pg)[fat]['paid'] == 60000 and state(pg)[f'contributions/{cid}']['raised'] == 60000)
    check('reminder link is whatsapp', 'wa.me/255712000111' in (pg.get_attribute(f'[data-rem="{fid}"]', 'href') or ''))
    pg.screenshot(path=f'{OUT}/manage.png', full_page=True)
    s1 = state(pg); ctx.close()

    ctx, pg, e2 = page(b, None, s1, w=390, h=844)
    go(pg, f'/c/{cid}'); t = pg.inner_text('#outlet').lower()
    check('public page shows title and members', 'asha & john' in t and 'fatuma said' in t)
    check('progress ring', pg.query_selector('.ct-ring') is not None)
    pg.screenshot(path=f'{OUT}/public-phone.png', full_page=True)
    pg.click('[data-m]'); pg.wait_for_selector('.ct-dash #cf'); check('name opens member dashboard', pg.query_selector('.ct-dash .ct-pay') is not None); pg.wait_for_timeout(600); pg.screenshot(path=f'{OUT}/member-modal.png'); pg.click('.modal [data-close]') if pg.query_selector('.modal [data-close]') else pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.fill('#jn', 'Mama Zawadi'); pg.fill('#jp', '0766 111 222'); pg.fill('#jg', '30000'); pg.click('#jf button'); pg.wait_for_url(re.compile(r'/c/[a-z0-9]{8}/[a-z0-9]{10}$'), timeout=6000); pg.wait_for_timeout(600)
    check('self join creates member', any(state(pg)[k]['name'] == 'Mama Zawadi' for k in state(pg) if k.startswith(f'contributions/{cid}/members/')))
    check('personal page', 'Mama Zawadi' in pg.inner_text('#outlet') and pg.query_selector('#paid') is not None)
    pg.click('#paid'); pg.wait_for_selector('#cf'); pg.fill('#ca', '30000'); pg.fill('#cr', 'ABC123XYZ'); pg.click('#cf button'); pg.wait_for_timeout(700)
    pays = [k for k in state(pg) if k.startswith(f'contributions/{cid}/payments/') and state(pg)[k]['status'] == 'PENDING']
    check('claim stored as pending', len(pays) == 1 and state(pg)[pays[0]]['source'] == 'claim')
    check('pending notice shown', 'waiting' in pg.inner_text('.ct-mine').lower())
    pg.screenshot(path=f'{OUT}/personal-phone.png', full_page=True)
    s2 = state(pg); ctx.close()

    ctx, pg, e3 = page(b, 'organizer', s2)
    go(pg, f'/organizer/contribution/{cid}'); pg.click('[data-ok]'); pg.wait_for_timeout(800)
    check('claim approved updates totals', state(pg)[f'contributions/{cid}']['raised'] == 90000)
    check('csv/filters work', pg.query_selector('#csv') is not None)
    pg.click('#toggle'); pg.wait_for_timeout(500); check('close contribution', state(pg)[f'contributions/{cid}']['status'] == 'CLOSED')
    s3 = state(pg); ctx.close()

    ctx, pg, e4 = page(b, None, s3, w=390, h=844)
    go(pg, f'/c/{cid}'); check('closed banner', 'closed' in pg.inner_text('#outlet').lower())
    mz = [k for k in state(pg) if k.startswith(f'contributions/{cid}/members/') and state(pg)[k]['name'] == 'Mama Zawadi'][0].split('/')[-1]
    go(pg, f'/c/{cid}/{mz}'); check('congratulations when completed', pg.query_selector('.ct-congrats') is not None); pg.wait_for_timeout(900); pg.screenshot(path=f'{OUT}/congrats.png')
    go(pg, f'/c/{cid}/zzzzzzzzzz'); check('unknown member handled', 'not found' in pg.inner_text('#outlet').lower())
    ctx.close()
    ctx, pg, e5 = page(b, 'master', s3)
    go(pg, '/master/contributions'); check('master sees contribution', 'Asha & John' in pg.inner_text('#outlet'))
    errs = e1 + e2 + e3 + e4 + e5; check('no console errors', not errs, str(errs[:4])); ctx.close()
    b.close()
print(f'{passed} passed, {failed} failed'); sys.exit(1 if failed else 0)
