import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm, fmtKm, commissionOf, sanitizeVendor, sanitizePackages, VENDOR_CATEGORIES } from '../js/utils/vendors.js';
import { readFileSync } from 'node:fs';

const base = { name: ' DJ  Kali ', category: 'dj', city: 'Dar es Salaam', phone: '0712345678', whatsapp: '255712345678', rateFrom: '300000', lat: -6.79, lng: 39.2, packages: [], portfolio: [] };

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
  assert.match(rules, /commissionPct == settingsData\(\)\.get\('vendorCommissionPct', 0\)/);
  assert.match(rules, /vendorCommissionPct <= 50/);
});
