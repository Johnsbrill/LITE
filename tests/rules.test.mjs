import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

test('organizer events list query is rule-provable (no same-doc get() for owner read)', () => {
  const eventsBlock = rules.match(/match \/events\/\{eventId\} \{[\s\S]*?match \/ticketCategories/);
  assert.ok(eventsBlock, 'events block exists');
  const block = eventsBlock[0];
  assert.match(block, /resource\.data\.organizerId == uid\(\)/, 'owner read must compare resource.data.organizerId directly');
  assert.doesNotMatch(block.split('allow read:')[1].split(';')[0], /isOwner\(|eventData\(|eventExists\(/, 'event read rule must not use same-doc get() helpers');
});

test('activation payments list remains organizer-scoped', () => {
  assert.match(rules, /match \/activationPayments\/\{paymentId\} \{[\s\S]*?allow read: if isMaster\(\) \|\| \(isOrganizer\(\) && resource\.data\.organizerId == uid\(\)\);/);
});
