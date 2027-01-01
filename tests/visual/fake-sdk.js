// TEST ONLY: a tiny in-memory stand-in for the Firebase web SDK so the real app can be rendered in a browser without a Firebase project.
const F = () => window.__FAKE;
const segs = p => p.filter(Boolean).join('/').split('/');
export const initializeApp = () => ({});
const A = { currentUser: null }; const PW = {};
export const getAuth = () => A;
export const onAuthStateChanged = (auth, cb) => { const u = F().user; if (u) auth.currentUser = { uid: u.uid, email: u.email, getIdTokenResult: async () => ({ claims: u.claims }) }; setTimeout(() => cb(auth.currentUser), 20); };
const nope = n => async () => { throw Object.assign(new Error('fake sdk: ' + n), { code: 'auth/network-request-failed' }); };
const mkUser = (uid, email) => ({ uid, email, delete: async () => {}, getIdTokenResult: async () => ({ claims: {} }) });
const authErr = code => Object.assign(new Error(code), { code });
export const signInWithEmailAndPassword = async (a, email, pw) => {
  const hit = Object.entries(F().docs).find(([k, v]) => k.startsWith('users/') && v.email === email);
  if (!hit || (PW[email] || 'Passw0rd!') !== pw) throw authErr('auth/invalid-credential');
  a.currentUser = mkUser(hit[0].slice(6), email); return { user: a.currentUser };
};
export const createUserWithEmailAndPassword = async (a, email, pw) => {
  if (PW[email] || Object.values(F().docs).some(v => v.email === email)) throw authErr('auth/email-already-in-use');
  PW[email] = pw; a.currentUser = mkUser('c' + autoId().slice(0, 8), email); return { user: a.currentUser };
};
export const signOut = async a => { if (a) a.currentUser = null; }, sendPasswordResetEmail = async () => {}, connectAuthEmulator = () => {};
export const getFirestore = () => ({}), connectFirestoreEmulator = () => {}, serverTimestamp = () => ({ seconds: Date.now() / 1000 });
const autoId = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
export const doc = (db, ...p) => (db && db.__col ? { __doc: db.__col + '/' + autoId(), id: undefined } : { __doc: segs(p).join('/') });
export const collection = (db, ...p) => ({ __col: segs(p).join('/') });
export const where = (f, op, v) => ({ k: 'where', f, op, v }), orderBy = (f, d) => ({ k: 'order', f, d }), limit = n => ({ k: 'limit', n });
export const query = (c, ...cs) => ({ ...c, cs });
const snap = (path, data) => ({ id: path.split('/').pop(), exists: () => !!data, data: () => data, ref: { __doc: path, path } });
export const getDoc = async d => snap(d.__doc, F().docs[d.__doc]);
function run(q) {
  const base = q.__col; const depth = base.split('/').length + 1;
  let rows = Object.entries(F().docs).filter(([p]) => p.startsWith(base + '/') && p.split('/').length === depth);
  for (const c of q.cs || []) if (c.k === 'where') rows = rows.filter(([, d]) => d[c.f] === c.v);
  for (const c of q.cs || []) if (c.k === 'order') rows.sort(([, a], [, b]) => ((b[c.f]?.seconds || 0) - (a[c.f]?.seconds || 0)) * (c.d === 'asc' ? -1 : 1));
  for (const c of q.cs || []) if (c.k === 'limit') rows = rows.slice(0, c.n);
  return rows;
}
export const getDocs = async q => { const rows = run(q).map(([p, d]) => snap(p, d)); return { docs: rows, size: rows.length, empty: !rows.length }; };
export const getCountFromServer = async q => ({ data: () => ({ count: run(q).length }) });
const store = () => F().docs;
const strip = d => { const o = {}; for (const [k, v] of Object.entries(d)) if (v !== undefined) o[k] = v; return o; };
const put = (path, data) => { store()[path] = strip(data); };
const patch = (path, data) => { const cur = store()[path]; if (!cur) throw new Error('fake sdk: no document to update ' + path); for (const [k, v] of Object.entries(data)) { if (v === null && data.__del?.includes(k)) delete cur[k]; else cur[k] = v; } };
export const setDoc = async (d, data) => put(d.__doc, data);
export const updateDoc = async (d, data) => patch(d.__doc, data);
export const addDoc = async (c, data) => { const id = autoId(); put(c.__col + '/' + id, data); return { id }; };
export const deleteDoc = async d => { delete store()[d.__doc]; };
export const runTransaction = async (_db, fn) => fn({ get: async d => snap(d.__doc, store()[d.__doc]), set: (d, data) => put(d.__doc, data), update: (d, data) => patch(d.__doc, data), delete: d => { delete store()[d.__doc]; } });
export const writeBatch = () => { const ops = []; return { set: (d, data) => ops.push(() => put(d.__doc, data)), update: (d, data) => ops.push(() => patch(d.__doc, data)), delete: d => ops.push(() => { delete store()[d.__doc]; }), commit: async () => ops.forEach(f => f()) }; };
export const increment = (n) => n;
export const deleteField = () => null;
export const getStorage = () => ({}), ref = () => ({}), uploadBytes = async () => {}, getDownloadURL = async () => 'https://example.com/x.jpg', connectStorageEmulator = () => {};
