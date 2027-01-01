import test from 'node:test';
import assert from 'node:assert/strict';
import { vendorStats, presenceOf, priceBreakdown, commissionPctFor, thresholdOf, periodKey, systemsOf, haversineKm, fmtKm, commissionOf, sanitizeVendor, sanitizePackages, VENDOR_CATEGORIES } from '../js/utils/vendors.js';
import { readFileSync } from 'node:fs';

const base = { payMode: 'cash', name: ' DJ  Kali ', category: 'dj', city: 'Dar es Salaam', phone: '0712345678', whatsapp: '255712345678', rateFrom: '300000', lat: -6.79, lng: 39.2, packages: [], portfolio: [] };

test('distance between Dar es Salaam and Arusha is about 470 km', () => {
  const km = haversineKm({ lat: -6.7924, lng: 39.2083 }, { lat: -3.3869, lng: 36.683 });
  assert.ok(km > 450 && km < 490, String(km));
  assert.equal(haversineKm({ lat: 1, lng: 1 }, { lat: null, lng: 2 }), null);
  assert.equal(fmtKm(0.4), '<1 km'); assert.equal(fmtKm(4.26), '4.3 km'); assert.equal(fmtKm(120.4), '120 km'); assert.equal(fmtKm(null), '');
});

test('commission is a percentage of price', () => {
  assert.equal(commissionOf(500000, 10), 50000);
  assert.equal(commissionOf(150000, 7.5), 11250);
  assert.equal(commissionOf(100000, 0), 0);
});

test('vendor input is normalised and validated', () => {
  const v = sanitizeVendor(base);
  assert.equal(v.name, 'DJ Kali'); assert.equal(v.phone, '+255712345678'); assert.equal(v.rateFrom, 300000); assert.equal(v.currency, 'TZS');
  assert.throws(() => sanitizeVendor({ ...base, name: 'x' }), /name/i);
  assert.throws(() => sanitizeVendor({ ...base, category: 'wizard' }), /category/i);
  assert.throws(() => sanitizeVendor({ ...base, phone: '12' }), /phone/i);
  assert.throws(() => sanitizeVendor({ ...base, lat: 5, lng: null }), /location/i);
  assert.throws(() => sanitizeVendor({ ...base, photoUrl: 'http://insecure/x.jpg' }), /https/);
  assert.throws(() => sanitizeVendor({ ...base, portfolio: Array(9).fill('https://x.test/a.jpg') }), /limited/);
  assert.equal(sanitizeVendor({ ...base, lat: '', lng: '' }).lat, null);
});

test('packages are cleaned and capped', () => {
  const p = sanitizePackages([{ name: 'Gold', price: '250000', system: 'invitation', description: 'x' }, { name: '', price: 5 }, { name: 'Odd', price: 100, system: 'hack' }]);
  assert.equal(p.length, 2); assert.equal(p[0].system, 'invitation'); assert.equal(p[1].system, 'none');
  assert.throws(() => sanitizePackages([{ name: 'A', price: -1 }]), /price/);
  assert.throws(() => sanitizePackages(Array.from({ length: 9 }, (_, i) => ({ name: 'P' + i, price: 1 }))), /up to/);
});

test('rules allow every category the client offers and gate bookings by commission', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').replace(/\r/g, '');
  for (const c of VENDOR_CATEGORIES) assert.ok(rules.includes(`'${c}'`), c);
  assert.match(rules, /vendorCommissionPct <= 50/);
  assert.match(rules, /match \/vendorCommissions\/\{cid\}[\s\S]*?allow create, update, delete: if isMaster\(\)/);
  assert.match(rules, /match \/vendorPayouts\/\{pid\}[\s\S]*?allow create, update, delete: if isMaster\(\)/);
  assert.match(rules, /match \/vendorPayoutInfo\/\{vid\}/);
  assert.doesNotMatch(rules, /commissionAmount/);
});

test('commission comes from the LITE price and the per-system percentage', () => {
  const st = { vendorCommissions: { ticket: 10, invitation: 5 }, vendorPayoutThreshold: 3 };
  assert.equal(commissionOf(20000, commissionPctFor(st, 'ticket')), 2000);
  assert.equal(commissionOf(40000, commissionPctFor(st, 'invitation')), 2000);
  assert.equal(commissionPctFor({}, 'ticket'), 0);
  assert.equal(thresholdOf(st), 3); assert.equal(thresholdOf({}), 10);
  assert.deepEqual(systemsOf('full'), ['invitation', 'ticket']); assert.deepEqual(systemsOf('none'), []);
});

test('vendor stats count distinct customers and unlock at the threshold', () => {
  const c = (u, a, s = 'EARNED') => ({ clientUid: u, amount: a, status: s });
  const few = vendorStats([c('a', 1000), c('a', 500), c('b', 2000, 'PAID')], 3);
  assert.equal(few.customers, 2); assert.equal(few.eligible, false); assert.equal(few.remaining, 1);
  assert.equal(few.earned, 3500); assert.equal(few.paid, 2000); assert.equal(few.unpaid, 1500); assert.equal(few.pct, 67);
  assert.equal(vendorStats([c('a', 1), c('b', 1), c('c', 1)], 3).eligible, true);
  assert.equal(vendorStats([], 10).pct, 0);
});

test('presence is online only when available and recently seen', () => {
  const now = Date.now();
  assert.equal(presenceOf({ available: true, lastSeen: { seconds: Math.floor(now / 1000) - 60 } }, now).online, true);
  assert.equal(presenceOf({ available: true, lastSeen: { seconds: Math.floor(now / 1000) - 3600 } }, now).online, false);
  assert.equal(presenceOf({ available: false, lastSeen: { seconds: Math.floor(now / 1000) } }, now).online, false);
  assert.equal(presenceOf({}, now).online, false);
});

test('price breakdown separates the vendor fee from LITE prices', () => {
  const st = { invitationUnitPrice: 500, invitationMinCards: 20, activationFee: 20000 };
  const b = priceBreakdown({ price: 300000, system: 'full' }, st);
  assert.equal(b.vendorFee, 300000); assert.equal(b.liteTotal, 30000); assert.equal(b.total, 330000); assert.equal(b.lite.length, 2);
  assert.equal(priceBreakdown({ price: 100, system: 'none' }, st).liteTotal, 0);
  assert.equal(periodKey(new Date(2027, 0, 5), 'month'), '2027-01'); assert.equal(periodKey(new Date(2027, 0, 5), 'day'), '2027-01-05'); assert.equal(periodKey(new Date(2027, 0, 5), 'year'), '2027');
});
