// Boots the REAL router + pages in a simulated browser (jsdom) with Firebase stubbed out.
// Verifies routing, guards, role redirects, layouts, i18n switching and the create-event wizard UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { JSDOM } from 'jsdom';

register('./helpers/stub-loader.mjs', import.meta.url);
const dom = new JSDOM('<!doctype html><div id="app"></div><div id="toast-root"></div>', { url: 'http://localhost/index.html', pretendToBeVisual: true });
const w = dom.window;
Object.assign(globalThis, { window: w, document: w.document, location: w.location, localStorage: w.localStorage, sessionStorage: w.sessionStorage, Event: w.Event, MutationObserver: w.MutationObserver, requestAnimationFrame: cb => setTimeout(cb, 5), matchMedia: () => ({ matches: false }), HTMLElement: w.HTMLElement });
w.scrollTo = () => {}; w.matchMedia = globalThis.matchMedia;

const { store, setLang, setTheme } = await import('../js/store.js');
const { render, parseHash } = await import('../js/router.js');
const { initLayoutEvents } = await import('../js/components/layouts.js');
initLayoutEvents();
const { initResponsiveTables } = await import('../js/utils/tables.js'); initResponsiveTables();
document.addEventListener('lite:rerender', () => render()); // the real app registers this in startRouter()
const go = async path => { w.location.hash = path; await render(); await new Promise(r => setTimeout(r, 30)); };
const text = () => w.document.getElementById('app').textContent;
const hash = () => parseHash().path;
const as = (role, extra = {}) => { store.user = role ? { uid: 'u1', email: 'x@y.com', role, eventId: 'EV1', profile: { status: 'APPROVED', fullName: 'Ann Lee', phone: '0712345678', ...extra } } : null; };

