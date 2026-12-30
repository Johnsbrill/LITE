"""End-to-end check of the invitation module against the in-memory fake SDK (TEST ONLY)."""
import os, re, sys, json, threading, http.server, socketserver, functools
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
from seed import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = int(os.environ.get('VPORT', '5644')); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/inv-shots'; os.makedirs(OUT, exist_ok=True)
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

def page(b, role, docs_state, theme='light', lang='en', w=1280, h=900):
    ctx = b.new_context(viewport={'width': w, 'height': h}, permissions=['camera'])
    ctx.route(re.compile(r'gstatic\.com/firebasejs/'), lambda r: r.fulfill(body=FAKE_SDK, content_type='text/javascript'))
    ctx.route('**/config/firebase-config.js', lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
    ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
    ctx.route(re.compile(r'maps\.google\.com'), lambda r: r.fulfill(body='<html><body>map</body></html>', content_type='text/html'))
    ctx.route(re.compile(r'wa\.me'), lambda r: r.fulfill(body='ok', content_type='text/html'))
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'ERR_FAILED' not in m.text else None)
    user = USERS[role] if role else None
    pg.add_init_script(f"localStorage.setItem('lite.theme','{theme}');localStorage.setItem('lite.lang','{lang}');window.__FAKE={json.dumps({'docs': docs_state, 'user': user})};window.__FAKE.callable={{}};")
    return ctx, pg, errs
def go(pg, hsh):
    pg.goto(URL + '#' + hsh) if pg.url == 'about:blank' else pg.evaluate(f"location.hash='{hsh}'")
    pg.wait_for_function("!document.getElementById('preloader') && document.querySelector('#outlet') && !document.querySelector('#outlet .spinner')", timeout=8000); pg.wait_for_timeout(250)
def state(pg): return pg.evaluate("window.__FAKE.docs")

