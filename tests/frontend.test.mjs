// Unit tests for browser-side pure modules (run in Node with minimal browser stubs).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); } };
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const { store, setLang } = await import('../js/store.js');
const fmt = await import('../js/utils/format.js');
const val = await import('../js/utils/validate.js');
const { t } = await import('../js/i18n/i18n.js');
const ui = await import('../js/components/ui.js');
const en = (await import('../js/i18n/en.js')).default, sw = (await import('../js/i18n/sw.js')).default;

test('money formats TZS with thousands separators', () => { assert.equal(fmt.money(30000), 'TZS 30,000'); assert.equal(fmt.money(0), 'TZS 0'); });
test('currency formatting supports multiple event currencies', () => { assert.equal(fmt.money(12500, 'TZS'), 'TZS 12,500'); assert.equal(fmt.money(12500, 'USD'), 'USD 12,500'); assert.equal(fmt.money(12500, 'KES'), 'KES 12,500'); });
test('available never negative and subtracts sold+reserved', () => { assert.equal(fmt.available({ quantity: 100, sold: 40, reserved: 10 }), 50); assert.equal(fmt.available({ quantity: 5, sold: 5, reserved: 2 }), 0); });
test('countdownParts splits time and reports done', () => {
  const now = Date.now(); const p = fmt.countdownParts(new Date(now + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000), now);
  assert.deepEqual([p.days, p.hours, p.mins, p.secs, p.done], [2, 3, 4, 5, false]); assert.ok(fmt.countdownParts(new Date(now - 1000), now).done);
});
test('toDate understands Firestore-like, ISO and callable-serialized values', () => {
  assert.equal(fmt.toDate({ seconds: 1700000000 }).getTime(), 1700000000000); assert.equal(fmt.toDate({ _seconds: 1700000000 }).getTime(), 1700000000000);
  assert.equal(fmt.toDate('2027-01-01T00:00:00.000Z').getUTCFullYear(), 2027); assert.equal(fmt.toDate(null), null);
});
test('toCsv escapes quotes', () => { assert.equal(fmt.toCsv([['a', 'b"c']]), '"a","b""c"'); });
test('validators', () => {
  assert.ok(val.isEmail('a@b.co')); assert.ok(!val.isEmail('a@b')); assert.ok(val.isPhone('0712 345 678')); assert.ok(!val.isPhone('123')); assert.ok(val.isHttps('https://x.com')); assert.ok(!val.isHttps('http://x.com'));
});
test('html templating escapes user input (XSS safe) but keeps nested templates', () => {
  const evil = '<img src=x onerror=alert(1)>"\''; const out = ui.html`<p title="${evil}">${evil}${ui.html`<b>ok</b>`}</p>`.s;
  assert.ok(!out.includes('<img')); assert.ok(out.includes('&lt;img')); assert.ok(out.includes('<b>ok</b>'));
});
test('safeUrl blocks javascript: URLs', () => { assert.equal(ui.safeUrl('javascript:alert(1)'), ''); assert.ok(ui.safeUrl('https://example.com/a').startsWith('https://')); });
test('i18n switches language and falls back to English', () => {
  setLang('en'); assert.equal(t('nav.login'), 'Log in'); setLang('sw'); assert.equal(t('nav.login'), 'Ingia'); assert.equal(t('no.such.key'), 'no.such.key');
  assert.equal(t('wiz.step', { n: 2, total: 5 }), 'Hatua 2 kati ya 5'); setLang('en');
});
test('Kiswahili covers every English key', () => { const missing = Object.keys(en).filter(k => !(k in sw)); assert.deepEqual(missing, []); });
test('brand footer text is present in both languages', () => { assert.equal(en['footer.created'], 'Created & Designed by Johnsbrill'); assert.equal(sw['footer.created'], 'Created & Designed by Johnsbrill'); });
