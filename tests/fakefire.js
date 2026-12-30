// Minimal in-memory Firebase (Auth + Firestore) for UI-flow tests. It does NOT enforce security rules.
module.exports = function makeFake() {
  const T = (m) => ({ toMillis: () => m, toDate: () => new Date(m), _t: m })
  const store = {}
  const listeners = new Set()
  let clock = 1000, idn = 0
  const SERVER = { __s: 1 }
  const resolve = (v) => (v === SERVER ? T(++clock) : v)
  const isInc = (v) => v && v.__inc !== undefined
  const setPath = (o, path, val) => { const p = path.split('.'); let c = o; p.slice(0, -1).forEach((k) => (c = c[k] = c[k] || {})); const last = p[p.length - 1]; c[last] = isInc(val) ? (c[last] || 0) + val.__inc : resolve(val) }
  const clean = (d) => { const o = {}; for (const [k, v] of Object.entries(d)) o[k] = isInc(v) ? v.__inc : v === SERVER ? resolve(v) : v; return o }
  const fire = () => setTimeout(() => listeners.forEach((l) => l()), 0)
  const snap = (id, d) => ({ id, exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d, (k, v) => (v && v._t ? { __t: v._t } : v)), (k, v) => (v && v.__t ? T(v.__t) : v)) : undefined) })
  const segs = (p) => p.split('/').length
  const doc = (path) => ({
    path, id: path.split('/').pop(),
    get: async () => snap(path.split('/').pop(), store[path]),
    set: async (d) => { store[path] = clean(d); fire() },
    update: async (d) => { if (!store[path]) throw Object.assign(new Error('no doc'), { code: 'not-found' }); Object.entries(d).forEach(([k, v]) => setPath(store[path], k, v)); fire() },
    delete: async () => { delete store[path]; fire() },
    onSnapshot: (cb) => { const run = () => cb(snap(path.split('/').pop(), store[path])); listeners.add(run); run(); return () => listeners.delete(run) },
  })
  const col = (name, f = [], ord = [], lim = null, after = null, sa = null, ea = null) => {
    const next = (o) => col(name, o.f ?? f, o.ord ?? ord, o.lim ?? lim, o.after ?? after, o.sa ?? sa, o.ea ?? ea)
    const rows = () => {
      let keys = Object.keys(store).filter((k) => k.startsWith(`${name}/`) && segs(k) === segs(name) + 1)
      keys = keys.filter((k) => f.every(([fl, op, v]) => (op === 'array-contains' ? (store[k][fl] || []).includes(v) : store[k][fl] === v)))
      if (ord.length) {
        const [fl, dir] = ord[0]
        if (sa != null) keys = keys.filter((k) => String(store[k][fl]) >= sa)
        if (ea != null) keys = keys.filter((k) => String(store[k][fl]) <= ea)
        const val = (k) => { const v = store[k][fl]; return v && v._t !== undefined ? v._t : v }
        keys = keys.filter((k) => store[k][fl] !== undefined).sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * (dir === 'desc' ? -1 : 1))
      }
      if (after) { const i = keys.findIndex((k) => k.endsWith(`/${after.id}`)); keys = keys.slice(i + 1) }
      return lim ? keys.slice(0, lim) : keys
    }
    const mk = () => { const keys = rows(); const docs = keys.map((k) => snap(k.split('/').pop(), store[k])); return { docs, size: docs.length, empty: !docs.length } }
    return {
      where: (a, b, c) => next({ f: [...f, [a, b, c]] }), orderBy: (a, d = 'asc') => next({ ord: [...ord, [a, d]] }), limit: (n) => next({ lim: n }), startAfter: (s) => next({ after: s }),
      startAt: (v) => next({ sa: v }), endAt: (v) => next({ ea: v }),
      get: async () => mk(), onSnapshot: (cb) => { const run = () => cb(mk()); listeners.add(run); run(); return () => listeners.delete(run) },
      doc: (id) => doc(`${name}/${id || `auto${++idn}x${Math.random().toString(36).slice(2, 8)}`}`),
      add: async (d) => { const r = doc(`${name}/auto${++idn}`); await r.set(d); return r },
    }
  }
  const firestore = () => ({
    doc, collection: (n) => col(n),
    batch: () => { const ops = []; return { set: (r, d) => ops.push(() => (store[r.path] = clean(d))), update: (r, d) => ops.push(() => { if (!store[r.path]) throw new Error('no doc ' + r.path); Object.entries(d).forEach(([k, v]) => setPath(store[r.path], k, v)) }), delete: (r) => ops.push(() => delete store[r.path]), commit: async () => { ops.forEach((o) => o()); fire() } } },
  })
  firestore.FieldValue = { serverTimestamp: () => SERVER, increment: (n) => ({ __inc: n }) }
  let cb = null, users = {}, current = null
  const authApi = {
    get currentUser() { return current && { ...current, getIdToken: async () => 'tok', delete: async () => { delete users[current.email]; current = null } } },
    onAuthStateChanged: (f) => { cb = f },
    signInWithEmailAndPassword: async (e, p) => { const u = users[e]; if (!u || u.p !== p) throw Object.assign(new Error('x'), { code: 'auth/invalid-credential' }); current = { uid: u.uid, email: e }; cb(current) },
    createUserWithEmailAndPassword: async (e, p) => { if (users[e]) throw Object.assign(new Error('x'), { code: 'auth/email-already-in-use' }); const uid = `u${Object.keys(users).length + 100}`; users[e] = { uid, p }; current = { uid, email: e, delete: async () => { delete users[e]; current = null } }; return { user: current } },
    signOut: async () => { current = null; cb(null) }, sendPasswordResetEmail: async () => {},
  }
  return { store, T, firestore, auth: () => authApi, login: (uid) => { current = { uid, email: `${uid}@x.com` }; cb(current) }, logout: () => { current = null; cb(null) }, listenersCount: () => listeners.size }
}
