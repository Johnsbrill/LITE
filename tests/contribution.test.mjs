import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeContribution, memberStatus, balanceOf, groupStats, parseMemberLines, buildReminder, DEFAULT_REMINDER, contributionUrl, daysLeft, percent } from '../js/utils/contrib.js';
import { readableOn, contrast, countdownParts, eventTimestamp, onAccent } from '../js/utils/invite.js';

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const good = { title: 'Harusi', description: '', category: 'wedding', goal: '1,000,000', currency: 'TZS', deadline: '2027-01-01', coverUrl: '', accent: '#2563EB', payProvider: 'M-Pesa', payNumber: '0712345678', payName: 'Neema' };

test('contribution validation', () => {
  const r = sanitizeContribution(good); assert.deepEqual(r.errors, {}); assert.equal(r.value.goal, 1000000);
  assert.equal(sanitizeContribution({ ...good, title: 'ab' }).errors.title, 'short');
  assert.equal(sanitizeContribution({ ...good, payNumber: '' }).errors.payNumber, 'required');
  assert.equal(sanitizeContribution({ ...good, goal: 'abc' }).errors.goal, 'invalid');
  assert.equal(sanitizeContribution({ ...good, coverUrl: 'http://x/y.jpg' }).errors.coverUrl, 'https');
  assert.equal(sanitizeContribution({ ...good, goal: '' }).value.goal, 0);
});
test('member status, balance and group stats', () => {
  assert.equal(memberStatus({ pledge: 100, paid: 0 }), 'UNPAID');
  assert.equal(memberStatus({ pledge: 100, paid: 40 }), 'PARTIAL');
  assert.equal(memberStatus({ pledge: 100, paid: 100 }), 'PAID');
  assert.equal(memberStatus({ pledge: 0, paid: 5 }), 'PAID');
  assert.equal(balanceOf({ pledge: 100, paid: 130 }), 0);
  const s = groupStats({ goal: 500 }, [{ pledge: 100, paid: 100 }, { pledge: 100, paid: 20 }, { pledge: 50, paid: 0 }]);
  assert.deepEqual([s.pledged, s.paid, s.outstanding, s.PAID, s.PARTIAL, s.UNPAID], [250, 120, 130, 1, 1, 1]);
  assert.equal(percent(50, 200), 25); assert.equal(percent(5, 0), 0);
});
test('member lines parsing', () => {
  const r = parseMemberLines('Asha John, 0712345678, 50,000\nJuma Ali; 0755123456\nX\nAsha John, 0712345678');
  assert.equal(r.members.length, 2); assert.equal(r.members[0].phone, '+255712345678'); assert.equal(r.bad.length, 2);
});
test('reminder message and urls', () => {
  const m = buildReminder(DEFAULT_REMINDER.en, { name: 'Asha', title: 'T', pledge: '1', paid: '0', balance: '1', link: 'https://l', pay: 'M-Pesa', organizer: 'O' });
  assert.ok(m.includes('Hello Asha') && m.includes('https://l') && !m.includes('{'));
  assert.equal(contributionUrl('abc12345', 'm1', { origin: 'https://a.co', pathname: '/', hostname: 'a.co', clean: true }), 'https://a.co/c/abc12345/m1');
  assert.equal(contributionUrl('abc12345', '', { origin: 'https://a.co', pathname: '/', hostname: 'a.co', clean: false }), 'https://a.co/#/c/abc12345');
  assert.equal(daysLeft('2027-01-02', new Date(2027, 0, 1, 10).getTime()), 2);
});
test('text colour stays readable on any accent', () => {
  for (const [ac, bg] of [['#0F172A', '#12100c'], ['#FFF200', '#ffffff'], ['#2563EB', '#0b2a1f'], ['#E8C9A0', '#fbf6ea']]) assert.ok(contrast(readableOn(ac, bg), bg) >= 4.4, ac + bg);
  assert.equal(onAccent('#FFF200'), '#111111'); assert.equal(onAccent('#0F172A'), '#ffffff');
});
test('countdown parts', () => {
  const ts = eventTimestamp('2027-03-20', '16:30');
  assert.deepEqual(countdownParts(ts, ts - (2 * 864e5 + 3 * 36e5 + 4 * 6e4 + 5e3)), { days: 2, hours: 3, mins: 4, secs: 5 });
  assert.equal(countdownParts(ts, ts + 1), null);
});
test('rules: contributions are scoped and member phones are private', () => {
  assert.match(rules, /match \/contributions\/\{cid\} \{[\s\S]*?allow list: if isMaster\(\) \|\| \(isOrganizer\(\) && resource\.data\.ownerId == uid\(\)\);/);
  assert.match(rules, /match \/private\/\{mid\} \{\s*allow read: if cOwner\(cid\) \|\| isMaster\(\);/);
  assert.match(rules, /allow list: if isMaster\(\) \|\| cOwner\(cid\) \|\| \(cLive\(cid\) && cData\(cid\)\.showMembers == true\);/);
  assert.match(rules, /match \/payments\/\{pid\} \{\s*allow read: if cOwner\(cid\) \|\| isMaster\(\);/);
  assert.match(rules, /request\.resource\.data\.source == 'claim' && request\.resource\.data\.status == 'PENDING'/);
  assert.match(rules, /request\.resource\.data\.raised == 0 && request\.resource\.data\.membersCount == 0/);
});
test('rules: an attending guest cannot change their response', () => {
  assert.match(rules, /resource\.data\.checkedIn == false && resource\.data\.status != 'ATTENDING'/);
});
