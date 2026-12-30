import { auth, db, isConfigured, requireBackend } from "../firebase/init.js";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, doc, getDoc, setDoc, serverTimestamp } from "../firebase/sdk.js";
import { store } from "../store.js";
import { saveOrganizerProfile } from "./backend.js";
import { t } from "../i18n/i18n.js";

let seq = 0;
async function loadUser(fb) {
  if (!fb) return null;
  // Role/profile come from Firestore user doc (no Cloud Functions/custom claims).
  let profile = null;
  try {
    const s = await getDoc(doc(db, "users", fb.uid));
    profile = s.exists() ? { id: s.id, ...s.data() } : null;
  } catch (e) {
    console.warn("Could not load user profile", e);
  }
  const role = profile?.role || null;
  const eventId = profile?.eventId || null;
  return { uid: fb.uid, email: fb.email, role, eventId, profile };
}
export function initAuth() {
  if (!isConfigured) return Promise.resolve();
  return new Promise(resolve => {
    let first = true;
    onAuthStateChanged(auth, async fb => {
      const my = ++seq;
      try { const u = await loadUser(fb); if (my === seq) store.user = u; } catch (e) { console.error(e); if (my === seq) store.user = null; }
      if (first) { first = false; resolve(); }
    });
  });
}
export async function refreshUser(fb = auth.currentUser) { const my = ++seq; const u = await loadUser(fb); if (my === seq) store.user = u; return u; }
export function homeFor(u) {
  if (!u) return "/login";
  if (u.role === "master") return "/master";
  if (u.role === "eventAdmin") return "/event-admin";
  if (u.role === "customer") return "/";
  if (u.role === "organizer") return ["PENDING","REJECTED", "SUSPENDED", "DISABLED", "DELETED"].includes(u.profile?.status) ? "/pending" : "/organizer";
  return "/";
}
export const hasPortal = u => !!u && ["master", "eventAdmin", "organizer"].includes(u.role);
function authError(e) {
  const c = String(e?.code || "");
  if (/invalid-credential|wrong-password|user-not-found/.test(c)) return "Incorrect email or password.";
  if (/email-already-in-use/.test(c)) return t("auth.emailUsed");
  if (/weak-password/.test(c)) return "Password is too weak. Use at least 8 characters.";
  if (/user-disabled/.test(c)) return t("auth.disabled");
  if (/too-many-requests/.test(c)) return "Too many attempts. Please wait a few minutes.";
  if (/network/.test(c)) return "Network problem. Check your connection.";
  return e?.message || "Authentication failed.";
}
export async function login(email, password, { roles } = {}) {
  requireBackend();
  try { await signInWithEmailAndPassword(auth, email, password); } catch (e) { throw new Error(authError(e)); }
  const u = await refreshUser();
  if (roles && !roles.includes(u?.role)) { try { await signOut(auth); } catch { /* ignore */ } store.user = null; throw new Error(t("auth.wrongPortal")); }
  return u;
}
export async function registerCustomer({ fullName, email, phone, password }) {
  requireBackend();
  const name = String(fullName || "").trim(), tel = String(phone || "").trim();
  if (name.length < 2) throw new Error(t("err.required"));
  if (tel.replace(/\D/g, "").length < 9) throw new Error(t("err.phone"));
  if (String(password || "").length < 8) throw new Error(t("ce.pwShort"));
  let cred;
  try { cred = await createUserWithEmailAndPassword(auth, String(email || "").trim(), String(password)); }
  catch (e) { throw new Error(authError(e)); }
  try {
    const now = serverTimestamp();
    await setDoc(doc(db, "users", cred.user.uid), { fullName: name, phone: tel, email: cred.user.email, role: "customer", status: "ACTIVE", createdAt: now, updatedAt: now });
  } catch (e) {
    try { await cred.user.delete(); } catch { /* ignore */ }
    try { await signOut(auth); } catch { /* ignore */ }
    throw e;
  }
  return refreshUser(cred.user);
}
export async function registerOrganizer({ fullName, email, phone, password }) {
  requireBackend();
  const name = String(fullName || "").trim();
  const tel = String(phone || "").trim();
  if (name.length < 2) throw new Error(t("err.required"));
  if (tel.length < 7) throw new Error(t("err.phone"));
  let cred;
  try { cred = await createUserWithEmailAndPassword(auth, String(email||"").trim(), String(password||"")); }
  catch (e) { throw new Error(authError(e)); }
  try {
    // Create organizer profile directly in Firestore (no Cloud Functions).
    // Use the Auth user returned by createUserWithEmailAndPassword() immediately:
    // store.user/onAuthStateChanged may not be ready yet during registration.
    await saveOrganizerProfile({
      uid: cred.user.uid,
      fullName: name,
      phone: tel,
      email: cred.user.email || String(email || "").trim(),
    });
  } catch (e) {
    // If profile write fails, remove the orphaned auth account so the user can retry.
    try { await cred.user.delete(); } catch {}
    try { await signOut(auth); } catch {}
    throw e;
  }
  return refreshUser(cred.user);
}

export async function registerEventAdmin({ fullName, email, password, inviteCode }) {
  requireBackend();
  const name = String(fullName || "").trim();
  if (name.length < 2) throw new Error(t("err.required"));
  if (String(password || "").length < 8) throw new Error("Password must be at least 8 characters.");
  let cred;
  try { cred = await createUserWithEmailAndPassword(auth, String(email||"").trim(), String(password||"")); }
  catch (e) { throw new Error(authError(e)); }
  try {
    const { ensureEventAdminProfile } = await import("./backend.js");
    await ensureEventAdminProfile({
      fullName: name,
      inviteCode,
      uid: cred.user.uid,
      email: cred.user.email || String(email || "").trim(),
    });
  } catch (e) {
    try { await cred.user.delete(); } catch {}
    try { await signOut(auth); } catch {}
    throw e;
  }
  return refreshUser(cred.user);
}
export async function logout() { if (auth) await signOut(auth); store.user = null; }
export async function sendReset(email) { requireBackend(); try { await sendPasswordResetEmail(auth, String(email||"").trim()); } catch (e) { throw new Error(authError(e)); } }