base = json.loads(json.dumps(docs)); base['platformSettings/main'].update(invitationUnitPrice=1000, invitationCurrency='TZS', invitationMinCards=10, invitationMaxCards=1000)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    ctx, pg, errs = page(b, 'organizer', base)
    go(pg, '/organizer/create')
    pg.click('[data-type], .choice >> nth=0') if pg.query_selector('[data-type]') else None
    go(pg, '/organizer/invitation/new?type=Wedding')
    check('editor renders', pg.query_selector('#f-title') is not None)
    pg.fill('#f-title', 'Asha & John Wedding'); pg.fill('#f-hosts', 'Family of Mushi'); pg.fill('#f-date', '2027-08-14'); pg.fill('#f-time', '16:30')
    pg.fill('#f-venueName', 'Serena Hotel'); pg.fill('#f-location', 'Dar es Salaam'); pg.fill('#f-contactPhone', '0712345678')
    pg.click('[data-tpl=blush]'); pg.fill('#f-cards', '100'); pg.dispatch_event('#f-cards', 'input')
    pg.click('[data-act=lang-dd], [data-dd=lang]') if pg.query_selector('[data-act=lang-dd], [data-dd=lang]') else None
    pg.evaluate("document.querySelector('[data-act=lang-set][data-lang=sw]').click()"); pg.wait_for_timeout(700)
    check('language switch keeps form values', pg.input_value('#f-title') == 'Asha & John Wedding' and pg.input_value('#f-venueName') == 'Serena Hotel' and pg.input_value('#f-cards') == '100')
    check('language switch keeps design', pg.query_selector('#pv .iv.dz-blush') is not None)
    pg.evaluate("document.querySelector('[data-act=lang-set][data-lang=en]').click()"); pg.wait_for_timeout(600)
    check('live preview title', 'asha & john wedding' in pg.inner_text('#pv').lower())
    check('preview uses chosen design', pg.query_selector('#pv .iv.dz-blush') is not None, pg.inner_html('#pv')[:200])
    check('gallery has 8 designs', len(pg.query_selector_all('[data-tpl]')) == 8)
    check('live total', '100,000' in pg.inner_text('.inv-edit'))
    pg.screenshot(path=f'{OUT}/editor.png', full_page=True)
    pg.click('button[type=submit]'); pg.wait_for_url(re.compile(r'/pay$'), timeout=6000); pg.wait_for_timeout(400)
    invs = [k for k in state(pg) if re.fullmatch(r'invitations/[a-z0-9]{8}', k)]
    check('invitation saved as DRAFT', len(invs) == 1 and state(pg)[invs[0]]['status'] == 'DRAFT')
    inv_id = invs[0].split('/')[1]
    check('pay page shows price', '100,000' in pg.inner_text('#outlet'))
    pg.screenshot(path=f'{OUT}/pay.png', full_page=True)
    pg.fill('#smsText', 'short'); pg.click('button[type=submit]'); check('short sms rejected', state(pg)[invs[0]]['status'] == 'DRAFT')
    pg.fill('#smsText', 'MPESA confirmed. TZS 25,000 paid to LIGHTON EVENTS LTD. Ref ABC123'); pg.click('button[type=submit]'); pg.wait_for_timeout(500)
    check('invitation pending verification', state(pg)[invs[0]]['status'] == 'PENDING_VERIFICATION')
    pays = [k for k in state(pg) if k.startswith('invitationPayments/')]
    check('payment created manual', len(pays) == 1 and state(pg)[pays[0]]['provider'] == 'manual' and state(pg)[pays[0]]['amount'] == 100000 and state(pg)[pays[0]]['cards'] == 100)
    check('waiting state shown', 'LITE' in pg.inner_text('#outlet'))
    go(pg, f'/organizer/invitation/{inv_id}'); check('manage locked while pending', pg.query_selector('#add') is None)
    s1 = state(pg); ctx.close()

    ctx, pg, errs2 = page(b, 'master', s1)
    go(pg, '/master/invitations'); check('master sees pending payment', 'Asha & John Wedding' in pg.inner_text('#outlet'))
    pg.screenshot(path=f'{OUT}/master.png', full_page=True)
    pg.click('[data-rev]'); pg.click('.modal #app'); pg.wait_for_timeout(600)
    check('approval activates invitation', state(pg)[invs[0]]['status'] == 'ACTIVE' and state(pg)[pays[0]]['status'] == 'APPROVED')
    go(pg, '/master/invitations'); pg.click('[data-view=pricing]'); pg.fill('[name=unitPrice]', '1500'); pg.click('#pf button'); pg.wait_for_timeout(400)
    check('price saved', state(pg)['platformSettings/main']['invitationUnitPrice'] == 1500)
    go(pg, '/master/revenue'); check('revenue counts invitation', 'Asha & John Wedding' in pg.inner_text('#outlet') or 'TZS 25,000' in pg.inner_text('#outlet'))
    s2 = state(pg); ctx.close()

    ctx, pg, errs3 = page(b, 'organizer', s2)
    go(pg, f'/organizer/invitation/{inv_id}'); check('manage unlocked', pg.query_selector('#add') is not None)
    pg.fill('#gn', 'Fatuma Said'); pg.fill('#gp', '0712 000 111'); pg.click('#sseg [data-s="2"]'); pg.click('#add [data-add=save]'); pg.wait_for_timeout(500)
    gs = [k for k in state(pg) if k.startswith(f'invitations/{inv_id}/guests/')]
    check('guest added with normalised phone', len(gs) == 1 and state(pg)[gs[0]]['phone'] == '+255712000111' and state(pg)[gs[0]]['seats'] == 2)
    pg.fill('#gn', 'Dup'); pg.fill('#gp', '0712000111'); pg.click('#add [data-add=save]'); pg.wait_for_timeout(400)
    check('duplicate phone skipped', len([k for k in state(pg) if k.startswith(f'invitations/{inv_id}/guests/')]) == 1)
    pg.click('summary:has-text("Paste many")'); pg.fill('#bulk', 'Juma Ali, 0755123456, 3\nBad Line\nNeema, +254 700 111 222'); pg.click('#bulkgo'); pg.wait_for_timeout(500)
    gs = [k for k in state(pg) if k.startswith(f'invitations/{inv_id}/guests/')]
    check('bulk add works', len(gs) == 3, str(len(gs)))
    check('guest list rendered', 'Juma Ali' in pg.inner_text('#glist'))
    pg.screenshot(path=f'{OUT}/manage.png', full_page=True)
    with pg.context.expect_page() as np_:
        pg.click('[data-wa]')
    wa = np_.value; check('whatsapp link built', 'wa.me/255712000111' in wa.url, wa.url); wa.close()
    pg.wait_for_timeout(400)
    fat = [k for k in gs if state(pg)[k]['name'] == 'Fatuma Said'][0]; gid = fat.split('/')[-1]
    check('marked as sent', state(pg)[fat].get('sentVia') == 'whatsapp' or any(state(pg)[k].get('sentVia') for k in gs))
    pg.fill('#gn', 'Mama Zawadi'); pg.fill('#gp', '0766 111 222')
    check('preview has name and link', 'Mama Zawadi' in pg.inner_text('#pvmsg') and '/i/' in pg.inner_text('#pvmsg') or '#/i/' in pg.inner_text('#pvmsg'))
    pg.click('#add [data-l=en]'); check('english preview', 'invited to' in pg.inner_text('#pvmsg'))
    pg.click('#add [data-l=sw]'); check('swahili preview', 'Unaalikwa' in pg.inner_text('#pvmsg'))
    with pg.context.expect_page() as np2: pg.click('#add [data-add=whatsapp]')
    w2 = np2.value; check('add and send via whatsapp', 'wa.me/255766111222' in w2.url and 'Mama' in __import__('urllib.parse').parse.unquote(w2.url)); w2.close(); pg.wait_for_timeout(500)
    z = [k for k in state(pg) if k.startswith(f'invitations/{inv_id}/guests/') and state(pg)[k]['name'] == 'Mama Zawadi']
    check('guest saved and marked sent', len(z) == 1 and state(pg)[z[0]].get('sentVia') == 'whatsapp')
    pg.click('[data-ph=venue]'); pg.fill('#msgt', 'Karibu {name} kwenye {event}. {link}'); pg.click('#msgsave'); pg.wait_for_timeout(400)
    check('custom message saved', state(pg)[invs[0]]['msgTemplateSw'].startswith('Karibu {name}'))
    s3 = state(pg); ctx.close()

    ctx, pg, errs4 = page(b, None, s3, w=390, h=844)
    go(pg, f'/i/{inv_id}/{gid}'); check('intro envelope shown', pg.query_selector('.iv-intro') is not None); pg.click('.iv-intro'); pg.wait_for_selector('.iv-intro', state='detached', timeout=5000); t = pg.inner_text('#outlet')
    tl = t.lower(); check('guest card shows personal data', 'fatuma said' in tl and 'serena hotel' in tl and 'asha & john wedding' in tl, tl[:300])
    check('four buttons', all(pg.query_selector(f'[data-a={a}]') for a in ('attend','decline','feedback')) and pg.query_selector('a[href*="#/"]') is not None)
    check('map auto-set from venue', 'Serena' in (pg.get_attribute('iframe', 'src') or ''))
    pg.screenshot(path=f'{OUT}/guest-phone.png', full_page=True)
    check('countdown on card', pg.query_selector('.iv-cd') is not None and pg.query_selector('.iv-map iframe') is not None)
    pg.click('[data-a=attend]'); pg.wait_for_selector('#rf'); pg.click('#party [data-n="2"]'); pg.click('#rf button[type=submit]'); pg.wait_for_selector('#dl', timeout=6000)
    pg.wait_for_function("document.querySelector('.tk-img') && document.querySelector('.tk-img').src.startsWith('data:image/png') && !document.querySelector('#dl').disabled", timeout=8000)
    check('ticket image rendered', pg.query_selector('.tk-img') is not None and pg.query_selector('#dl') is not None)
    with pg.expect_download(timeout=8000) as dl: pg.click('#dl')
    path = dl.value.path(); __import__('shutil').copy(path, OUT + '/ticket-download.png'); check('ticket downloads as png', dl.value.suggested_filename.endswith('.png') and open(path, 'rb').read(4) == b'\x89PNG')
    pg.screenshot(path=f'{OUT}/guest-ticket.png', full_page=True)
    check('rsvp stored', state(pg)[fat]['status'] == 'ATTENDING' and state(pg)[fat]['partySize'] == 2)
    pg.click('.modal [data-close]'); pg.wait_for_timeout(300)
    check('response locked after attending', pg.query_selector('[data-a=attend]') is None and pg.query_selector('[data-a=decline]') is None and pg.query_selector('[data-a=ticket]') is not None)
    s4 = state(pg)
    go(pg, f'/i/{inv_id}'); check('generic link has no personal data', 'fatuma' not in pg.inner_text('#outlet').lower())
    go(pg, f'/i/{inv_id}/zzzzzzzzzzzz'); check('unknown guest handled', 'not found' in pg.inner_text('#outlet').lower())
    ctx.close()

    ctx, pg, errs5 = page(b, 'organizer', s4)
    go(pg, f'/organizer/invitation/{inv_id}/scan')
    pg.fill('#code', f'LITE-INV:{inv_id}:{gid}'); pg.click('#manual button'); pg.wait_for_timeout(400)
    check('first scan valid', 'WELCOME' in pg.inner_text('#res') and state(pg)[fat]['checkedIn'] is True)
    pg.fill('#code', f'LITE-INV:{inv_id}:{gid}'); pg.click('#manual button'); pg.wait_for_timeout(400)
    check('second scan flagged', 'ALREADY' in pg.inner_text('#res'))
    pg.fill('#code', 'garbage'); pg.click('#manual button'); pg.wait_for_timeout(300); check('garbage invalid', 'INVALID' in pg.inner_text('#res'))
    pg.fill('#code', f'LITE-INV:abcdefgh:{gid}'); pg.click('#manual button'); pg.wait_for_timeout(300); check('other event rejected', 'DIFFERENT' in pg.inner_text('#res'))
    pg.screenshot(path=f'{OUT}/scan.png', full_page=True)
    go(pg, '/organizer/invitations'); check('list shows invitation', 'Asha & John Wedding' in pg.inner_text('#outlet'))
    errs_all = errs + errs2 + errs3 + errs4 + errs5
    check('no console errors', not errs_all, str(errs_all[:4]))
    ctx.close()

    for theme, lang in (('dark', 'sw'),):
        ctx, pg, e = page(b, 'organizer', s4, theme=theme, lang=lang, w=390, h=844)
        go(pg, f'/organizer/invitation/{inv_id}'); pg.screenshot(path=f'{OUT}/manage-phone-{theme}.png', full_page=True)
        ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); check('no horizontal scroll (phone manage)', ov <= 1, str(ov))
        go(pg, '/organizer/invitation/new'); ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); check('no horizontal scroll (phone editor)', ov <= 1, str(ov))
        pg.screenshot(path=f'{OUT}/editor-phone-{theme}.png', full_page=True); ctx.close()
    b.close()
print(f'{passed} passed, {failed} failed'); sys.exit(1 if failed else 0)
