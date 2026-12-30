// Node module-loader hook: replaces https:// CDN imports (Firebase SDK) with inert stubs so the real app modules can be loaded in Node.
// Tests can supply function-source overrides through LITE_FIREBASE_STUBS (JSON) before register() is called.
const NAMES = ['initializeApp','getAuth','onAuthStateChanged','signInWithEmailAndPassword','createUserWithEmailAndPassword','signOut','sendPasswordResetEmail','connectAuthEmulator','getFirestore','connectFirestoreEmulator','doc','getDoc','getDocs','setDoc','addDoc','updateDoc','deleteDoc','collection','query','where','orderBy','limit','getCountFromServer','runTransaction','writeBatch','serverTimestamp','increment','deleteField','getStorage','ref','uploadBytes','getDownloadURL','connectStorageEmulator'];
function overrides() {
  try { return JSON.parse(process.env.LITE_FIREBASE_STUBS || '{}'); } catch { return {}; }
}
export async function resolve(spec, ctx, next) { if (spec.startsWith('https://')) return { url: 'stub:' + spec, shortCircuit: true }; return next(spec, ctx); }
export async function load(url, ctx, next) {
  if (url.startsWith('stub:')) {
    const custom = overrides();
    const source = NAMES.map(n => Object.prototype.hasOwnProperty.call(custom, n)
      ? `export const ${n} = (${custom[n]});`
      : `export const ${n} = () => { throw new Error('Firebase stub: ${n}'); };`).join('\n');
    return { format: 'module', shortCircuit: true, source };
  }
  return next(url, ctx);
}
