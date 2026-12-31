import { db, requireBackend } from '../firebase/init.js';
import { store } from '../store.js';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, serverTimestamp } from '../firebase/sdk.js';
import { sanitizeVendor, commissionOf } from '../utils/vendors.js';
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

export async function getCommissionPct() {
  try { const s = await getDoc(d('platformSettings', 'main')); const v = Number(s.exists() ? s.data().vendorCommissionPct : 0); return Number.isFinite(v) ? v : 0; } catch { return 0; }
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
  if (existing.status === 'REJECTED') patch.status = 'PENDING';
  await updateDoc(d('vendors', id), patch);
  return { id, created: false };
}

export async function deleteMyVendor() { EDITABLE_ORGANIZER(); await deleteDoc(d('vendors', uid())); }

export async function createVendorBooking(vendor, form) {
  EDITABLE_ORGANIZER();
  const me = uid(); need(vendor.ownerId !== me && vendor.id !== me, 'You cannot book your own vendor profile.');
  need(vendor.status === 'VERIFIED', 'This vendor is not available.');
  const pkg = (vendor.packages || [])[Number(form.packageIndex)] || null;
  const clientName = String(form.clientName || '').trim(); need(clientName.length >= 2, 'Your name is required.');
  const clientPhone = normalizePhone(form.clientPhone); need(clientPhone, 'Enter a valid phone number.');
  need(/^\d{4}-\d{2}-\d{2}$/.test(form.date || ''), 'Choose the event date.');
  need(new Date(form.date + 'T23:59:59') >= new Date(), 'The event date cannot be in the past.');
  const location = String(form.location || '').trim(); need(location.length >= 2, 'Event location is required.');
  const pct = await getCommissionPct(), price = pkg ? Number(pkg.price) : Number(vendor.rateFrom || 0);
  const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('').toUpperCase();
  const data = {
    vendorId: vendor.id, vendorName: vendor.name, vendorOwnerName: vendor.ownerName || '', clientUid: me, clientName: clientName.slice(0, 80), clientPhone,
    packageName: pkg ? pkg.name : '', price, currency: vendor.currency || 'TZS', commissionPct: pct, commissionAmount: commissionOf(price, pct),
    date: form.date, time: /^\d{2}:\d{2}$/.test(form.time || '') ? form.time : '', location: location.slice(0, 160), note: String(form.note || '').trim().slice(0, 500),
    status: 'REQUESTED', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  await setDoc(d('vendorBookings', id), data);
  await log('VENDOR_BOOKING', `Booking requested: ${vendor.name}`);
  return { id, ...data };
}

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
