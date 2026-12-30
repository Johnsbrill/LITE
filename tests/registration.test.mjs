// Regression: organizer registration must use the Auth user returned by
// createUserWithEmailAndPassword() for the Firestore profile write.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); } };
globalThis.document = { documentElement: { dataset: {}, lang: 'en' } };
globalThis.matchMedia = () => ({ matches: false });

globalThis.__AUTH_READS__ = [];
globalThis.__AUTH__ = { get currentUser() { globalThis.__AUTH_READS__.push('currentUser'); return null; } };
globalThis.__CREATE_CALLS__ = [];
globalThis.__SET_DOC_CALLS__ = [];
globalThis.__FAIL_SET_DOC__ = false;
globalThis.__DELETED__ = false;
globalThis.__NEW_USER__ = { uid: 'new-auth-uid', email: 'organizer@example.com', delete: async () => { globalThis.__DELETED__ = true; } };

process.env.LITE_FIREBASE_STUBS = JSON.stringify({
  initializeApp: '() => ({ name: "test-app" })',
  getAuth: '() => globalThis.__AUTH__',
  getFirestore: '() => ({ name: "test-db" })',
  onAuthStateChanged: '() => () => {}',
  signInWithEmailAndPassword: 'async () => { throw new Error("signInWithEmailAndPassword must not be called"); }',
  createUserWithEmailAndPassword: 'async (auth, email, password) => { globalThis.__CREATE_CALLS__.push({ email, password }); return { user: globalThis.__NEW_USER__ }; }',
  signOut: 'async () => {}',
  sendPasswordResetEmail: 'async () => {}',
  doc: '(db, ...parts) => ({ path: parts.join("/"), id: parts[parts.length - 1] })',
  getDoc: `async (ref) => {
    if (ref.path !== 'users/' + globalThis.__NEW_USER__.uid) return { exists: () => false, data: () => ({}) };
    const writes = globalThis.__SET_DOC_CALLS__.filter(c => c.ref.path === ref.path);
    if (!writes.length) return { exists: () => false, data: () => ({}) };
    const data = writes[writes.length - 1].data;
    return { exists: () => true, data: () => ({ ...data }) };
  }`,
  setDoc: `async (ref, data, options) => {
    if (globalThis.__FAIL_SET_DOC__) throw new Error('profile write failed');
    globalThis.__SET_DOC_CALLS__.push({ ref, data, options, storeUserAtWrite: globalThis.__TEST_STORE__?.user ?? null });
  }`,
  serverTimestamp: '() => "__SERVER_TIMESTAMP__"',
});
register('./helpers/stub-loader.mjs', import.meta.url);

const { store } = await import('../js/store.js');
globalThis.__TEST_STORE__ = store;
const { registerOrganizer } = await import('../js/services/auth.js');

const reset = () => {
  store.user = null;
  globalThis.__CREATE_CALLS__.length = 0;
  globalThis.__SET_DOC_CALLS__.length = 0;
  globalThis.__AUTH_READS__.length = 0;
  globalThis.__FAIL_SET_DOC__ = false;
  globalThis.__DELETED__ = false;
  globalThis.__NEW_USER__ = { uid: 'new-auth-uid', email: 'organizer@example.com', delete: async () => { globalThis.__DELETED__ = true; } };
};

test('organizer registration writes users/{returned uid} without waiting for store.user', async () => {
  reset();
  const user = await registerOrganizer({ fullName: 'Ann Lee', email: 'organizer@example.com', phone: '0712 345 678', password: 'password123' });

  assert.equal(globalThis.__CREATE_CALLS__.length, 1);
  assert.equal(globalThis.__CREATE_CALLS__[0].email, 'organizer@example.com');

  const writes = globalThis.__SET_DOC_CALLS__;
  assert.equal(writes.length, 1, 'exactly one registration profile write');
  assert.equal(writes[0].ref.path, 'users/new-auth-uid');
  assert.deepEqual(Object.keys(writes[0].data).sort(), ['createdAt', 'email', 'fullName', 'phone', 'role', 'status', 'updatedAt']);
  assert.equal(writes[0].data.fullName, 'Ann Lee');
  assert.equal(writes[0].data.email, 'organizer@example.com');
  assert.equal(writes[0].data.phone, '+255712345678');
  assert.equal(writes[0].data.role, 'organizer');
  assert.equal(writes[0].data.status, 'APPROVED');
  assert.equal(writes[0].storeUserAtWrite, null, 'profile write must not depend on store.user');
  assert.deepEqual(globalThis.__AUTH_READS__, [], 'registration must not read auth.currentUser');
  assert.equal(globalThis.__DELETED__, false);

  assert.equal(user.uid, 'new-auth-uid');
  assert.equal(store.user.uid, 'new-auth-uid');
  assert.equal(store.user.role, 'organizer');
});

test('organizer registration deletes the Auth user if the profile write fails', async () => {
  reset();
  globalThis.__FAIL_SET_DOC__ = true;
  await assert.rejects(() => registerOrganizer({ fullName: 'Ann Lee', email: 'organizer@example.com', phone: '0712345678', password: 'password123' }), /profile write failed/);
  assert.equal(globalThis.__DELETED__, true);
  assert.equal(store.user, null);
});
