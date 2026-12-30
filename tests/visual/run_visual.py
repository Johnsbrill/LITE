"""Real-browser verification of LITE (test harness, not part of the shipped app).
Serves the project, replaces the Firebase SDK + config with a fake, seeds data, then for each role/page/viewport/theme/language:
  - takes a screenshot, records console errors, and checks for horizontal overflow.
Usage:  python3 tests/visual/run_visual.py [outdir]
Needs: python playwright + a Chromium (PLAYWRIGHT_BROWSERS_PATH)."""
import re, os, sys, json, threading, http.server, socketserver, functools, time
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'; os.makedirs(OUT, exist_ok=True)
PORT = int(os.environ.get('VPORT', '5633'))
socketserver.ThreadingTCPServer.allow_reuse_address = True
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
from seed import *
VIEWS = {'desktop': (1440, 900), 'tablet': (820, 1100), 'phone': (390, 844)}
SCEN = [  # (name, role, hash)
 ('landing', None, '/'), ('login', None, '/login'), ('register', None, '/register'), ('ea-login', None, '/event-admin/login'), ('my-tickets', None, '/my-tickets'),
 ('pending', 'organizer', '/pending'),
 ('org-dashboard', 'organizer', '/organizer'), ('org-create-type', 'organizer', '/organizer/create'), ('org-payments', 'organizer', '/organizer/activations'), ('org-activation', 'organizer', '/organizer/activation/e2'), ('org-activation-wait', 'organizer', '/organizer/activation/e3'), ('org-account', 'organizer', '/organizer/account'),
 ('public-event', None, '/e/neema-send-off-2027'), ('public-book', None, '/e/neema-send-off-2027/book'),
 ('master-overview', 'master', '/master'), ('master-organizers', 'master', '/master/organizers'), ('master-events', 'master', '/master/websites'), ('master-payments', 'master', '/master/activations'), ('master-invitations', 'master', '/master/invitations'), ('org-invitations', 'organizer', '/organizer/invitations'), ('org-invitation-new', 'organizer', '/organizer/invitation/new?type=Wedding'), ('master-revenue', 'master', '/master/revenue'), ('master-settings', 'master', '/master/settings'), ('master-logs', 'master', '/master/logs'),
 ('ea-overview', 'eventAdmin', '/event-admin'), ('ea-bookings', 'eventAdmin', '/event-admin/bookings'), ('ea-payments', 'eventAdmin', '/event-admin/payments'), ('ea-tickets', 'eventAdmin', '/event-admin/tickets'), ('ea-scanner', 'eventAdmin', '/event-admin/scanner'), ('ea-attendees', 'eventAdmin', '/event-admin/attendees'), ('ea-reports', 'eventAdmin', '/event-admin/analytics'), ('ea-settings', 'eventAdmin', '/event-admin/settings'),
]
SC = os.environ.get('ONLY_SCEN'); SCEN = [x for x in SCEN if not SC or x[0] in SC.split(',')]
only = [a for a in sys.argv[2:]]  # optional combos to run, e.g. phone-light desktop-dark
report = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    for vname, (w, h) in VIEWS.items():
        for theme, lang in [('light', 'en'), ('dark', 'sw')]:
            if only and f'{vname}-{theme}' not in only: continue
            ctx = b.new_context(viewport={'width': w, 'height': h}, permissions=['camera'], device_scale_factor=1)
            ctx.route(re.compile(r'gstatic\.com/firebasejs/'), lambda r: r.fulfill(body=FAKE_SDK, content_type='text/javascript'))
            ctx.route('**/config/firebase-config.js', lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
            import re; ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
            for name, role, hsh in SCEN:
                pg = ctx.new_page(); errs = []
                pg.on('console', lambda m, errs=errs: errs.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'ERR_FAILED' not in m.text else None)
                pg.on('requestfailed', lambda r: errs.append('REQFAIL ' + r.url[:90]) if 'fonts' not in r.url else None)
                pg.on('pageerror', lambda e, errs=errs: errs.append('PAGEERROR ' + str(e)))
                pg.add_init_script(f"localStorage.setItem('lite.theme','{theme}');localStorage.setItem('lite.lang','{lang}');window.__FAKE={json.dumps({'docs': docs, 'user': USERS[role]})};window.__FAKE.callable={{}};")
                pg.goto(f'http://127.0.0.1:{PORT}/index.html#{hsh}')
                try: pg.wait_for_function("!document.getElementById('preloader') && document.querySelector('#outlet') && !document.querySelector('#outlet .spinner')", timeout=8000)
                except Exception: errs.append('TIMEOUT waiting for page')
                time.sleep(0.25)
                ov = pg.evaluate("""() => { const vw = document.documentElement.clientWidth; const bad = []; document.querySelectorAll('body *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right > vw + 1 && !e.closest('.sidebar, .scanner-box, .stepper, .tabs, .table-wrap, .toast, .dd-menu, .modal-back') && getComputedStyle(e).position !== 'fixed') bad.push(e.tagName + '.' + (e.className||'').toString().slice(0,30) + ' ' + Math.round(r.right)); }); return { sw: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 4) }; }""")
                text = pg.evaluate("document.body.innerText.length")
                shot = f'{OUT}/{vname}-{theme}-{lang}-{name}.png'; pg.screenshot(path=shot, full_page=True)
                problems = []
                if ov['sw'] > ov['vw'] + 1: problems.append(f"HORIZONTAL SCROLL sw={ov['sw']} vw={ov['vw']} {ov['bad']}")
                if errs: problems.append('CONSOLE: ' + ' | '.join(errs[:3]))
                if text < 30: problems.append('EMPTY PAGE')
                report.append((vname, theme, lang, name, problems)); pg.close()
            ctx.close()
    b.close()
bad = [r for r in report if r[4]]
print(f'{len(report)} page renders checked, {len(bad)} with problems')
for v, t, l, n, pr in bad: print(f'  [{v}/{t}/{l}] {n}: ' + '; '.join(pr))
json.dump(report, open(f'{OUT}/report-{"_".join(only) or "all"}.json', 'w'))
sys.exit(1 if bad else 0)
