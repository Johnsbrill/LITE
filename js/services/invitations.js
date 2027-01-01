import { db, requireBackend } from '../firebase/init.js';
import { store } from '../store.js';
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, limit,
  runTransaction, writeBatch, serverTimestamp,
} from '../firebase/sdk.js';
import { readCommission } from './commissions.js';
import { assertInvitation, newInvitationId, newGuestId, GUEST_MAX_SEATS } from '../utils/invite.js';

const err = msg => Object.assign(new Error(msg), { code: 'app/error' });
const need = (cond, msg) => { if (!cond) throw err(msg); };
const uid = () => { const id = store.user?.uid; need(id, 'You must be signed in.'); return id; };
const role = () => store.user?.role || null;
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
const one = s => (s.exists() ? { id: s.id, ...s.data() } : null);
const d = (...p) => { requireBackend(); return doc(db, ...p); };
const col = (...p) => { requireBackend(); return collection(db, ...p); };
const byNewest = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join('').toUpperCase();

async function log(action, summary, meta = {}) {
  try { await addDoc(col('activityLogs'), { action, summary: String(summary).slice(0, 500), meta, actorUid: store.user?.uid || null, actorRole: role(), createdAt: serverTimestamp() }); } catch (e) { console.warn('log failed', e); }
}

export async function getInvitation(id) { return one(await getDoc(d('invitations', id))); }
export async function getInvitationSettings() {
  const s = one(await getDoc(d('platformSettings', 'main'))) || {};
  return { unitPrice: Number(s.invitationUnitPrice || 0), currency: s.invitationCurrency || 'TZS', minCards: Number(s.invitationMinCards || 10), maxCards: Number(s.invitationMaxCards || 1000), paymentMethod: s.paymentMethod || '', paymentNumber: s.paymentNumber || '', accountHolder: s.accountHolder || '', paymentInstructions: s.paymentInstructions || '', whatsappNumber: s.whatsappNumber || '' };
}
export const totalPrice = (unit, cards) => Math.round(Number(unit) * Number(cards) * 100) / 100;
export async function listMyInvitations(ownerId) { return rows(await getDocs(query(col('invitations'), where('ownerId', '==', ownerId)))).sort(byNewest); }
export async function listAllInvitations() { return rows(await getDocs(query(col('invitations'), orderBy('createdAt', 'desc'), limit(500)))); }
export async function listMyInvitationPayments(ownerId) { return rows(await getDocs(query(col('invitationPayments'), where('ownerId', '==', ownerId)))).sort(byNewest); }
export async function listInvitationPayments() { return rows(await getDocs(query(col('invitationPayments'), orderBy('createdAt', 'desc'), limit(500)))); }

