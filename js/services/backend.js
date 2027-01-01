import { db, requireBackend, secondaryClient } from "../firebase/init.js";
import { store } from "../store.js";
import {
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, orderBy, limit,
  runTransaction, writeBatch, serverTimestamp, increment
} from "../firebase/sdk.js";
import { readCommission } from "./commissions.js";
import { siteExpired } from "../utils/site.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "../firebase/sdk.js";

const err = (msg) => Object.assign(new Error(msg), { code: "app/error" });
const need = (cond, msg) => { if (!cond) throw err(msg); };
const uid = () => { const id = store.user?.uid; need(id, "You must be signed in."); return id; };
const role = () => store.user?.role || null;
const isMaster = () => role() === "master";
const isOrganizer = () => role() === "organizer";
const isEventAdmin = () => role() === "eventAdmin";
const myEventId = () => store.user?.eventId || null;
const str = (v, max = 500) => String(v ?? "").trim().slice(0, max);
const required = (v, label, max = 500) => { const s = str(v, max); need(s, `${label} is required.`); return s; };
const digits = (v) => String(v || "").replace(/\D+/g, "");
const normalizePhone = (v) => {
  let d = digits(v);
  if (d.startsWith("0") && d.length === 10) d = "255" + d.slice(1);
  if (d.startsWith("255") && d.length === 12) return "+" + d;
  if (String(v||"").trim().startsWith("+") && d.length >= 9 && d.length <= 15) return "+" + d;
  if (d.length >= 9 && d.length <= 15) return "+" + d;
  throw err("Enter a valid phone number.");
};
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
const httpish = (u) => { const s = str(u, 1000); if (!s) return ""; try { const x = new URL(s); return (x.protocol === "https:" || x.protocol === "http:") ? x.href : ""; } catch { return ""; } };
const moneyInt = (v, label="Amount") => { const n = Number(v); need(Number.isFinite(n) && n > 0 && Number.isInteger(n), `${label} must be a whole number greater than 0.`); return n; };
const moneyNum = (v, label="Amount") => { const n = Number(v); need(Number.isFinite(n) && n >= 0, `${label} must be a valid number.`); return n; };
const intRange = (v, min, max, label) => { const n = Number(v); need(Number.isInteger(n) && n >= min && n <= max, `${label} must be between ${min} and ${max}.`); return n; };
const slugify = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "event";
const rid = (n=8) => Array.from(crypto.getRandomValues(new Uint8Array(Math.max(4,n)))).map(b => (b % 36).toString(36)).join("").toUpperCase().slice(0,n);
const token = (n=24) => { const chars='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; const a=crypto.getRandomValues(new Uint8Array(n)); return Array.from(a).map(x=>chars[x%chars.length]).join(''); };
const parseDateTime = (date, time) => { const d = new Date(`${date}T${time||"00:00"}:00`); need(!Number.isNaN(d.getTime()), "Invalid date/time."); return d; };
const addMinutes = (d, m) => new Date(d.getTime() + m*60000);
const ms = (v) => { if (!v) return 0; if (typeof v?.toMillis==='function') return v.toMillis(); if (typeof v?.seconds==='number') return v.seconds*1000; const d=new Date(v); return Number.isNaN(d.getTime())?0:d.getTime(); };

async function getSettingsDoc() {
  requireBackend();
  const s = await getDoc(doc(db, "platformSettings", "main"));
  return s.exists() ? { id: s.id, ...s.data() } : { activationFee: 0, paymentMethod: "", paymentNumber: "", accountHolder: "", paymentInstructions: "", whatsappNumber: "", bookingHoldMinutes: 30 };
}
function assertOrganizerActive() {
  need(isOrganizer(), "Organizer access required.");
  const status = store.user?.profile?.status;
  need(!["PENDING", "REJECTED", "SUSPENDED", "DISABLED", "DELETED"].includes(status), "Your organizer account is not active.");
}
async function logActivity(action, summary, meta = {}) {
  try { await addDoc(collection(db, "activityLogs"), { action, summary: str(summary, 500), meta, actorUid: store.user?.uid || null, actorRole: role(), createdAt: serverTimestamp() }); } catch (e) { console.warn("logActivity failed", e); }
}
async function getEventDoc(eventId) {
  const s = await getDoc(doc(db, "events", eventId)); need(s.exists(), "Event not found."); return { id: s.id, ...s.data() };
}
async function assertEventOwnerOrMaster(eventId) {
  const ev = await getEventDoc(eventId);
  if (isMaster()) return ev;
  need(isOrganizer() && ev.organizerId === uid(), "You do not have access to this event."); return ev;
}
async function assertEventStaff(eventId) {
  const ev = await getEventDoc(eventId);
  if (isMaster()) return ev;
  if (isOrganizer()) { need(ev.organizerId === uid(), "You do not have access to this event."); return ev; }
  if (isEventAdmin()) { need(myEventId() === eventId, "You do not have access to this event."); return ev; }
  throw err("Access denied.");
}

/* ---------------- Auth/profile ---------------- */
export async function saveOrganizerProfile({ uid: targetUid, fullName, phone, email }) {
  requireBackend();
  // Registration passes the UID/email returned by createUserWithEmailAndPassword()
  // directly, so the Firestore write never waits for store.user/auth.currentUser.
  const id = required(targetUid, "User account", 128);
  const ref = doc(db, "users", id);
  const snap = await getDoc(ref);
  const existing = snap.exists() ? snap.data() : {};

  // Never allow client to self-assign master/admin roles.
  if (existing.role === "master" || existing.role === "eventAdmin") {
    throw err("This account cannot be changed here.");
  }

  const profileEmail = str(email || existing.email || "", 120).toLowerCase();
  need(emailOk(profileEmail), "A valid email is required.");
  const base = {
    fullName: required(fullName, "Full name", 80),
    phone: normalizePhone(phone),
    email: profileEmail,
    updatedAt: serverTimestamp(),
  };

  if (!snap.exists()) {
    // Registration: single direct Firestore create (Auth UID as document id).
    await setDoc(ref, {
      ...base,
      role: "organizer",
      status: "APPROVED",
      createdAt: serverTimestamp(),
    });
  } else {
    // Existing organizer profile update: only allowed fields; role/status remain rule-protected.
    await setDoc(ref, base, { merge: true });
  }
  return { ok: true };
}

export async function ensureEventAdminProfile({ fullName, inviteCode, uid: targetUid, email }) {
  requireBackend();
  // Accept UID/email from registration flow (returned Auth user) to avoid store.user race.
  const id = required(targetUid || store.user?.uid, "User account", 128);
  const code = required(inviteCode, "Invite code", 120);
  const invRef = doc(db, "eventAdminInvites", code);
  const invSnap = await getDoc(invRef);
  need(invSnap.exists(), "Invite not found. Ask the organizer to resend the invite.");
  const inv = invSnap.data();
  need(inv.active !== false && !inv.usedAt, "This invite is no longer active.");
  const myEmail = str(email || store.user?.email || "", 120).toLowerCase();
  need(myEmail && str(inv.email,120).toLowerCase() === myEmail, "Sign in with the invited email address.");
  const ref = doc(db, "users", id);
  const snap = await getDoc(ref);
  const payload = {
    fullName: required(fullName || inv.fullName, "Full name", 80),
    email: myEmail,
    role: "eventAdmin",
    eventId: str(inv.eventId, 120),
    inviteCode: code,
    status: "ACTIVE",
    updatedAt: serverTimestamp(),
  };
  if (!snap.exists()) payload.createdAt = serverTimestamp();
  await setDoc(ref, payload, { merge: true });
  await setDoc(invRef, { acceptedByUid: id, acceptedAt: serverTimestamp(), active: false, usedAt: serverTimestamp() }, { merge: true });
  await logActivity("EVENT_ADMIN_ACCEPTED", `Event admin accepted invite for event ${payload.eventId}`, { eventId: payload.eventId });
  return { ok: true, eventId: payload.eventId };
}

/* ---------------- Master admin ---------------- */
export async function updatePlatformSettings(data) {
  requireBackend(); need(isMaster(), "Only Master Admin can update settings.");
  const { id: _id, ...current } = await getSettingsDoc();
  const next = { ...current };
  if ("activationFee" in data) next.activationFee = Math.round(moneyNum(data.activationFee, "Activation fee"));
  for (const k of ["paymentMethod","paymentNumber","accountHolder","paymentInstructions","whatsappNumber"]) if (k in data) next[k] = str(data[k], 300);
  if (next.whatsappNumber) next.whatsappNumber = digits(next.whatsappNumber);
  if ("bookingHoldMinutes" in data) next.bookingHoldMinutes = intRange(data.bookingHoldMinutes, 5, 240, "Booking hold minutes");
  if ("vendorCommissions" in data) {
    const m = data.vendorCommissions || {}, out = {};
    for (const k of ["invitation", "ticket"]) { const v = Number(m[k] ?? 0); need(Number.isFinite(v) && v >= 0 && v <= 50, "Commission must be between 0 and 50 percent."); out[k] = Math.round(v * 100) / 100; }
    next.vendorCommissions = out;
  }
  if ("vendorPayoutThreshold" in data) { const v = Number(data.vendorPayoutThreshold); need(Number.isInteger(v) && v >= 0 && v <= 1000, "Customer target must be a whole number from 0 to 1000."); next.vendorPayoutThreshold = v; }
  if ("vendorCommissionPct" in data) { const v = Number(data.vendorCommissionPct); need(Number.isFinite(v) && v >= 0 && v <= 50, "Commission must be between 0 and 50 percent."); next.vendorCommissionPct = Math.round(v * 100) / 100; }
  next.updatedAt = serverTimestamp(); next.updatedBy = uid();
  await setDoc(doc(db, "platformSettings", "main"), next, { merge: true });
  await logActivity("SETTINGS_UPDATED", "Platform settings updated");
  return { ok: true };
}

export async function setOrganizerStatus(targetUid, status) {
  requireBackend(); need(isMaster(), "Only Master Admin can manage organizers.");
  const allowed = ["PENDING","APPROVED","REJECTED","SUSPENDED","DISABLED","DELETED"];
  need(allowed.includes(status), "Invalid status.");
  const ref = doc(db, "users", targetUid); const snap = await getDoc(ref);
  need(snap.exists(), "Organizer not found."); const u = snap.data();
  need(u.role === "organizer", "Only organizer accounts can be updated here.");
  await updateDoc(ref, { status, updatedAt: serverTimestamp(), statusUpdatedAt: serverTimestamp(), statusUpdatedBy: uid() });
  // If disabling/suspending/deleting, also suspend their active events.
  if (["SUSPENDED","DISABLED","DELETED","REJECTED"].includes(status)) {
    const evs = await getDocs(query(collection(db, "events"), where("organizerId", "==", targetUid)));
    const batch = writeBatch(db);
    evs.forEach(d => { const ev=d.data(); if (["ACTIVE","PENDING_ACTIVATION","PENDING_VERIFICATION","ACTIVATION_REJECTED"].includes(ev.status)) batch.update(d.ref, { status: "SUSPENDED", updatedAt: serverTimestamp() }); });
    await batch.commit();
  }
  await logActivity("ORGANIZER_STATUS", `Organizer ${targetUid} set to ${status}`, { targetUid, status });
  return { ok: true };
}

export async function deleteOrganizerAccount(targetUid) {
  requireBackend(); need(isMaster(), "Only Master Admin can delete organizer accounts.");
  const ref = doc(db, "users", targetUid); const snap = await getDoc(ref);
  need(snap.exists(), "Organizer not found."); const u = snap.data();
  need(u.role === "organizer", "Only organizer accounts can be deleted here.");
  // Firestore-only app cannot delete Firebase Auth user without Admin SDK.
  await updateDoc(ref, { status: "DELETED", deletedAt: serverTimestamp(), deletedBy: uid(), updatedAt: serverTimestamp() });
  const evs = await getDocs(query(collection(db, "events"), where("organizerId", "==", targetUid)));
  const batch = writeBatch(db);
  evs.forEach(d => batch.update(d.ref, { status: "SUSPENDED", updatedAt: serverTimestamp() }));
  await batch.commit();
  await logActivity("ORGANIZER_DELETED", `Organizer ${targetUid} marked deleted (Auth account may remain)`, { targetUid });
  return { ok: true, warning: "Organizer data access was removed, but the Firebase Auth login record cannot be deleted from the browser without an admin backend." };
}

export async function setEventStatus(eventId, status) {
  requireBackend(); need(isMaster(), "Only Master Admin can change event status.");
  need(["ACTIVE","SUSPENDED","PENDING_ACTIVATION","ACTIVATION_REJECTED"].includes(status), "Invalid status.");
  await updateDoc(doc(db, "events", eventId), { status, updatedAt: serverTimestamp(), statusUpdatedBy: uid() });
  await logActivity("EVENT_STATUS", `Event ${eventId} set to ${status}`, { eventId, status });
  return { ok: true };
}

/* ---------------- Event types ---------------- */
export async function createEventType(name) {
  requireBackend(); assertOrganizerActive();
  const clean = required(name, "Event type name", 40);
  need(clean.length >= 2, "Event type name is too short.");
  const id = slugify(clean).slice(0, 40);
  const ref = doc(db, "eventTypes", id);
  const snap = await getDoc(ref);
  if (snap.exists()) return { id, name: snap.data().name || clean };
  await setDoc(ref, { name: clean, createdBy: uid(), createdAt: serverTimestamp() });
  return { id, name: clean };
}


/* ---------------- Events ---------------- */
function normalizeCategory(c, i) {
  const name = required(c?.name, `Ticket ${i+1} name`, 60);
  const price = moneyInt(c?.price, `Ticket ${i+1} price`);
  const quantity = intRange(c?.quantity, 1, 100000, `Ticket ${i+1} quantity`);
  const maxPerCustomer = intRange(c?.maxPerCustomer ?? 10, 1, 20, `Ticket ${i+1} max per customer`);
  const salesStart = str(c?.salesStart, 40);
  return { name, description: str(c?.description, 200), price, quantity, sold: 0, reserved: 0, maxPerCustomer, salesStart: salesStart || null, salesEnd: null, order: i, active: true };
}

async function prepareEventAdminAccount(email, password) {
  const { auth: sa, db: sdb } = secondaryClient();
  let cred;
  try { cred = await createUserWithEmailAndPassword(sa, email, password); }
  catch (e) {
    if (e?.code !== "auth/email-already-in-use") throw new Error(e?.code === "auth/weak-password" ? "Event admin password is too weak." : (e?.message || "Could not create the event admin account."));
    try { cred = await signInWithEmailAndPassword(sa, email, password); }
    catch { throw new Error("This email already has an account with a different password. Use another email for the event admin."); }
    const existing = await getDoc(doc(sdb, "users", cred.user.uid));
    if (existing.exists()) { await signOut(sa); throw new Error("This email is already registered on LITE. Use another email for the event admin."); }
  }
  return { uid: cred.user.uid };
}

async function finishEventAdminAccount(prov, { fullName, email, eventId, inviteCode }) {
  const { auth: sa, db: sdb } = secondaryClient();
  try {
    await setDoc(doc(sdb, "users", prov.uid), { fullName, email, role: "eventAdmin", eventId, inviteCode, status: "ACTIVE", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    await setDoc(doc(sdb, "eventAdminInvites", inviteCode), { acceptedByUid: prov.uid, acceptedAt: serverTimestamp(), active: false, usedAt: serverTimestamp() }, { merge: true });
  } finally { await signOut(sa).catch(() => {}); }
}

export async function createTicketEvent(payload) {
  requireBackend(); assertOrganizerActive();
  const ev = payload?.event || {}; const catsIn = Array.isArray(payload?.categories) ? payload.categories : [];
  const payment = payload?.payment || {}; const admin = payload?.eventAdmin || {};
  need(catsIn.length >= 1 && catsIn.length <= 20, "Add at least one ticket category (max 20).");
  const name = required(ev.name, "Event name", 120);
  const description = required(ev.description, "Description", 4000);
  const category = required(ev.category, "Event type", 60);
  const currency = str(ev.currency || "TZS", 10).toUpperCase() || "TZS";
  const date = required(ev.date, "Date", 20);
  const startTime = required(ev.startTime, "Start time", 20);
  const endTime = required(ev.endTime, "End time", 20);
  const startAt = parseDateTime(date, startTime);
  let endAt = parseDateTime(date, endTime); if (endAt <= startAt) endAt = new Date(endAt.getTime() + 86400000);
  need(endAt.getTime() > Date.now(), "The event must end in the future.");
  const venueName = required(ev.venueName, "Venue", 120);
  const location = required(ev.location, "Location", 120);
  const mapsUrl = httpish(ev.mapsUrl);
  const posterUrl = httpish(ev.posterUrl);
  const gallery = Array.isArray(ev.gallery) ? ev.gallery.map(httpish).filter(Boolean).slice(0, 8) : [];
  const cats = catsIn.map(normalizeCategory);
  const names = new Set();
  for (const c of cats) { const k = c.name.toLowerCase(); need(!names.has(k), `Duplicate ticket category: ${c.name}`); names.add(k); c.salesEnd = startAt.toISOString(); if (c.salesStart) need(new Date(c.salesStart) < startAt, `Sales must start before the event starts (${c.name}).`); }
  // payment details (manual mobile money)
  const pay = { method: required(payment.method, "Payment method", 60), number: required(payment.number, "Payment number", 40), holderName: required(payment.holderName, "Account holder name", 80), instructions: str(payment.instructions, 500), whatsapp: digits(payment.whatsapp || "") };
  // event admin invite
  const adminName = required(admin.fullName, "Event admin name", 80);
  const adminEmail = str(admin.email, 120).toLowerCase(); need(emailOk(adminEmail), "Enter a valid event admin email.");
  need(adminEmail !== str(store.user?.email||'',120).toLowerCase(), "Event admin email must be different from organizer email.");
  const adminPassword = String(admin.password || "");
  need(adminPassword.length >= 8, "Event admin password must be at least 8 characters.");
  const prov = await prepareEventAdminAccount(adminEmail, adminPassword);

  const settings = await getSettingsDoc();
  const activationFee = Number(settings.activationFee || 0);
  const eventId = doc(collection(db, "events")).id;
  const base = slugify(name);
  let slug = base; let n = 1;
  // ensure slug unique
  while ((await getDoc(doc(db, "eventSlugs", slug))).exists()) { n += 1; slug = `${base}-${n}`; if (n > 50) { slug = `${base}-${rid(4).toLowerCase()}`; break; } }
  const nowTs = serverTimestamp();
  const eventDoc = {
    name, description, category, currency, date, startTime, endTime,
    startAt: startAt.toISOString(), endAt: endAt.toISOString(), expiresAt: new Date(endAt.getTime() + 2 * 86400000),
    venueName, location, mapsUrl, posterUrl, gallery,
    slug, organizerId: uid(), organizerName: str(store.user?.profile?.fullName || store.user?.email || "Organizer", 80),
    status: activationFee > 0 ? "PENDING_ACTIVATION" : "ACTIVE",
    salesPaused: false, createdAt: nowTs, updatedAt: nowTs,
    ...(payload?.vendorId && payload?.vendorBookingId ? { vendorId: str(payload.vendorId, 40), vendorBookingId: str(payload.vendorBookingId, 40) } : {}),
    ticketCount: cats.length, adminEmail, accentColor: /^#[0-9A-Fa-f]{6}$/.test(ev.accentColor || '') ? ev.accentColor : '#2563EB',
  };
  const batch = writeBatch(db);
  batch.set(doc(db, "events", eventId), eventDoc);
  batch.set(doc(db, "eventSlugs", slug), { eventId, organizerId: uid(), createdAt: nowTs });
  cats.forEach((c, i) => batch.set(doc(db, "events", eventId, "ticketCategories", `cat_${i+1}_${rid(4)}`), { ...c, createdAt: nowTs, updatedAt: nowTs }));
  batch.set(doc(db, "events", eventId, "private", "payment"), { ...pay, updatedAt: nowTs, updatedBy: uid() });
  const inviteCode = rid(10);
  batch.set(doc(db, "eventAdminInvites", inviteCode), { eventId, email: adminEmail, fullName: adminName, organizerId: uid(), active: true, createdAt: nowTs });
  batch.set(doc(db, "events", eventId, "private", "admin"), { fullName: adminName, email: adminEmail, inviteCode, status: "INVITED", updatedAt: nowTs });
  await batch.commit();
  await logActivity("EVENT_CREATED", `Event created: ${name}`, { eventId, slug });
  const setupLink = `${location.origin}${location.pathname}#/event-admin/login?invite=${encodeURIComponent(inviteCode)}&email=${encodeURIComponent(adminEmail)}`;
  let provisioned = false;
  try { await finishEventAdminAccount(prov, { fullName: adminName, email: adminEmail, eventId, inviteCode }); provisioned = true; } catch (e) { console.warn("LITE: event admin provisioning incomplete", e); }
  return { eventId, slug, setupLink, provisioned, loginUrl: `${location.origin}${location.pathname}#/event-admin/login` };
}

export async function updateEventDetails({ eventId, event, payment }) {
  requireBackend(); const ev = await assertEventOwnerOrMaster(eventId);
  const patch = {};
  if (event) {
    if ("name" in event) patch.name = required(event.name, "Event name", 120);
    if ("description" in event) patch.description = required(event.description, "Description", 4000);
    if ("posterUrl" in event) patch.posterUrl = httpish(event.posterUrl);
    if ("gallery" in event && Array.isArray(event.gallery)) patch.gallery = event.gallery.map(httpish).filter(Boolean).slice(0,8);
    if (!isMaster()) need(!["date", "startTime", "endTime"].some(k => k in event && String(event[k] ?? "") !== String(ev[k] ?? "")), "The event date and time cannot be changed after the website is created.");
    if (isMaster()) {
      if ("date" in event) patch.date = required(event.date, "Date", 20);
      if ("startTime" in event) patch.startTime = required(event.startTime, "Start time", 20);
      if ("endTime" in event) patch.endTime = required(event.endTime, "End time", 20);
    }
    if ("venueName" in event) patch.venueName = required(event.venueName, "Venue", 120);
    if ("location" in event) patch.location = required(event.location, "Location", 120);
    if ("mapsUrl" in event) patch.mapsUrl = httpish(event.mapsUrl);
    else if (("location" in event) || ("venueName" in event)) patch.mapsUrl = "";
    if (("date" in event) || ("startTime" in event) || ("endTime" in event)) {
      const startAt = parseDateTime(patch.date || ev.date, patch.startTime || ev.startTime);
      let endAt = parseDateTime(patch.date || ev.date, patch.endTime || ev.endTime); if (endAt <= startAt) endAt = new Date(endAt.getTime()+86400000);
      patch.startAt = startAt.toISOString(); patch.endAt = endAt.toISOString(); patch.expiresAt = new Date(endAt.getTime() + 2 * 86400000);
    }
  }
  if (Object.keys(patch).length) { patch.updatedAt = serverTimestamp(); await updateDoc(doc(db, "events", eventId), patch); }
  if (payment) {
    const pay = {};
    if ("method" in payment) pay.method = required(payment.method, "Payment method", 60);
    if ("number" in payment) pay.number = required(payment.number, "Payment number", 40);
    if ("holderName" in payment) pay.holderName = required(payment.holderName, "Account holder name", 80);
    if ("instructions" in payment) pay.instructions = str(payment.instructions, 500);
    if ("whatsapp" in payment) pay.whatsapp = digits(payment.whatsapp || "");
    pay.updatedAt = serverTimestamp(); pay.updatedBy = uid();
    await setDoc(doc(db, "events", eventId, "private", "payment"), pay, { merge: true });
  }
  await logActivity("EVENT_UPDATED", `Event updated: ${ev.name}`, { eventId });
  return { ok: true };
}

export async function updateSalesStart({ eventId, items }) {
  requireBackend(); const ev = await assertEventOwnerOrMaster(eventId);
  need(!siteExpired(ev), "This website has been suspended.");
  const end = ev.startAt ? new Date(ev.startAt) : null;
  for (const it of Array.isArray(items) ? items : []) {
    const id = required(it?.id, "Ticket", 120); const v = str(it?.salesStart, 40);
    if (v) { const d = new Date(v); need(!isNaN(d), "Invalid date."); need(!end || d < end, "Sales must start before the event starts."); }
    await updateDoc(doc(db, "events", eventId, "ticketCategories", id), { salesStart: v || null, salesEnd: ev.startAt || null, updatedAt: serverTimestamp() });
  }
  await logActivity("SALES_START_UPDATED", `Sales start updated for ${ev.name}`, { eventId });
  return { ok: true };
}

export async function setSalesPaused({ eventId, paused }) {
  requireBackend(); const ev = await assertEventStaff(eventId);
  need(ev.status === "ACTIVE" || isMaster(), "Event must be active.");
  if (isEventAdmin()) need(myEventId() === eventId, "Access denied.");
  await updateDoc(doc(db, "events", eventId), { salesPaused: !!paused, updatedAt: serverTimestamp() });
  await logActivity(paused ? "SALES_PAUSED" : "SALES_RESUMED", `${paused ? 'Paused' : 'Resumed'} sales for ${ev.name}`, { eventId });
  return { ok: true };
}

export async function getEventAdminSetupLink({ eventId }) {
  requireBackend(); const ev = await assertEventOwnerOrMaster(eventId);
  const a = await getDoc(doc(db, "events", eventId, "private", "admin"));
  need(a.exists(), "Event admin record not found.");
  const d = a.data();
  need(d.inviteCode, "Invite code not found.");
  const link = `${location.origin}${location.pathname}#/event-admin/login?invite=${encodeURIComponent(d.inviteCode)}&email=${encodeURIComponent(d.email||'')}`;
  return { link, email: d.email || '', fullName: d.fullName || '' };
}


/* ---------------- Bookings (manual mobile money) ---------------- */
function bookingRef() { return `LTE-${rid(8)}`; }
function ticketCode() { return `T-${rid(10)}`; }
function qrPayload(eventId, ticketId, code) { return `LITE1|${eventId}|${ticketId}|${code}`; }
function parseQrPayload(qr) {
  const raw = String(qr || '').trim();
  const parts = raw.split('|');
  if (parts.length === 4 && parts[0] === 'LITE1') return { eventId: parts[1], ticketId: parts[2], code: parts[3] };
  return null;
}

export async function createBooking({ slug, categoryId, quantity, customerName, phone, email }) {
  requireBackend(); need(store.user?.role === "customer", "Sign in to your ticket account first.");
  const slugId = required(slug, "Event", 80);
  const catId = required(categoryId, "Category", 120);
  const qty = intRange(quantity, 1, 20, "Quantity");
  const name = required(customerName, "Full name", 80);
  const phoneNorm = normalizePhone(phone);
  const em = str(email, 120).toLowerCase(); if (em) need(emailOk(em), "Enter a valid email address.");

  const slugSnap = await getDoc(doc(db, "eventSlugs", slugId)); need(slugSnap.exists(), "Event not found.");
  const eventId = slugSnap.data().eventId;
  const settings = await getSettingsDoc();
  const holdMin = Number(settings.bookingHoldMinutes || 30);

  let out = null;
  await runTransaction(db, async (tx) => {
    const evRef = doc(db, "events", eventId);
    const catRef = doc(db, "events", eventId, "ticketCategories", catId);
    const [evSnap, catSnap] = await Promise.all([tx.get(evRef), tx.get(catRef)]);
    need(evSnap.exists(), "Event not found.");
    need(catSnap.exists(), "Ticket category not found.");
    const ev = evSnap.data(); const cat = catSnap.data();
    need(ev.status === "ACTIVE" && !ev.salesPaused && !siteExpired(ev), "Ticket sales are not available for this event.");
    need(!ev.startAt || Date.now() < new Date(ev.startAt).getTime(), "Ticket sales are closed: the event has started.");
    const nowD = new Date();
    if (cat.salesStart) need(nowD >= new Date(cat.salesStart), "Ticket sales have not started for this category.");
    if (cat.salesEnd) need(nowD <= new Date(cat.salesEnd), "Ticket sales have ended for this category.");
    const maxPer = Math.min(20, Number(cat.maxPerCustomer || 10));
    need(qty <= maxPer, `You can book up to ${maxPer} tickets for this category.`);
    const available = Number(cat.quantity || 0) - Number(cat.sold || 0) - Number(cat.reserved || 0);
    need(available >= qty, "Not enough tickets available.");
    const ref = bookingRef();
    const bkRef = doc(db, "events", eventId, "bookings", ref);
    const total = Number(cat.price || 0) * qty;
    const expiresAt = addMinutes(new Date(), holdMin).toISOString();
    tx.set(bkRef, {
      id: ref, reference: ref, eventId, slug: slugId,
      eventName: ev.name, organizerId: ev.organizerId,
      categoryId: catId, categoryName: cat.name,
      quantity: qty, unitPrice: Number(cat.price || 0), total, currency: ev.currency || "TZS",
      customerUid: uid(), customerName: name, phone: phoneNorm, email: em || "",
      status: "PENDING_PAYMENT",
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      expiresAt, holdMinutes: holdMin,
      payment: { method: "manual_mobile_money", submittedAt: null }
    });
    tx.update(catRef, { reserved: increment(qty), updatedAt: serverTimestamp() });
    out = { reference: ref, eventId, status: "PENDING_PAYMENT", expiresAt, total, currency: ev.currency || "TZS" };
  });
  return out;
}

async function eventIdFromSlug(slug) {
  const snap = await getDoc(doc(db, "eventSlugs", required(slug, "Event", 80)));
  need(snap.exists(), "Event not found.");
  return snap.data().eventId;
}

export async function submitPaymentConfirmation({ slug, reference, smsText }) {
  requireBackend(); need(store.user?.role === "customer", "Sign in to your ticket account first.");
  const ref = required(reference, "Reference", 40).toUpperCase();
  const text = required(smsText, "Payment confirmation text", 2000);
  need(text.length >= 15, "Paste the full payment confirmation message.");
  const eventId = await eventIdFromSlug(slug);
  let expired = false;
  await runTransaction(db, async (tx) => {
    const bkRef = doc(db, "events", eventId, "bookings", ref);
    const bkSnap = await tx.get(bkRef); need(bkSnap.exists(), "Booking not found.");
    const b = bkSnap.data();
    need(b.customerUid === uid(), "Booking not found.");
    need(["PENDING_PAYMENT","PENDING_VERIFICATION"].includes(b.status), "This booking cannot accept a payment confirmation now.");
    if (b.status === "PENDING_PAYMENT" && b.expiresAt && new Date(b.expiresAt).getTime() < Date.now()) {
      const catRef = doc(db, "events", eventId, "ticketCategories", b.categoryId);
      tx.update(bkRef, { status: "EXPIRED", updatedAt: serverTimestamp(), expiredAt: serverTimestamp() });
      tx.update(catRef, { reserved: increment(-Number(b.quantity||0)), updatedAt: serverTimestamp() });
      expired = true;
      return;
    }
    tx.update(bkRef, { status: "PENDING_VERIFICATION", smsText: text, smsSubmittedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  if (expired) throw err("This booking has expired. Please book again.");
  await logActivity("BOOKING_SMS_SUBMITTED", `Payment confirmation submitted for ${ref}`, { reference: ref, eventId });
  return { ok: true };
}

export async function cancelBooking({ slug, reference }) {
  requireBackend(); need(store.user?.role === "customer", "Sign in to your ticket account first.");
  const ref = required(reference, "Reference", 40).toUpperCase();
  const eventId = await eventIdFromSlug(slug);
  await runTransaction(db, async (tx) => {
    const bkRef = doc(db, "events", eventId, "bookings", ref);
    const snap = await tx.get(bkRef); need(snap.exists(), "Booking not found.");
    const b = snap.data(); need(b.customerUid === uid(), "Booking not found.");
    need(["PENDING_PAYMENT", "PENDING_VERIFICATION"].includes(b.status), "Only an order that is not yet approved can be cancelled. Contact the organizer for paid tickets.");
    tx.update(bkRef, { status: "CANCELLED", updatedAt: serverTimestamp() });
    tx.update(doc(db, "events", eventId, "ticketCategories", b.categoryId), { reserved: increment(-Number(b.quantity || 0)), updatedAt: serverTimestamp() });
  });
  await logActivity("BOOKING_CANCELLED", `Booking cancelled ${ref}`, { reference: ref, eventId });
  return { ok: true };
}

async function eventForCustomer(eventId, b) {
  let ev = { id: eventId, name: b.eventName, currency: b.currency || "TZS", slug: b.slug || "" };
  try { const s = await getDoc(doc(db, "events", eventId)); if (s.exists()) ev = { id: s.id, ...s.data() }; } catch { /* event may be closed */ }
  return ev;
}

async function releaseExpiredHold(eventId, b) {
  if (b.status !== "PENDING_PAYMENT" || !b.expiresAt || new Date(b.expiresAt).getTime() >= Date.now()) return b;
  try {
    await runTransaction(db, async (tx) => {
      const bkRef = doc(db, "events", eventId, "bookings", b.id);
      const snap = await tx.get(bkRef);
      if (!snap.exists() || snap.data().status !== "PENDING_PAYMENT") return;
      tx.update(bkRef, { status: "EXPIRED", updatedAt: serverTimestamp(), expiredAt: serverTimestamp() });
      tx.update(doc(db, "events", eventId, "ticketCategories", b.categoryId), { reserved: increment(-Number(b.quantity || 0)), updatedAt: serverTimestamp() });
    });
    return { ...b, status: "EXPIRED" };
  } catch { return b; }
}

export async function listMyBookings({ slug }) {
  requireBackend(); need(store.user?.role === "customer", "Sign in to your ticket account first.");
  const eventId = await eventIdFromSlug(slug);
  const snap = await getDocs(query(collection(db, "events", eventId, "bookings"), where("customerUid", "==", uid())));
  let list = snap.docs.map(d => { const b = { id: d.id, ...d.data() }; delete b.smsText; return b; });
  list = await Promise.all(list.map(b => releaseExpiredHold(eventId, b)));
  list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  return { bookings: list };
}

export async function lookupBooking({ slug, reference }) {
  requireBackend(); need(store.user?.role === "customer", "Sign in to your ticket account first.");
  const ref = required(reference, "Reference", 40).toUpperCase();
  const eventId = await eventIdFromSlug(slug);
  const bkSnap = await getDoc(doc(db, "events", eventId, "bookings", ref));
  need(bkSnap.exists(), "Booking not found.");
  let b = { id: bkSnap.id, ...bkSnap.data() };
  need(b.customerUid === uid(), "Booking not found.");
  b = await releaseExpiredHold(eventId, b);
  const ev = await eventForCustomer(eventId, b);
  let payment = {};
  if (b.status === "PENDING_PAYMENT" || b.status === "PENDING_VERIFICATION") { try { const p = await getDoc(doc(db, "events", eventId, "private", "payment")); if (p.exists()) payment = p.data(); } catch { /* ignore */ } }
  const tickets = b.status === "APPROVED" && Array.isArray(b.issuedTickets) ? b.issuedTickets : [];
  const safeBooking = { ...b }; delete safeBooking.smsText;
  return { booking: safeBooking, event: { id: ev.id, name: ev.name, slug: ev.slug, currency: ev.currency || b.currency || "TZS", venueName: ev.venueName, location: ev.location, startAt: ev.startAt, startTime: ev.startTime, endTime: ev.endTime, endAt: ev.endAt, posterUrl: ev.posterUrl, accentColor: ev.accentColor, organizerId: ev.organizerId }, payment: { method: payment.method || "", number: payment.number || "", holderName: payment.holderName || "", instructions: payment.instructions || "", whatsapp: payment.whatsapp || "" }, tickets };
}

export async function deleteEventWebsite({ eventId }) {
  requireBackend(); const ev = await assertEventOwnerOrMaster(eventId);
  need(isMaster() || siteExpired(ev), "A website can only be deleted after it has been suspended (2 days after the event).");
  const base = ["events", eventId];
  for (const sub of ["ticketCategories", "private", "bookings", "tickets"]) {
    const snap = await getDocs(collection(db, ...base, sub));
    for (let i = 0; i < snap.docs.length; i += 400) { const b = writeBatch(db); snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
  }
  const inv = await getDocs(query(collection(db, "eventAdminInvites"), where("eventId", "==", eventId)));
  const b = writeBatch(db); inv.docs.forEach(d => b.delete(d.ref)); if (ev.slug) b.delete(doc(db, "eventSlugs", ev.slug)); await b.commit();
  await deleteDoc(doc(db, "events", eventId));
  await logActivity("EVENT_DELETED", `Website deleted: ${ev.name}`, { eventId });
  return { ok: true };
}

/* ---------------- Booking review / tickets / scanner ---------------- */
export async function reviewBooking({ eventId, bookingId, decision, note }) {
  requireBackend(); const ev = await assertEventStaff(eventId);
  need(["APPROVE","REJECT"].includes(decision), "Invalid decision.");
  const ref = required(bookingId, "Booking");
  const reason = str(note, 500);
  if (decision === "REJECT") need(reason, "Rejection reason is required.");

  await runTransaction(db, async (tx) => {
    const bkRef = doc(db, "events", eventId, "bookings", ref);
    const catRefName = (b) => doc(db, "events", eventId, "ticketCategories", b.categoryId);
    const bkSnap = await tx.get(bkRef); need(bkSnap.exists(), "Booking not found.");
    const b = bkSnap.data();
    need(b.status === "PENDING_VERIFICATION", "Only pending verification bookings can be reviewed.");
    if (decision === "REJECT") {
      tx.update(bkRef, { status: "REJECTED", reviewNote: reason, reviewedAt: serverTimestamp(), reviewedBy: uid(), updatedAt: serverTimestamp() });
      tx.update(catRefName(b), { reserved: increment(-Number(b.quantity||0)), updatedAt: serverTimestamp() });
      return;
    }
    // approve: re-check capacity
    const catRef = catRefName(b);
    const catSnap = await tx.get(catRef); need(catSnap.exists(), "Ticket category not found.");
    const cat = catSnap.data();
    const available = Number(cat.quantity||0) - Number(cat.sold||0) - Math.max(0, Number(cat.reserved||0) - Number(b.quantity||0));
    need(available >= Number(b.quantity||0), "Not enough tickets available to approve this booking.");
    // create tickets
    const issuedTickets = [];
    for (let i=0;i<Number(b.quantity||0);i++) {
      const ticketId = doc(collection(db, "events", eventId, "tickets")).id;
      const code = ticketCode();
      const qr = qrPayload(eventId, ticketId, code);
      const t = {
        eventId, bookingId: ref, ticketId, ticketCode: code,
        qr,
        categoryId: b.categoryId, categoryName: b.categoryName,
        customerName: b.customerName, phone: b.phone,
        status: "ISSUED", checkedInAt: null, checkedInBy: null,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp()
      };
      tx.set(doc(db, "events", eventId, "tickets", ticketId), t);
      issuedTickets.push({ ticketId, ticketCode: code, qr, categoryName: b.categoryName, customerName: b.customerName, status: 'ISSUED' });
    }
    tx.update(catRef, { reserved: increment(-Number(b.quantity||0)), sold: increment(Number(b.quantity||0)), updatedAt: serverTimestamp() });
    tx.update(bkRef, { status: "APPROVED", reviewedAt: serverTimestamp(), reviewedBy: uid(), reviewNote: reason || "", updatedAt: serverTimestamp(), issuedTickets });
  });
  await logActivity(decision === 'APPROVE' ? 'BOOKING_APPROVED' : 'BOOKING_REJECTED', `${decision==='APPROVE'?'Approved':'Rejected'} booking ${ref}`, { eventId, bookingId: ref });
  return { ok: true };
}

export async function checkInTicket({ qr }) {
  requireBackend();
  const parsed = parseQrPayload(qr);
  need(parsed, "Invalid ticket code.");
  const { eventId, ticketId, code } = parsed;
  const ev = await assertEventStaff(eventId);
  let result = { result: 'INVALID' };
  await runTransaction(db, async (tx) => {
    const tRef = doc(db, "events", eventId, "tickets", ticketId);
    const tSnap = await tx.get(tRef);
    if (!tSnap.exists()) { result = { result: 'INVALID' }; return; }
    const t = tSnap.data();
    if (t.ticketCode !== code || t.eventId !== eventId) { result = { result: 'INVALID' }; return; }
    // wrong event for this admin
    if (isEventAdmin() && myEventId() !== eventId) { result = { result: 'WRONG_EVENT', ticket: { ticketCode: t.ticketCode } }; return; }
    if (t.status === 'CHECKED_IN') { result = { result: 'ALREADY_USED', ticket: { ticketCode: t.ticketCode, customerName: t.customerName, categoryName: t.categoryName, checkedInAt: t.checkedInAt } }; return; }
    if (t.status !== 'ISSUED') { result = { result: 'INVALID' }; return; }
    tx.update(tRef, { status: 'CHECKED_IN', checkedInAt: serverTimestamp(), checkedInBy: uid(), updatedAt: serverTimestamp() });
    result = { result: 'VALID', ticket: { ticketCode: t.ticketCode, customerName: t.customerName, categoryName: t.categoryName, checkedInAt: new Date().toISOString() } };
  });
  return result;
}

/* ---------------- Activation (manual, separate from attendee payments) ---------------- */
export async function submitActivationPayment({ eventId, smsText }) {
  requireBackend(); const ev = await assertEventOwnerOrMaster(eventId);
  need(isOrganizer() || isMaster(), "Organizer access required.");
  need(["PENDING_ACTIVATION","ACTIVATION_REJECTED","SUSPENDED"].includes(ev.status) || ev.status === "DRAFT", "This event cannot submit activation payment now.");
  const settings = await getSettingsDoc();
  const amount = Number(settings.activationFee || 0);
  need(amount > 0, "Activation fee is not configured yet. Contact the platform admin.");
  const text = required(smsText, "Payment confirmation text", 2000); need(text.length >= 15, "Paste the full payment confirmation message.");
  const ref = `ACT-${rid(8)}`;
  const payRef = doc(collection(db, "activationPayments"));
  await runTransaction(db, async (tx) => {
    const evRef = doc(db, "events", eventId); const evSnap = await tx.get(evRef); need(evSnap.exists(), "Event not found.");
    const e = evSnap.data(); need(!isOrganizer() || e.organizerId === uid() || isMaster(), "Access denied.");
    tx.set(payRef, {
      eventId, eventName: e.name, organizerId: e.organizerId, organizerName: e.organizerName || '',
      reference: ref, amount, currency: e.currency || 'TZS', smsText: text,
      status: 'PENDING_VERIFICATION', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      paymentTo: { method: settings.paymentMethod || '', number: settings.paymentNumber || '', holderName: settings.accountHolder || '' }
    });
    tx.update(evRef, { status: 'PENDING_VERIFICATION', activationPaymentId: payRef.id, updatedAt: serverTimestamp() });
  });
  await logActivity('ACTIVATION_SUBMITTED', `Activation payment submitted for ${ev.name}`, { eventId, paymentId: payRef.id });
  return { ok: true, paymentId: payRef.id, reference: ref };
}

export async function reviewActivationPayment({ paymentId, decision, note }) {
  requireBackend(); need(isMaster(), "Only Master Admin can review activation payments.");
  need(["APPROVE","REJECT"].includes(decision), "Invalid decision.");
  const reason = str(note, 500); if (decision === 'REJECT') need(reason, 'Rejection reason is required.');
  const payRef = doc(db, "activationPayments", required(paymentId, "Payment"));
  await runTransaction(db, async (tx) => {
    const paySnap = await tx.get(payRef); need(paySnap.exists(), "Activation payment not found.");
    const p = paySnap.data(); need(p.status === 'PENDING_VERIFICATION', 'This activation payment is not pending review.');
    const evRef = doc(db, "events", p.eventId); const evSnap = await tx.get(evRef); need(evSnap.exists(), 'Event not found.');
    const evd = evSnap.data();
    const comm = decision === 'APPROVE' ? await readCommission(tx, { system: 'ticket', paymentId, vendorId: evd.vendorId, bookingId: evd.vendorBookingId, clientUid: p.organizerId, clientName: p.organizerName, refId: p.eventId, refTitle: p.eventName, baseAmount: p.amount, currency: p.currency }) : null;
    tx.update(payRef, { status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', reviewNote: reason || '', reviewedBy: uid(), reviewedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    tx.update(evRef, { status: decision === 'APPROVE' ? 'ACTIVE' : 'ACTIVATION_REJECTED', updatedAt: serverTimestamp(), activatedAt: decision === 'APPROVE' ? serverTimestamp() : null });
    if (comm) tx.set(comm.ref, comm.data);
  });
  await logActivity(decision==='APPROVE'?'ACTIVATION_APPROVED':'ACTIVATION_REJECTED', `${decision==='APPROVE'?'Approved':'Rejected'} activation payment ${paymentId}`, { paymentId });
  return { ok: true };
}

/* ---------------- Compatibility dispatcher (replaces Cloud Functions call()) ---------------- */
export async function call(name, data = {}) {
  const fns = {
    createOrganizerProfile: () => saveOrganizerProfile({ ...data, uid: data.uid || store.user?.uid, email: data.email || store.user?.email }),
    updatePlatformSettings: () => updatePlatformSettings(data),
    createEventType: () => createEventType(data.name),
    createTicketEvent: () => createTicketEvent(data),
    updateEventDetails: () => updateEventDetails(data),
    setSalesPaused: () => setSalesPaused(data),
    getEventAdminSetupLink: () => getEventAdminSetupLink(data),
    createBooking: () => createBooking(data),
    submitPaymentConfirmation: () => submitPaymentConfirmation(data),
    lookupBooking: () => lookupBooking(data),
    listMyBookings: () => listMyBookings(data),
    cancelBooking: () => cancelBooking(data),
    deleteEventWebsite: () => deleteEventWebsite(data),
    updateSalesStart: () => updateSalesStart(data),
    reviewBooking: () => reviewBooking(data),
    checkInTicket: () => checkInTicket(data),
    submitActivationPayment: () => submitActivationPayment(data),
    reviewActivationPayment: () => reviewActivationPayment(data),
    setOrganizerStatus: () => setOrganizerStatus(data.uid, data.status),
    deleteOrganizerAccount: () => deleteOrganizerAccount(data.uid),
    setEventStatus: () => setEventStatus(data.eventId, data.status),
    ensureEventAdminProfile: () => ensureEventAdminProfile(data),
  };
  const fn = fns[name];
  if (!fn) throw err(`Unsupported action: ${name}`);
  return await fn();
}