test('landing is minimal: brand, welcome, create account, sign in, language and theme controls', async () => {
  as(null); await go('/'); const out = w.document.getElementById('outlet');
  assert.match(text(), /Events, tickets & invitations/); assert.match(text(), /Created & Designed by Johnsbrill/);
  assert.ok(out.querySelector('a[href="#/register"]')); assert.ok(out.querySelector('a[href="#/login"]'));
  assert.ok(w.document.querySelector('[data-act="theme"]')); assert.ok(w.document.querySelector('[data-act="lang-set"][data-lang="sw"]'));
  assert.equal(out.querySelectorAll('.card').length, 0, 'no dashboard cards on the first page'); assert.equal(out.querySelectorAll('section.lp-section').length, 2, 'services and how-it-works sections');
});
test('public auth pages render with password visibility control', async () => {
  for (const [p, re] of [['/register', /Create organizer account/], ['/login', /Welcome back/], ['/event-admin/login', /Event admin login/], ['/my-tickets', /Page not found/]]) { await go(p); assert.match(text(), re, p); }
  await go('/login'); assert.ok(w.document.querySelector('[data-toggle-pw="password"]')); assert.equal(w.document.getElementById('password').type, 'password'); assert.match(text(), /Forgot password\?/);
});
test('unknown route shows not-found', async () => { await go('/does/not/exist'); assert.match(text(), /Page not found/); });
test('guards: signed-out users are sent to the right login', async () => {
  as(null); await go('/organizer'); assert.equal(hash(), '/login'); await go('/master/revenue'); assert.equal(hash(), '/login'); await go('/event-admin/scanner'); assert.equal(hash(), '/event-admin/login');
});
test('guards: roles cannot enter each other\'s dashboards', async () => {
  as('organizer'); await go('/master'); assert.equal(hash(), '/organizer'); await go('/event-admin'); assert.equal(hash(), '/organizer');
  as('eventAdmin'); await go('/organizer/create'); assert.equal(hash(), '/event-admin'); await go('/master'); assert.equal(hash(), '/event-admin');
  as('master'); await go('/organizer'); assert.equal(hash(), '/master'); await go('/event-admin'); assert.equal(hash(), '/master');
});
test('guards: pending organizer is held on the status screen', async () => {
  as('organizer', { status: 'PENDING' }); await go('/organizer'); assert.equal(hash(), '/pending'); await go('/pending'); assert.match(text(), /Awaiting approval/); assert.match(text(), /Ann Lee/);
  await go('/organizer/create'); assert.equal(hash(), '/pending');
  as('organizer', { status: 'SUSPENDED' }); await go('/pending'); assert.match(text(), /Account suspended/);
});
test('guards: signed-in users skip login/register; legacy organizer URLs redirect (no dead routes)', async () => {
  as('master'); await go('/login'); assert.equal(hash(), '/master'); await go('/register'); assert.equal(hash(), '/master');
  as('organizer'); for (const p of ['/organizer/events', '/organizer/websites', '/organizer/admins', '/organizer/analytics']) { await go(p); assert.equal(hash(), '/organizer', p); }
  for (const p of ['/organizer/profile', '/organizer/settings']) { await go(p); assert.equal(hash(), '/organizer/account', p); }
});
test('each workspace has only its essential navigation', async () => {
  const nav = () => [...w.document.querySelectorAll('.sidebar a.item')].map(a => a.textContent.trim());
  as('organizer'); await go('/organizer'); assert.deepEqual(nav(), ['Dashboard', 'Create event', 'Invitations', 'Contributions', 'Vendors', 'My vendor bookings', 'LITE vendor', 'Payments', 'Account']);
  as('master'); await go('/master'); assert.deepEqual(nav(), ['Overview', 'Organizers', 'Events', 'Activation payments', 'Invitations', 'Contributions', 'Vendors', 'Revenue', 'Settings', 'Activity logs']);
  as('eventAdmin'); await go('/event-admin'); assert.deepEqual(nav(), ['Overview', 'Bookings', 'Payment verification', 'Ticket management', 'QR scanner', 'Attendees', 'Reports', 'Event settings']);
  for (const p of ['/master/approvals', '/master/active-websites', '/master/suspended-websites', '/master/payment-settings', '/master/system']) { as('master'); await go(p); assert.ok(w.document.querySelector('.sidebar a.item.active'), p); }
});
test('backend-dependent pages fail gracefully when Firebase is not configured', async () => {
  as(null); await go('/e/john-festival-2027'); assert.match(text(), /Firebase is not configured/);
});
test('ticket websites are independent: no platform "my tickets", customer pages need the website', async () => { as(null); await go('/pay/LTE-ABCD2345'); assert.match(text(), /Page not found/); });
test('language: switching to Kiswahili re-renders everything and persists', async () => {
  as(null); await go('/'); w.document.querySelector('[data-act="lang-set"][data-lang="sw"]').click(); await new Promise(r => setTimeout(r, 40));
  assert.match(text(), /Matukio, tiketi na mialiko/); assert.match(text(), /Fungua akaunti/); assert.equal(localStorage.getItem('lite.lang'), 'sw');
  await go('/login'); assert.match(text(), /Umesahau nenosiri\?/); await go('/register'); assert.match(text(), /Fungua akaunti ya mwandaaji/);
  as('master'); await go('/master/organizers'); assert.match(text(), /Waandaaji/); as('eventAdmin'); await go('/event-admin'); assert.match(text(), /Uthibitisho wa malipo/);
  setLang('en'); assert.equal(localStorage.getItem('lite.lang'), 'en');
});
test('theme toggle switches the whole document and persists', async () => {
  as(null); await go('/'); setTheme('light'); w.document.querySelector('[data-act="theme"]').click(); await new Promise(r => setTimeout(r, 30));
  assert.equal(w.document.documentElement.dataset.theme, 'dark'); assert.equal(localStorage.getItem('lite.theme'), 'dark');
  w.document.querySelector('[data-act="theme"]').click(); await new Promise(r => setTimeout(r, 30)); assert.equal(w.document.documentElement.dataset.theme, 'light');
});
test('dropdown menus open, close on outside click and Escape', async () => {
  as('organizer'); await go('/organizer'); const dd = w.document.querySelector('.dd [data-dd]').closest('.dd');
  dd.querySelector('[data-dd]').click(); assert.ok(dd.classList.contains('open')); w.document.body.click(); assert.ok(!dd.classList.contains('open'));
  dd.querySelector('[data-dd]').click(); w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' })); assert.ok(!dd.classList.contains('open'));
});
test('responsive tables get data labels so rows can become cards on phones', async () => {
  as('master'); await go('/master/logs'); w.document.getElementById('outlet').innerHTML = '<div class="table-wrap"><table><thead><tr><th>Name</th><th></th></tr></thead><tbody><tr><td>A</td><td><button>x</button></td></tr></tbody></table></div>';
  await new Promise(r => setTimeout(r, 60)); const tds = w.document.querySelectorAll('td'); assert.equal(tds[0].dataset.label, 'Name'); assert.equal(tds[1].dataset.label, ''); assert.ok(w.document.querySelector('table').classList.contains('responsive'));
});
const fill = (f, vals) => { for (const [k, v] of Object.entries(vals)) f.querySelector(`[name="${k}"]`).value = v; };
test('event creation: type -> system -> Ticket System workspace -> guided setup', async () => {
  sessionStorage.clear(); as('organizer'); await go('/organizer/create'); const out = w.document.getElementById('outlet');
  assert.deepEqual([...out.querySelectorAll('[data-type]')].map(b => b.dataset.type), ['Wedding', 'Send-off', 'Kipaimara', 'Birthday', 'Graduation', 'Conference', 'Festival']);
  assert.ok(out.querySelector('#other')); out.querySelector('[data-type="Send-off"]').click(); assert.match(out.textContent, /Choose a system/);
  assert.equal(out.querySelectorAll('[data-svc]').length, 6); assert.equal(out.querySelectorAll('[data-svc][disabled]').length, 3); assert.equal((out.textContent.match(/COMING SOON/g) || []).length, 3);
  out.querySelector('[data-svc="ticket"]').click(); assert.match(out.textContent, /GENERATE YOUR EVENT TICKET WEBSITE/);
  out.querySelector('#gen').click(); assert.match(out.textContent, /Step 1 of 5/);
  let f = out.querySelector('#f'); f.requestSubmit(); assert.ok(f.querySelectorAll('.field.invalid').length >= 5, 'empty details are rejected');
  fill(f, { name: 'Neema Send-off', description: 'A lovely send-off celebration.', date: '2099-05-01', startTime: '12:00', endTime: '20:00', venueName: 'Hall', location: 'Dar es Salaam' }); f.requestSubmit(); assert.match(out.textContent, /Step 2 of 5/);
  f = out.querySelector('#f'); f.requestSubmit(); assert.match(out.querySelector('#terrs').textContent, /Ticket 1: enter a name/);
  out.querySelector('#addTc').click(); assert.equal(out.querySelectorAll('.tc').length, 2); out.querySelector('[data-rm="1"]').click(); assert.equal(out.querySelectorAll('.tc').length, 1);
  const row = out.querySelector('.tc'); const set = (k, v) => { const el = row.querySelector(`[data-k="${k}"]`); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  set('name', 'VIP'); set('price', '30000'); set('maxPerCustomer', '4'); assert.equal(row.querySelector('[data-k="quantity"]').value, '4', 'quantity follows max automatically');
  await new Promise(r => setTimeout(r, 10)); assert.ok(out.querySelector('#pv .es'), 'live website preview is shown'); assert.match(out.querySelector('#pv').textContent, /VIP/); assert.match(out.querySelector('#pv').textContent, /Neema Send-off/);
  set('maxPerCustomer', '5'); set('quantity', '3'); out.querySelector('#f').requestSubmit(); assert.match(out.querySelector('#terrs').textContent, /max per customer/i);
  set('maxPerCustomer', '2'); assert.equal(row.querySelector('[data-k="quantity"]').value, '3'); out.querySelector('#f').requestSubmit(); assert.match(out.textContent, /Step 3 of 5/);
  f = out.querySelector('#f'); fill(f, { payMethod: 'M-Pesa', payNumber: '0755000000', payHolder: 'Neema' }); f.requestSubmit(); assert.match(out.textContent, /Step 4 of 5/);
  f = out.querySelector('#f'); fill(f, { adminName: 'Ed Admin', adminEmail: 'bad' }); f.requestSubmit(); assert.ok(f.querySelector('[name="adminEmail"]').closest('.field').classList.contains('invalid'));
  fill(f, { adminEmail: 'ed@x.com', adminPassword: 'short' }); f.requestSubmit(); assert.ok(f.querySelector('[name="adminPassword"]').closest('.field').classList.contains('invalid'), 'short admin password rejected');
  fill(f, { adminPassword: 'Str0ng-pass!' }); f.requestSubmit(); assert.match(out.textContent, /Step 5 of 5/); assert.match(out.textContent, /Neema Send-off/); assert.match(out.textContent, /Save and continue to activation/);
  assert.ok(sessionStorage.getItem('lite.wizard'), 'progress is kept if the page is refreshed');
});
test('event creation: progress survives a refresh and "Start over" asks for confirmation', async () => {
  as('organizer'); await go('/organizer/create'); const out = w.document.getElementById('outlet'); assert.match(out.textContent, /Step 5 of 5/);
  out.querySelector('#over').click(); assert.ok(w.document.querySelector('.modal')); w.document.querySelector('.modal [data-yes]').click(); await new Promise(r => setTimeout(r, 30)); assert.match(out.textContent, /What kind of event is it\?/);
});
test('custom event type ("Other events"): validated before saving, duplicates blocked', async () => {
  sessionStorage.clear(); as('organizer'); await go('/organizer/create'); const out = w.document.getElementById('outlet'); out.querySelector('#other').click(); const of = out.querySelector('#of'); assert.ok(of);
  const err = () => of.querySelector('.err')?.textContent || '';
  of.elements.tname.value = 'a'; of.requestSubmit(); assert.match(err(), /at least 2/); of.elements.tname.value = '<script>'; of.requestSubmit(); assert.match(err(), /letters, numbers/); of.elements.tname.value = 'Other'; of.requestSubmit(); assert.match(err(), /specific event type/);
  of.elements.tname.value = 'kipaimara'; of.requestSubmit(); assert.match(err(), /already exists/); of.elements.tname.value = 'Naming ceremony'; of.requestSubmit(); await new Promise(r => setTimeout(r, 40));
  assert.match(w.document.getElementById('outlet').textContent, /Firebase is not configured/, 'a valid name is sent to the backend (stubbed here), never faked locally');
  setLang('sw'); as('organizer'); await go('/organizer/create'); w.document.getElementById('outlet').querySelector('#other').click(); const of2 = w.document.getElementById('outlet').querySelector('#of'); of2.elements.tname.value = 'Harusi'; of2.requestSubmit(); assert.match(of2.querySelector('.err').textContent, /tayari ipo/); setLang('en');
});

test('signed-in account without a portal role does not cause a redirect loop and still sees login/create', async () => {
  as('ghost');
  await go('/');
  assert.match(text(), /Log in|Login/i);
  await go('/login'); assert.match(text(), /Log in|Login/i);
  await go('/organizer'); await go('/master'); assert.ok(true);
});