export async function createInvitation(input) {
  need(role() === 'organizer', 'Organizer access required.');
  const clean = assertInvitation(input, { creating: true });
  const id = newInvitationId();
  const vendorRef = input?.vendorId && input?.vendorBookingId ? { vendorId: String(input.vendorId).slice(0, 40), vendorBookingId: String(input.vendorBookingId).slice(0, 40) } : {};
  await setDoc(d('invitations', id), {
    ...clean, ...vendorRef, ownerId: uid(), ownerName: String(store.user?.profile?.fullName || '').slice(0, 80), status: 'DRAFT', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return id;
}

export async function updateInvitation(id, input) {
  const clean = assertInvitation(input);
  await updateDoc(d('invitations', id), { ...clean, updatedAt: serverTimestamp() });
}

export async function saveMessages(id, { sw, en }) {
  await updateDoc(d('invitations', id), { msgTemplateSw: String(sw || '').slice(0, 700), msgTemplateEn: String(en || '').slice(0, 700), updatedAt: serverTimestamp() });
}

export async function deleteInvitation(id) { await deleteDoc(d('invitations', id)); }

export async function listGuests(invId) { return rows(await getDocs(query(col('invitations', invId, 'guests'), limit(5000)))).sort((a, b) => (a.name || '').localeCompare(b.name || '')); }
export async function getGuest(invId, guestId) { return one(await getDoc(d('invitations', invId, 'guests', guestId))); }

export async function addGuests(invId, list, { maxGuests = 300, existing = [] } = {}) {
  need(list.length > 0, 'No guests to add.');
  need(existing.length + list.length <= maxGuests, `Your invitation has ${maxGuests} cards. Buy more cards to add more guests.`);
  const known = new Set(existing.map(g => g.phone));
  const fresh = list.filter(g => !known.has(g.phone));
  const created = [];
  for (let i = 0; i < fresh.length; i += 400) {
    const batch = writeBatch(db);
    fresh.slice(i, i + 400).forEach(g => {
      const id = newGuestId();
      const seats = Math.min(GUEST_MAX_SEATS, Math.max(1, Number(g.seats) || 1));
      batch.set(d('invitations', invId, 'guests', id), { name: String(g.name).trim().slice(0, 60), phone: g.phone, seats, status: 'INVITED', partySize: 0, checkedIn: false, createdAt: serverTimestamp() });
      created.push(id);
    });
    await batch.commit();
  }
  return { added: created.length, skipped: list.length - created.length, ids: created, guests: fresh.map((g, i) => ({ ...g, id: created[i] })) };
}

export async function updateGuest(invId, guestId, patch) {
  const allowed = {};
  if (patch.name != null) allowed.name = String(patch.name).trim().slice(0, 60);
  if (patch.phone != null) allowed.phone = patch.phone;
  if (patch.seats != null) allowed.seats = Math.min(GUEST_MAX_SEATS, Math.max(1, Number(patch.seats) || 1));
  await updateDoc(d('invitations', invId, 'guests', guestId), allowed);
}
export async function markSent(invId, guestId, channel) { await updateDoc(d('invitations', invId, 'guests', guestId), { sentVia: channel, sentAt: serverTimestamp() }); }
export async function deleteGuest(invId, guestId) { await deleteDoc(d('invitations', invId, 'guests', guestId)); }

export async function submitRsvp(invId, guestId, { attending, partySize, attendAs = '', tableId = '', note = '', tables = [] }) {
  const gRef = d('invitations', invId, 'guests', guestId);
  return runTransaction(db, async tx => {
    const gs = await tx.get(gRef); need(gs.exists(), 'Invitation not found.');
    const g = gs.data(); need(!g.checkedIn, 'You have already checked in.'); need(g.status !== 'ATTENDING', 'Your attendance is confirmed and cannot be changed.');
    const prevId = g.tableId || '', prevParty = g.status === 'ATTENDING' ? (g.partySize || 1) : 0;
    const size = attending ? Math.min(g.seats || 1, Math.max(1, Number(partySize) || 1)) : 0;
    const wanted = attending ? tables.filter(x => (x.group || '') === attendAs) : [];
    if (attending && tables.length) need(attendAs && wanted.length, 'Please choose how you are attending.');
    const ids = new Set([...(prevId ? [prevId] : []), ...wanted.map(x => x.id)]);
    const fresh = {};
    for (const id of ids) { const ts = await tx.get(d('invitations', invId, 'tables', id)); if (ts.exists()) fresh[id] = { id, ...ts.data() }; }
    const room = x => x.capacity - (x.taken || 0) + (x.id === prevId ? prevParty : 0);
    let pick = null;
    if (attending && wanted.length) {
      const order = tableId ? wanted.filter(x => x.id === tableId) : wanted;
      pick = order.map(x => fresh[x.id]).filter(Boolean).find(x => room(x) >= size) || null;
      need(pick, tableId ? 'That table is full. Please choose another one.' : 'All tables in this group are full.');
    }
    if (prevId && fresh[prevId] && (!pick || pick.id !== prevId)) tx.update(d('invitations', invId, 'tables', prevId), { taken: Math.max(0, (fresh[prevId].taken || 0) - prevParty) });
    if (pick) tx.update(d('invitations', invId, 'tables', pick.id), { taken: Math.min(pick.capacity, (pick.id === prevId ? (pick.taken || 0) - prevParty : (pick.taken || 0)) + size) });
    const patch = { status: attending ? 'ATTENDING' : 'DECLINED', partySize: size, respondedAt: serverTimestamp(), attendAs: attending ? String(attendAs).slice(0, 40) : '', tableId: pick ? pick.id : '', tableName: pick ? pick.name : '', note: String(note || '').trim().slice(0, 300) };
    tx.update(gRef, patch);
    return { ...patch, respondedAt: new Date() };
  });
}

export async function checkInGuest(invId, guestId, partyOverride) {
  need(role() === 'organizer' || role() === 'master', 'Only the organizer can check guests in.');
  const ref = d('invitations', invId, 'guests', guestId);
  return runTransaction(db, async tx => {
    const s = await tx.get(ref);
    if (!s.exists()) return { result: 'INVALID' };
    const g = { id: s.id, ...s.data() };
    if (g.checkedIn) return { result: 'ALREADY_USED', guest: g };
    const party = Math.min(g.seats || 1, Math.max(1, Number(partyOverride) || g.partySize || g.seats || 1));
    tx.update(ref, { checkedIn: true, checkedInAt: serverTimestamp(), checkedInParty: party });
    return { result: g.status === 'DECLINED' ? 'DECLINED_BUT_VALID' : 'VALID', guest: { ...g, checkedIn: true, checkedInParty: party } };
  });
}

export async function submitInvitationPayment({ invId, smsText, topupCards = 0 }) {
  need(role() === 'organizer', 'Organizer access required.');
  const text = String(smsText || '').trim().slice(0, 2000);
  need(text.length >= 15, 'Paste the full payment confirmation message.');
  const s = await getInvitationSettings();
  need(s.unitPrice > 0, 'The invitation price is not configured yet. Contact the platform admin.');
  const topup = Number(topupCards) > 0;
  if (topup) need(Number.isInteger(Number(topupCards)) && Number(topupCards) >= 1 && Number(topupCards) <= s.maxCards, 'Invalid number of cards.');
  const payRef = doc(col('invitationPayments'));
  const ref = `INV-${rid(8)}`;
  await runTransaction(db, async tx => {
    const invRef = d('invitations', invId); const snap = await tx.get(invRef);
    need(snap.exists(), 'Invitation not found.');
    const inv = snap.data();
    need(inv.ownerId === uid(), 'Access denied.');
    const cards = topup ? Number(topupCards) : inv.cards;
    const amount = totalPrice(s.unitPrice, cards);
    if (topup) need(inv.status === 'ACTIVE', 'Top-ups are only available for active invitations.');
    else need(['DRAFT', 'PAYMENT_REJECTED'].includes(inv.status), 'This invitation cannot receive a payment now.');
    tx.set(payRef, {
      invId, invTitle: inv.title, ownerId: uid(), ownerName: inv.ownerName || '', reference: ref, purpose: topup ? 'topup' : 'initial', cards, unitPrice: s.unitPrice, amount, currency: s.currency, provider: 'manual', smsText: text,
      status: 'PENDING_VERIFICATION', paymentTo: { method: s.paymentMethod, number: s.paymentNumber, holderName: s.accountHolder }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    if (!topup) tx.update(invRef, { status: 'PENDING_VERIFICATION', paymentId: payRef.id, price: amount, currency: s.currency, updatedAt: serverTimestamp() });
  });
  await log('INVITATION_PAYMENT_SUBMITTED', `Invitation payment submitted for ${invId}`, { invId, paymentId: payRef.id });
  return { paymentId: payRef.id, reference: ref };
}

export async function reviewInvitationPayment({ paymentId, decision, note }) {
  need(role() === 'master', 'Only Master Admin can review invitation payments.');
  need(['APPROVE', 'REJECT'].includes(decision), 'Invalid decision.');
  const reason = String(note || '').trim().slice(0, 500);
  if (decision === 'REJECT') need(reason, 'Rejection reason is required.');
  const payRef = d('invitationPayments', paymentId);
  await runTransaction(db, async tx => {
    const ps = await tx.get(payRef); need(ps.exists(), 'Payment not found.');
    const p = ps.data(); need(p.status === 'PENDING_VERIFICATION', 'This payment is not pending review.');
    const invRef = d('invitations', p.invId); const is = await tx.get(invRef); need(is.exists(), 'Invitation not found.');
    const ok = decision === 'APPROVE', topup = p.purpose === 'topup';
    const inv = is.data();
    const comm = ok ? await readCommission(tx, { system: 'invitation', paymentId, vendorId: inv.vendorId, bookingId: inv.vendorBookingId, clientUid: p.ownerId, clientName: p.ownerName, refId: p.invId, refTitle: p.invTitle, baseAmount: p.amount, currency: p.currency }) : null;
    tx.update(payRef, { status: ok ? 'APPROVED' : 'REJECTED', reviewNote: reason, reviewedBy: uid(), reviewedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    if (topup) { if (ok) tx.update(invRef, { cards: (is.data().cards || 0) + p.cards, updatedAt: serverTimestamp() }); }
    else tx.update(invRef, ok ? { status: 'ACTIVE', activatedAt: serverTimestamp(), reviewedBy: uid(), updatedAt: serverTimestamp() } : { status: 'PAYMENT_REJECTED', rejectNote: reason, reviewedBy: uid(), updatedAt: serverTimestamp() });
    if (comm) tx.set(comm.ref, comm.data);
  });
  await log(decision === 'APPROVE' ? 'INVITATION_APPROVED' : 'INVITATION_REJECTED', `${decision === 'APPROVE' ? 'Approved' : 'Rejected'} invitation payment ${paymentId}`, { paymentId });
}

export async function setInvitationStatus(invId, status) {
  need(role() === 'master', 'Only Master Admin can change this.');
  need(['ACTIVE', 'SUSPENDED'].includes(status), 'Invalid status.');
  await updateDoc(d('invitations', invId), { status, updatedAt: serverTimestamp(), reviewedBy: uid() });
  await log('INVITATION_' + status, `Invitation ${invId} set to ${status}`, { invId });
}

export async function savePricing({ unitPrice, currency, minCards, maxCards }) {
  need(role() === 'master', 'Only Master Admin can change pricing.');
  const cur = String(currency || 'TZS').toUpperCase();
  need(/^[A-Z]{3}$/.test(cur), 'Currency must be a 3-letter code.');
  need(Number.isFinite(Number(unitPrice)) && Number(unitPrice) >= 0, 'Price per card must be a valid number.');
  need(Number.isInteger(Number(minCards)) && Number(minCards) >= 1, 'Minimum cards must be at least 1.');
  need(Number.isInteger(Number(maxCards)) && Number(maxCards) >= Number(minCards) && Number(maxCards) <= 20000, 'Maximum cards must be between the minimum and 20000.');
  const ref = d('platformSettings', 'main'); const cur0 = await getDoc(ref);
  const base = cur0.exists() ? cur0.data() : { activationFee: 0, paymentMethod: '', paymentNumber: '', accountHolder: '', paymentInstructions: '', whatsappNumber: '', bookingHoldMinutes: 30 };
  delete base.invitationPrice; delete base.invitationMaxGuests;
  await setDoc(ref, { ...base, invitationUnitPrice: Number(unitPrice), invitationCurrency: cur, invitationMinCards: Number(minCards), invitationMaxCards: Number(maxCards), updatedAt: serverTimestamp(), updatedBy: uid() });
}

export async function listFeedback() { return rows(await getDocs(query(col('invitationFeedback'), orderBy('createdAt', 'desc'), limit(300)))); }
export async function deleteFeedback(id) { await deleteDoc(d('invitationFeedback', id)); }
export async function sendFeedback(invId, guestId, { name, phone, message }) {
  const m = String(message || '').trim().slice(0, 500); need(m.length >= 3, 'Please write your feedback.');
  await addDoc(col('invitationFeedback'), { invId, guestId: guestId || '', name: String(name || '').trim().slice(0, 60), phone: String(phone || '').trim().slice(0, 20), message: m, createdAt: serverTimestamp() });
}

export async function listTables(invId) { return rows(await getDocs(query(col('invitations', invId, 'tables'), limit(300)))).sort((a, b) => (a.group || '').localeCompare(b.group || '') || (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })); }
export async function addTables(invId, list) {
  need(list.length > 0, 'No tables to add.');
  const batch = writeBatch(db);
  list.forEach(t0 => {
    const name = String(t0.name || '').trim().slice(0, 60), group = String(t0.group || '').trim().slice(0, 40), capacity = Number(t0.capacity);
    need(name.length >= 1 && group.length >= 1, 'Table name and group are required.');
    need(Number.isInteger(capacity) && capacity >= 1 && capacity <= 50, 'Capacity must be between 1 and 50.');
    batch.set(doc(col('invitations', invId, 'tables')), { name, group, capacity, taken: 0, createdAt: serverTimestamp() });
  });
  await batch.commit();
}
export async function deleteTable(invId, tid) { await deleteDoc(d('invitations', invId, 'tables', tid)); }
