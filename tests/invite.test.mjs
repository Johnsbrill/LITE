import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizePhone, parseGuestLines, sanitizeInvitation, parseQrPayload, qrPayload, buildMessage, guestStats, inviteUrl, newInvitationId, newGuestId, fmtPlainDate, fmtTime, ACCENTS } from '../js/utils/invite.js';

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const good = { eventType: 'Wedding', title: 'Asha & John', hosts: '', message: '', date: '2099-01-01', time: '16:30', venueName: 'Serena', location: 'Dar', mapsUrl: '', dressCode: '', contactPhone: '', template: 'royal', cards: 100, accent: ACCENTS[0], coverUrl: '', msgTemplate: '' };

test('phone normalisation', () => {
  assert.equal(normalizePhone('0712 345 678'), '+255712345678');
  assert.equal(normalizePhone('712345678'), '+255712345678');
  assert.equal(normalizePhone('+254 700 111 222'), '+254700111222');
  assert.equal(normalizePhone('00255712345678'), '+255712345678');
  assert.equal(normalizePhone('abc'), '');
  assert.equal(normalizePhone('123'), '');
});
test('guest line parsing', () => {
  const r = parseGuestLines('Asha John, 0712345678, 2\nJuma Ali; 0755123456\nBad Line\nAsha John, 0712345678', '+255');
  assert.equal(r.guests.length, 2);
  assert.equal(r.guests[0].seats, 2);
  assert.equal(r.bad.length, 2);
});
test('invitation validation', () => {
  assert.deepEqual(sanitizeInvitation(good, { creating: true }).errors, {});
  assert.equal(sanitizeInvitation({ ...good, date: '2001-01-01' }, { creating: true }).errors.date, 'past');
  assert.equal(sanitizeInvitation({ ...good, coverUrl: 'http://x.com/a.jpg' }).errors.coverUrl, 'https');
  assert.equal(sanitizeInvitation({ ...good, title: 'ab' }).errors.title, 'short');
  assert.equal(sanitizeInvitation({ ...good, template: 'weird', accent: 'red' }).value.template, 'royal');
});
test('cards are required and bounded', () => {
  assert.equal(sanitizeInvitation({ ...good, cards: 0 }).errors.cards, 'required');
  assert.equal(sanitizeInvitation({ ...good, cards: 20001 }).errors.cards, 'required');
});
test('qr payload round trip and url form', () => {
  const inv = newInvitationId(), g = newGuestId();
  assert.match(inv, /^[a-z0-9]{8}$/); assert.match(g, /^[a-z0-9]{12}$/);
  assert.deepEqual(parseQrPayload(qrPayload(inv, g)), { invId: inv, guestId: g });
  assert.deepEqual(parseQrPayload(`https://x.com/i/${inv}/${g}`), { invId: inv, guestId: g });
  assert.equal(parseQrPayload('nonsense'), null);
});
test('message building always carries the link', () => {
  const m = buildMessage('Hi {name}', { name: 'Asha', link: 'https://l/x' });
  assert.ok(m.includes('Asha') && m.includes('https://l/x'));
});
test('urls', () => {
  assert.equal(inviteUrl('abcd1234', 'g', { origin: 'https://a.co', pathname: '/', hostname: 'a.co', clean: true }), 'https://a.co/i/abcd1234/g');
  assert.equal(inviteUrl('abcd1234', '', { origin: 'https://a.co', pathname: '/', hostname: 'a.co', clean: false }), 'https://a.co/#/i/abcd1234');
});
test('dates have no timezone drift', () => {
  assert.match(fmtPlainDate('2027-08-14', 'en', 'full'), /14/);
  assert.match(fmtTime('16:30', 'en'), /4:30/);
  assert.equal(fmtTime('16:30', 'sw'), '16:30');
});
test('stats', () => {
  const s = guestStats([{ seats: 2, status: 'ATTENDING', partySize: 2, checkedIn: true, checkedInParty: 2 }, { seats: 1, status: 'DECLINED' }, { seats: 3, status: 'INVITED' }]);
  assert.equal(s.total, 3); assert.equal(s.seats, 6); assert.equal(s.attendingSeats, 2); assert.equal(s.declined, 1); assert.equal(s.pending, 1); assert.equal(s.checkedIn, 1);
});

