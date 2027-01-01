import { db, requireBackend } from '../firebase/init.js';
import { store } from '../store.js';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, serverTimestamp, writeBatch } from '../firebase/sdk.js';
import { sanitizeVendor } from '../utils/vendors.js';
import { normalizePhone } from '../utils/invite.js';

const err = msg => Object.assign(new Error(msg), { code: 'app/error' });
const need = (cond, msg) => { if (!cond) throw err(msg); };
const uid = () => { const id = store.user?.uid; need(id, 'You must be signed in.'); return id; };
const role = () => store.user?.role || null;
const rows = snap => snap.docs.map(x => ({ id: x.id, ...x.data() }));
const d = (...p) => { requireBackend(); return doc(db, ...p); };
const col = (...p) => { requireBackend(); return collection(db, ...p); };
const byNewest = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
const EDITABLE_ORGANIZER = () => { need(role() === 'organizer', 'Sign in with an organizer account to use vendor features.'); };

async function log(action, summary) {
  try { await addDoc(col('activityLogs'), { action, summary: String(summary).slice(0, 500), meta: {}, actorUid: store.user?.uid || null, actorRole: role(), createdAt: serverTimestamp() }); } catch (e) { console.warn('Activity log skipped', e); }
}

export async function getSettings() {
  try { const s = await getDoc(d('platformSettings', 'main')); return s.exists() ? s.data() : {}; } catch { return {}; }
}

export async function getVendor(id) {
  try { const s = await getDoc(d('vendors', id)); return s.exists() ? { id: s.id, ...s.data() } : null; } catch { return null; }
}

export const getMyVendor = () => getVendor(uid());

export async function listVerifiedVendors() {
  return rows(await getDocs(query(col('vendors'), where('status', '==', 'VERIFIED')))).sort(byNewest);
}

