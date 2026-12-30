// Read-only Firestore queries. All writes go through direct Firestore/Auth operations (services/backend.js).
import { db, requireBackend } from '../firebase/init.js';
import { doc, getDoc, getDocs, collection, query, where, orderBy, limit, getCountFromServer } from '../firebase/sdk.js';

import { siteExpired } from '../utils/site.js';

const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
const one = s => (s.exists() ? { id: s.id, ...s.data() } : null);
const col = (...p) => { requireBackend(); return collection(db, ...p); };
const d = (...p) => { requireBackend(); return doc(db, ...p); };

export async function listEventTypes() { return rows(await getDocs(query(col('eventTypes'), limit(300)))).sort((a, b) => a.name.localeCompare(b.name)); }
export const getSettings = async () => one(await getDoc(d('platformSettings', 'main'))) || {};
export const getEvent = async id => one(await getDoc(d('events', id)));
export const getUserDoc = async uid => one(await getDoc(d('users', uid)));
export async function listCategories(eventId) { return rows(await getDocs(col('events', eventId, 'ticketCategories'))).sort((a, b) => (a.order || 0) - (b.order || 0)); }
export async function getPrivate(eventId, name) { return one(await getDoc(d('events', eventId, 'private', name))); }
// Public: resolve slug -> active event + categories. Returns null when unavailable.
export async function getEventBySlug(slug, { preview = false } = {}) {
  const s = await getDoc(d('eventSlugs', slug)); if (!s.exists()) return null;
  let ev; try { ev = await getEvent(s.data().eventId); } catch { return { unavailable: true }; }
  if (!ev || ((ev.status !== 'ACTIVE' || siteExpired(ev)) && !preview)) return { unavailable: true };
  return { event: ev, categories: await listCategories(ev.id) };
}
export async function listMyEvents(uid) { return rows(await getDocs(query(col('events'), where('organizerId', '==', uid)))).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)); }
export async function listMyActivations(uid) { return rows(await getDocs(query(col('activationPayments'), where('organizerId', '==', uid)))).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)); }
export const listBookings = async eventId => rows(await getDocs(query(col('events', eventId, 'bookings'), orderBy('createdAt', 'desc'), limit(1000))));
export const listTickets = async eventId => rows(await getDocs(query(col('events', eventId, 'tickets'), limit(2000))));
// Master
export const listOrganizers = async () => rows(await getDocs(query(col('users'), where('role', '==', 'organizer'), limit(500)))).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
export const listAllEvents = async () => rows(await getDocs(query(col('events'), orderBy('createdAt', 'desc'), limit(500))));
export const listActivations = async () => rows(await getDocs(query(col('activationPayments'), orderBy('createdAt', 'desc'), limit(500))));
export const listLogs = async (n = 200) => rows(await getDocs(query(col('activityLogs'), orderBy('createdAt', 'desc'), limit(n))));
export async function countWhere(colName, field, value) { const q = field ? query(col(colName), where(field, '==', value)) : query(col(colName)); return (await getCountFromServer(q)).data().count; }
export async function countOrganizers(status) { const q = status ? query(col('users'), where('role', '==', 'organizer'), where('status', '==', status)) : query(col('users'), where('role', '==', 'organizer')); return (await getCountFromServer(q)).data().count; }
export async function countSub(eventId, sub, field, value) { const q = field ? query(col('events', eventId, sub), where(field, '==', value)) : query(col('events', eventId, sub)); return (await getCountFromServer(q)).data().count; }