test('rules: invitation payments are scoped and price-checked', () => {
  assert.match(rules, /match \/invitationPayments\/\{paymentId\} \{[\s\S]*?allow read: if isMaster\(\) \|\| \(isOrganizer\(\) && resource\.data\.ownerId == uid\(\)\);/);
  assert.match(rules, /request\.resource\.data\.amount == invUnit\(\) \* request\.resource\.data\.cards/);
});
test('rules: invitations list query is rule-provable without same-doc get()', () => {
  const line = rules.match(/match \/invitations\/\{invId\} \{\s*allow get:.*\n\s*allow list: (.*);/);
  assert.ok(line, 'list rule exists');
  assert.match(line[1], /resource\.data\.ownerId == uid\(\)/);
  assert.doesNotMatch(line[1], /invOwner\(|invData\(/);
});
test('rules: only master can approve, owners cannot self-activate', () => {
  const blk = rules.match(/match \/invitations\/\{invId\} \{[\s\S]*?match \/guests/)[0];
  assert.match(blk, /\(isMaster\(\)\s+&& request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasOnly\(\['status','activatedAt','reviewedBy','rejectNote','cards','updatedAt'\]\)/);
  const ownerPart = blk.split('allow update:')[1].split('allow delete')[0].split('(isMaster()')[0];
  assert.doesNotMatch(ownerPart, /request\.resource\.data\.status == 'ACTIVE'\s*\n\s*&& request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasOnly\(\[[^\]]*'status'/);
  assert.match(ownerPart, /hasOnly\(\['msgTemplateSw','msgTemplateEn','updatedAt'\]\)/);
});
test('rules: guests are not publicly listable and RSVP is field-restricted', () => {
  const g = rules.match(/match \/guests\/\{guestId\} \{[\s\S]*?allow delete/)[0];
  assert.match(g, /allow list: if isMaster\(\) \|\| invOwner\(invId\);/);
  assert.match(g, /hasOnly\(\['status','partySize','respondedAt','attendAs','tableId','tableName','note'\]\)/);
  assert.match(g, /resource\.data\.checkedIn == false/);
});
test('rules: platform settings allow invitation pricing keys', () => {
  assert.match(rules, /'invitationUnitPrice','invitationCurrency','invitationMinCards','invitationMaxCards'/);
});

import { smsParts, mapEmbedUrl, mapsUrlFor, DEFAULT_MESSAGE } from '../js/utils/invite.js';
test('map is derived automatically from venue and area', () => {
  const inv = { venueName: 'Serena Hotel', location: 'Dar es Salaam', mapsUrl: '' };
  assert.match(mapEmbedUrl(inv, 'en'), /^https:\/\/maps\.google\.com\/maps\?q=Serena%20Hotel%2C%20Dar%20es%20Salaam.*output=embed/);
  assert.match(mapsUrlFor(inv), /query=Serena%20Hotel%2C%20Dar%20es%20Salaam/);
});
test('sms parts and default messages', () => {
  assert.equal(smsParts('hello').parts, 1);
  assert.equal(smsParts('x'.repeat(161)).parts, 2);
  assert.equal(smsParts('💛' + 'x'.repeat(70)).parts, 2);
  const m = buildMessage(DEFAULT_MESSAGE.sw, { name: 'Asha', event: 'E', date: 'd', time: 't', venue: 'v', link: 'https://l', contact: '0712', organizer: 'O' }, 'sw');
  assert.ok(m.includes('Mpendwa Asha') && m.includes('https://l') && !m.includes('{'));
});
