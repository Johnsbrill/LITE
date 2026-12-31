import test from 'node:test';
import assert from 'node:assert/strict';

process.env.FIREBASE_PROJECT_ID = 'demo-project';
const S = v => ({ stringValue: v });
const docs = {
  'invitations/abcd1234': { status: S('ACTIVE'), title: S('Harusi ya Amina'), date: S('2027-03-06'), time: S('14:00'), venueName: S('Serena'), location: S('Dar es Salaam'), coverUrl: S('https://res.cloudinary.com/demo/image/upload/v1/cover.jpg') },
  'invitations/abcd1234/guests/guest0000001': { name: S('Neema Joseph') },
  'invitations/draft001': { status: S('DRAFT'), title: S('Secret') },
  'contributions/mchango1': { status: S('ACTIVE'), title: S('Ada ya shule'), description: S('Tuchangie'), goal: { integerValue: '500000' }, currency: S('TZS'), coverUrl: S('') },
  'contributions/banned01': { status: S('SUSPENDED'), title: S('Hidden') },
  'eventSlugs/tamasha': { eventId: S('ev1') },
  'events/ev1': { status: S('ACTIVE'), name: S('Tamasha la Muziki'), startAt: S('2027-05-01T16:00:00.000Z'), startTime: S('19:00'), venueName: S('Uwanja'), location: S('Arusha'), posterUrl: S('https://res.cloudinary.com/demo/image/upload/v1/poster.png') },
  'vendors/KaliUid1234': { status: S('VERIFIED'), name: S('DJ Kali'), category: S('dj'), city: S('Dar es Salaam'), bio: S('Wedding and corporate DJ'), rateFrom: { integerValue: '300000' }, currency: S('TZS'), coverUrl: S('https://res.cloudinary.com/demo/image/upload/v1/kali.jpg') },
  'vendors/PendingUid99': { status: S('PENDING'), name: S('Hidden vendor'), category: S('mc'), city: S('Mwanza') },
  'eventSlugs/paused': { eventId: S('ev2') },
  'events/ev2': { status: S('SUSPENDED'), name: S('Hidden event') },
};
const seen = [];
globalThis.fetch = async url => {
  const path = decodeURIComponent(String(url).split('/documents/')[1]);
  seen.push(path);
  return docs[path] ? { ok: true, json: async () => ({ fields: docs[path] }) } : { ok: false, json: async () => ({}) };
};

const { buildOg, langOf, ogImage } = await import('../shared/og.mjs');
const base = { origin: 'https://lightonevents.com', href: 'https://lightonevents.com/x', lang: 'en', projectId: 'demo-project' };

test('invitation preview uses guest name, details and transformed cover', async () => {
  const r = await buildOg({ ...base, kind: 'i', id: 'abcd1234', gid: 'guest0000001', lang: 'sw' });
  assert.match(r.title, /Mwaliko: Harusi ya Amina/);
  assert.match(r.desc, /Neema Joseph, umealikwa/);
  assert.match(r.desc, /6 Machi 2027/);
  assert.match(r.image, /c_fill,g_auto,w_1200,h_630/);
  assert.match(r.html, /og:image/);
  assert.match(r.html, /location\.replace\("https:\/\/lightonevents\.com\/#\/i\/abcd1234\/guest0000001"\)/);
});

test('draft invitation never leaks details', async () => {
  const r = await buildOg({ ...base, kind: 'i', id: 'draft001' });
  assert.doesNotMatch(r.html, /Secret/);
  assert.equal(r.image, '');
});

test('contribution preview shows title and goal; suspended is hidden', async () => {
  const r = await buildOg({ ...base, kind: 'c', id: 'mchango1' });
  assert.match(r.title, /Contribution: Ada ya shule/);
  assert.match(r.desc, /Goal: TZS 500,000/);
  const hidden = await buildOg({ ...base, kind: 'c', id: 'banned01' });
  assert.doesNotMatch(hidden.html, /Hidden/);
});