export async function saveMyVendor(input) {
  EDITABLE_ORGANIZER();
  const id = uid(), value = sanitizeVendor(input), existing = await getMyVendor();
  const ownerName = store.user?.profile?.fullName || '';
  if (!existing) {
    await setDoc(d('vendors', id), { ...value, ownerId: id, ownerName, status: 'PENDING', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    await log('VENDOR_REGISTERED', `Vendor registered: ${value.name}`);
    return { id, created: true };
  }
  need(existing.status !== 'SUSPENDED', 'Your vendor profile is suspended. Contact LITE support.');
  const patch = { ...value, ownerName, updatedAt: serverTimestamp() };
  patch.available = existing.available !== false;
  if (existing.status === 'REJECTED') patch.status = 'PENDING';
  await updateDoc(d('vendors', id), patch);
  return { id, created: false };
}

export async function deleteMyVendor() { EDITABLE_ORGANIZER(); await deleteDoc(d('vendors', uid())); }

export async function createVendorBooking(vendor, form) {
  EDITABLE_ORGANIZER();
  const me = uid(); need(vendor.ownerId !== me && vendor.id !== me, 'You cannot book your own vendor profile.');
  need(vendor.status === 'VERIFIED', 'This vendor is not available.');
  const idx = Number(form.packageIndex), pkg = Number.isInteger(idx) ? (vendor.packages || [])[idx] || null : null;
  const clientName = String(form.clientName || '').trim(); need(clientName.length >= 2, 'Your name is required.');
  const clientPhone = normalizePhone(form.clientPhone); need(clientPhone, 'Enter a valid phone number.');
  need(/^\d{4}-\d{2}-\d{2}$/.test(form.date || ''), 'Choose the event date.');
  need(new Date(form.date + 'T23:59:59') >= new Date(), 'The event date cannot be in the past.');
  const location = String(form.location || '').trim(); need(location.length >= 2, 'Event location is required.');
  const price = pkg ? Number(pkg.price) : Number(vendor.rateFrom || 0);
  const round = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
  const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('').toUpperCase();
  const data = {
    vendorId: vendor.id, vendorName: vendor.name, vendorOwnerName: vendor.ownerName || '', clientUid: me, clientName: clientName.slice(0, 80), clientPhone,
    packageName: pkg ? pkg.name : '', packageIndex: pkg ? idx : -1, liteProduct: pkg?.system || 'none', price, currency: vendor.currency || 'TZS',
    date: form.date, time: /^\d{2}:\d{2}$/.test(form.time || '') ? form.time : '', location: location.slice(0, 160), lat: round(form.lat), lng: round(form.lng),
    payMode: vendor.payMode || 'both', note: String(form.note || '').trim().slice(0, 500),
    status: 'REQUESTED', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  await setDoc(d('vendorBookings', id), data);
  await log('VENDOR_BOOKING', `Booking requested: ${vendor.name}`);
  return { id, ...data };
}

export async function getVendorBooking(id) {
  try { const s = await getDoc(d('vendorBookings', id)); return s.exists() ? { id: s.id, ...s.data() } : null; } catch { return null; }
}

export async function linkBookingToLite(id, refId) {
  await updateDoc(d('vendorBookings', id), { liteRefId: String(refId).slice(0, 40), updatedAt: serverTimestamp() });
}

export async function recordVendorPayment(id, amount, method) {
  const n = Number(amount); need(Number.isFinite(n) && n >= 0, 'Enter a valid amount.');
  need(['cash', 'mobile'].includes(method), 'Choose how you were paid.');
  await updateDoc(d('vendorBookings', id), { paidAmount: Math.round(n), paymentMethod: method, paidAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export async function setPresence(available) {
  await updateDoc(d('vendors', uid()), { available: !!available, lastSeen: serverTimestamp() });
}

export async function heartbeat() {
  try { const s = await getDoc(d('vendors', uid())); if (s.exists() && s.data().available !== false) await updateDoc(d('vendors', uid()), { available: true, lastSeen: serverTimestamp() }); } catch { /* offline */ }
}

export async function getMyPayoutInfo() {
  try { const s = await getDoc(d('vendorPayoutInfo', uid())); return s.exists() ? s.data() : null; } catch { return null; }
}

export async function saveMyPayoutInfo({ payoutNumber, payoutName, payoutNetwork }) {
  const num = normalizePhone(payoutNumber); need(num, 'Enter the number where LITE should send your commission.');
  const name = String(payoutName || '').trim(); need(name.length >= 2, 'Enter the name registered on that number.');
  const net = String(payoutNetwork || '').trim(); need(net.length >= 2, 'Choose the network.');
  await setDoc(d('vendorPayoutInfo', uid()), { payoutNumber: num, payoutName: name.slice(0, 80), payoutNetwork: net.slice(0, 30), updatedAt: serverTimestamp() });
}

export async function listMyCommissions() { return rows(await getDocs(query(col('vendorCommissions'), where('vendorId', '==', uid())))).sort(byNewest); }
export async function listMyPayouts() { return rows(await getDocs(query(col('vendorPayouts'), where('vendorId', '==', uid())))).sort(byNewest); }

export async function listMyVendorBookings() { return rows(await getDocs(query(col('vendorBookings'), where('clientUid', '==', uid())))).sort(byNewest); }
export async function listVendorRequests() { return rows(await getDocs(query(col('vendorBookings'), where('vendorId', '==', uid())))).sort(byNewest); }

export async function setVendorBookingStatus(id, status, vendorNote = '') {
  need(['CONFIRMED', 'DECLINED', 'COMPLETED', 'CANCELLED'].includes(status), 'Invalid status.');
  const patch = { status, updatedAt: serverTimestamp() };
  if (role() === 'organizer' && vendorNote) patch.vendorNote = String(vendorNote).slice(0, 300);
  await updateDoc(d('vendorBookings', id), patch);
}

export async function listAllVendors() { need(role() === 'master', 'Master Admin only.'); return rows(await getDocs(col('vendors'))).sort(byNewest); }
export async function listAllVendorBookings() { need(role() === 'master', 'Master Admin only.'); return rows(await getDocs(col('vendorBookings'))).sort(byNewest); }

export async function reviewVendor(id, status, note = '') {
  need(role() === 'master', 'Master Admin only.');
  need(['VERIFIED', 'REJECTED', 'SUSPENDED', 'PENDING'].includes(status), 'Invalid status.');
  await updateDoc(d('vendors', id), { status, reviewNote: String(note).slice(0, 300), reviewedAt: serverTimestamp(), reviewedBy: uid(), updatedAt: serverTimestamp() });
  await log('VENDOR_' + status, `Vendor ${id} → ${status}`);
}

export async function listAllCommissions() { need(role() === 'master', 'Master Admin only.'); return rows(await getDocs(col('vendorCommissions'))).sort(byNewest); }
export async function listAllPayouts() { need(role() === 'master', 'Master Admin only.'); return rows(await getDocs(col('vendorPayouts'))).sort(byNewest); }
export async function listAllPayoutInfo() {
  need(role() === 'master', 'Master Admin only.');
  const out = {}; (await getDocs(col('vendorPayoutInfo'))).docs.forEach(x => { out[x.id] = x.data(); }); return out;
}

export async function markVendorPaid(vendorId, { method, reference, note }) {
  need(role() === 'master', 'Master Admin only.');
  const open = (await getDocs(query(col('vendorCommissions'), where('vendorId', '==', vendorId)))).docs.filter(x => x.data().status !== 'PAID');
  need(open.length, 'Nothing to pay for this vendor.');
  need(open.length <= 400, 'Too many open commissions; pay in smaller batches.');
  const info = await getDoc(d('vendorPayoutInfo', vendorId));
  need(info.exists(), 'This vendor has not set a payout number yet.');
  const amount = open.reduce((s, x) => s + Number(x.data().amount || 0), 0);
  const payRef = doc(col('vendorPayouts'));
  const batch = writeBatch(db);
  batch.set(payRef, { vendorId, amount, count: open.length, currency: open[0].data().currency || 'TZS', method: String(method || '').slice(0, 40), reference: String(reference || '').slice(0, 80), note: String(note || '').slice(0, 200), payoutNumber: info.data().payoutNumber, payoutName: info.data().payoutName, payoutNetwork: info.data().payoutNetwork, createdBy: uid(), createdAt: serverTimestamp() });
  open.forEach(x => batch.update(x.ref, { status: 'PAID', payoutId: payRef.id, paidAt: serverTimestamp() }));
  await batch.commit();
  await log('VENDOR_PAID', `Vendor ${vendorId} paid ${amount}`);
  return { id: payRef.id, amount, count: open.length };
}
