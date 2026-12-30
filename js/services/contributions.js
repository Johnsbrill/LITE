import { db, requireBackend } from '../firebase/init.js';
import { store } from '../store.js';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, runTransaction, writeBatch, serverTimestamp, increment } from '../firebase/sdk.js';
import { newContributionId, newMemberId, sanitizeContribution, MEMBER_MAX } from '../utils/contrib.js';

const err = msg => Object.assign(new Error(msg), { code: 'app/error' });
const need = (c, m) => { if (!c) throw err(m); };
const uid = () => { const id = store.user?.uid; need(id, 'You must be signed in.'); return id; };
const rows = s => s.docs.map(x => ({ id: x.id, ...x.data() }));
const one = s => (s.exists() ? { id: s.id, ...s.data() } : null);
const d = (...p) => { requireBackend(); return doc(db, ...p); };
const col = (...p) => { requireBackend(); return collection(db, ...p); };
const newest = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);

export async function getContribution(id) { return one(await getDoc(d('contributions', id))); }
export async function listMyContributions() { return rows(await getDocs(query(col('contributions'), where('ownerId', '==', uid())))).sort(newest); }
export async function listAllContributions() { return rows(await getDocs(col('contributions'))).sort(newest); }

export async function saveContribution(id, raw) {
  const { value, errors } = sanitizeContribution(raw);
  if (Object.keys(errors).length) throw Object.assign(err('Please fix the highlighted fields.'), { fields: errors });
  if (id) { await updateDoc(d('contributions', id), { ...value, updatedAt: serverTimestamp() }); return id; }
  const cid = newContributionId();
  await setDoc(d('contributions', cid), { ...value, ownerId: uid(), ownerName: store.user.profile?.fullName || '', status: 'ACTIVE', raised: 0, membersCount: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return cid;
}
export const setContributionStatus = (id, status) => updateDoc(d('contributions', id), { status, updatedAt: serverTimestamp() });
export async function deleteContribution(id) {
  for (const sub of ['members', 'private', 'payments']) { const s = await getDocs(col('contributions', id, sub)); for (let i = 0; i < s.docs.length; i += 400) { const b = writeBatch(db); s.docs.slice(i, i + 400).forEach(x => b.delete(x.ref)); await b.commit(); } }
  await deleteDoc(d('contributions', id));
}

export async function listMembers(cid) { return rows(await getDocs(col('contributions', cid, 'members'))).sort((a, b) => String(a.name).localeCompare(String(b.name))); }
export async function listPrivate(cid) { const o = {}; (await getDocs(col('contributions', cid, 'private'))).docs.forEach(x => { o[x.id] = x.data().phone || ''; }); return o; }
export async function getMember(cid, mid) { return one(await getDoc(d('contributions', cid, 'members', mid))); }

export async function addMembers(cid, list, current = 0) {
  need(current + list.length <= MEMBER_MAX, `A contribution can have up to ${MEMBER_MAX} members.`);
  const ids = []; let batch = writeBatch(db), n = 0;
  for (const m of list) {
    const id = newMemberId(); ids.push(id);
    batch.set(d('contributions', cid, 'members', id), { name: m.name.slice(0, 60), pledge: Number(m.pledge) || 0, paid: 0, addedBy: 'owner', remindCount: 0, createdAt: serverTimestamp() });
    batch.set(d('contributions', cid, 'private', id), { phone: m.phone || '' });
    if (++n % 200 === 0) { await batch.commit(); batch = writeBatch(db); }
  }
  batch.update(d('contributions', cid), { membersCount: current + list.length, updatedAt: serverTimestamp() });
  await batch.commit(); return ids;
}

export async function joinContribution(cid, { name, phone, pledge }) {
  const n = String(name || '').trim(); need(n.length >= 2, 'Please enter your name.');
  const id = newMemberId(), c = await getContribution(cid); need(c && c.status === 'ACTIVE' && c.allowSelfJoin, 'This contribution is not open for joining.');
  const b = writeBatch(db);
  b.set(d('contributions', cid, 'members', id), { name: n.slice(0, 60), pledge: Math.max(0, Number(pledge) || 0), paid: 0, addedBy: 'self', remindCount: 0, createdAt: serverTimestamp() });
  b.set(d('contributions', cid, 'private', id), { phone: String(phone || '').slice(0, 20) });
  b.update(d('contributions', cid), { membersCount: increment(1) });
  await b.commit(); return id;
}

export async function updateMember(cid, mid, patch) {
  const allowed = {}; for (const k of ['name', 'pledge', 'note']) if (k in patch) allowed[k] = k === 'pledge' ? Math.max(0, Number(patch[k]) || 0) : String(patch[k]).slice(0, k === 'name' ? 60 : 200);
  await updateDoc(d('contributions', cid, 'members', mid), allowed);
  if ('phone' in patch) await setDoc(d('contributions', cid, 'private', mid), { phone: String(patch.phone || '').slice(0, 20) });
}
export async function deleteMember(cid, mid) {
  await runTransaction(db, async tx => {
    const m = await tx.get(d('contributions', cid, 'members', mid)), c = await tx.get(d('contributions', cid));
    need(m.exists() && c.exists(), 'Member not found.');
    tx.update(d('contributions', cid), { raised: Math.max(0, Number(c.data().raised || 0) - Number(m.data().paid || 0)), membersCount: Math.max(0, Number(c.data().membersCount || 0) - 1), updatedAt: serverTimestamp() });
    tx.delete(d('contributions', cid, 'members', mid)); tx.delete(d('contributions', cid, 'private', mid));
  });
}
export const markReminded = (cid, mid, count) => updateDoc(d('contributions', cid, 'members', mid), { remindedAt: serverTimestamp(), remindCount: (count || 0) + 1 });

export async function recordPayment(cid, mid, { amount, method = '', reference = '', note = '' }) {
  const a = Number(amount); need(Number.isFinite(a) && a > 0 && a <= 1e11, 'Enter a valid amount.');
  const pid = newMemberId() + newMemberId().slice(0, 4);
  await runTransaction(db, async tx => {
    const m = await tx.get(d('contributions', cid, 'members', mid)), c = await tx.get(d('contributions', cid));
    need(m.exists() && c.exists(), 'Member not found.');
    tx.update(d('contributions', cid, 'members', mid), { paid: Number(m.data().paid || 0) + a });
    tx.update(d('contributions', cid), { raised: Number(c.data().raised || 0) + a, updatedAt: serverTimestamp() });
    tx.set(d('contributions', cid, 'payments', pid), { memberId: mid, memberName: m.data().name, amount: a, method: String(method).slice(0, 40), reference: String(reference).slice(0, 60), note: String(note).slice(0, 300), source: 'owner', status: 'APPROVED', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  return pid;
}

export async function submitClaim(cid, mid, { amount, method = '', reference = '', note = '' }) {
  const a = Number(amount); need(Number.isFinite(a) && a > 0 && a <= 1e11, 'Enter a valid amount.');
  need(String(reference).trim().length >= 3 || String(note).trim().length >= 3, 'Add the transaction reference or the confirmation message.');
  const m = await getMember(cid, mid); need(m, 'Member not found.');
  const pid = newMemberId() + newMemberId().slice(0, 4);
  await setDoc(d('contributions', cid, 'payments', pid), { memberId: mid, memberName: m.name, amount: a, method: String(method).slice(0, 40), reference: String(reference).trim().slice(0, 60), note: String(note).trim().slice(0, 300), source: 'claim', status: 'PENDING', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return pid;
}
export async function listPayments(cid) { return rows(await getDocs(col('contributions', cid, 'payments'))).sort(newest); }
export async function reviewClaim(cid, pid, approve) {
  await runTransaction(db, async tx => {
    const p = await tx.get(d('contributions', cid, 'payments', pid)); need(p.exists() && p.data().status === 'PENDING', 'This payment was already reviewed.');
    if (approve) {
      const m = await tx.get(d('contributions', cid, 'members', p.data().memberId)), c = await tx.get(d('contributions', cid));
      need(m.exists(), 'Member not found.');
      tx.update(d('contributions', cid, 'members', p.data().memberId), { paid: Number(m.data().paid || 0) + p.data().amount });
      tx.update(d('contributions', cid), { raised: Number(c.data().raised || 0) + p.data().amount, updatedAt: serverTimestamp() });
    }
    tx.update(d('contributions', cid, 'payments', pid), { status: approve ? 'APPROVED' : 'REJECTED', reviewedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
}