test('ticket website preview uses poster, date and venue; inactive events are hidden', async () => {
  const r = await buildOg({ ...base, kind: 'e', id: 'tamasha' });
  assert.match(r.title, /Tickets: Tamasha la Muziki/);
  assert.match(r.desc, /1 May 2027/);
  assert.match(r.desc, /Uwanja, Arusha/);
  assert.match(r.image, /w_1200,h_630/);
  assert.match(r.html, /#\/e\/tamasha/);
  const hidden = await buildOg({ ...base, kind: 'e', id: 'paused' });
  assert.doesNotMatch(hidden.html, /Hidden event/);
});

test('missing project or bad id falls back to a generic preview without fetching', async () => {
  seen.length = 0;
  const a = await buildOg({ ...base, kind: 'i', id: 'abcd1234', projectId: '' });
  const b = await buildOg({ ...base, kind: 'i', id: '../../etc' });
  assert.equal(seen.length, 0);
  assert.match(a.title, /LITE/);
  assert.match(b.title, /LITE/);
});

test('html is escaped', async () => {
  docs['invitations/evil0001'] = { status: S('ACTIVE'), title: S('<script>alert(1)</script>'), date: S('2027-01-01'), venueName: S('"x"'), location: S('') };
  const r = await buildOg({ ...base, kind: 'i', id: 'evil0001' });
  assert.doesNotMatch(r.html, /<script>alert/);
});

test('helpers', () => {
  assert.equal(langOf('sw-TZ,sw;q=0.9'), 'sw');
  assert.equal(langOf('en-US'), 'en');
  assert.equal(ogImage('http://insecure/x.jpg'), '');
});

test('Vercel handler returns html with cache headers', async () => {
  const { default: handler } = await import('../api/og.js');
  const headers = {}; let status, body;
  const res = { setHeader: (k, v) => { headers[k] = v; }, status(c) { status = c; return this; }, send(b) { body = b; } };
  await handler({ url: '/api/og?kind=e&id=tamasha', headers: { host: 'lightonevents.com', 'x-forwarded-proto': 'https', 'accept-language': 'en' } }, res);
  assert.equal(status, 200);
  assert.match(headers['content-type'], /text\/html/);
  assert.match(headers['cache-control'], /s-maxage/);
  assert.match(body, /Tickets: Tamasha la Muziki/);
});

test('Netlify handler builds a Response for each path kind', async () => {
  const mod = await import('../netlify/functions/invite.mjs');
  assert.deepEqual(mod.config.path, ['/i/*', '/c/*', '/e/*', '/vendors/*']);
  const r = await mod.default(new Request('https://lightonevents.com/c/mchango1', { headers: { 'accept-language': 'sw' } }));
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Mchango: Ada ya shule/);
});

test('vendor preview shows name, category, city and price; unverified is hidden', async () => {
  const r = await buildOg({ ...base, kind: 'v', id: 'KaliUid1234' });
  assert.match(r.title, /DJ Kali — DJ · Dar es Salaam/);
  assert.match(r.desc, /From TZS 300,000/);
  assert.match(r.image, /w_1200,h_630/);
  assert.match(r.html, /#\/vendors\/KaliUid1234/);
  const sw = await buildOg({ ...base, kind: 'v', id: 'KaliUid1234', lang: 'sw' });
  assert.match(sw.desc, /Kuanzia TZS 300,000/);
  const hidden = await buildOg({ ...base, kind: 'v', id: 'PendingUid99' });
  assert.doesNotMatch(hidden.html, /Hidden vendor/);
});

test('contribution member link keeps the member id in the redirect', async () => {
  const r = await buildOg({ ...base, kind: 'c', id: 'mchango1', gid: 'member123' });
  assert.match(r.html, /#\/c\/mchango1\/member123/);
  const bad = await buildOg({ ...base, kind: 'c', id: 'mchango1', gid: '"><script>' });
  assert.doesNotMatch(bad.html, /<script>alert|"><script>/);
});

test('vercel and netlify route vendor links to the preview function', async () => {
  const { readFileSync } = await import('node:fs');
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(v.rewrites.some(r => r.source === '/vendors/:id' && r.destination.includes('kind=v')));
  assert.ok(v.rewrites.some(r => r.source === '/c/:id/:mid' && r.destination.includes('gid=:mid')));
  const mod = await import('../netlify/functions/invite.mjs');
  assert.ok(mod.config.path.includes('/vendors/*'));
  const r = await mod.default(new Request('https://lightonevents.com/vendors/KaliUid1234'));
  assert.match(await r.text(), /DJ Kali/);
});
