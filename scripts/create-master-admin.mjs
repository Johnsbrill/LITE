// Creates (or resets) the single Master Admin account. Run ONCE from your own computer.
// Uses a service-account key that stays on your machine (never inside the website). See README step 7.
import admin from 'firebase-admin';

const { MASTER_EMAIL: email, MASTER_PASSWORD: password, FIREBASE_PROJECT_ID: projectId } = process.env;
if (!email || !password || !projectId) { console.error('Set MASTER_EMAIL, MASTER_PASSWORD and FIREBASE_PROJECT_ID first (see README).'); process.exit(1); }
if (password.length < 10) { console.error('Use a password of at least 10 characters.'); process.exit(1); }

admin.initializeApp({ projectId }); // credentials come from GOOGLE_APPLICATION_CREDENTIALS (or emulator env vars)
const auth = admin.auth(), db = admin.firestore();

let user;
try {
  user = await auth.getUserByEmail(email);
  const profile = await db.doc(`users/${user.uid}`).get();
  if (profile.exists && profile.data().role !== 'master') { console.error('This email already belongs to an organizer. Use a different email for the Master Admin.'); process.exit(1); }
  // Overwrite the password so nobody who pre-registered this email can keep access.
  user = await auth.updateUser(user.uid, { password, emailVerified: true, disabled: false });
  console.log('Existing account found: password reset and promoted.');
} catch (e) {
  if (e.code !== 'auth/user-not-found') throw e;
  user = await auth.createUser({ email, password, emailVerified: true, displayName: 'LITE Master Admin' });
  console.log('Account created.');
}
await auth.setCustomUserClaims(user.uid, { role: 'master' });
await db.doc(`users/${user.uid}`).set({ uid: user.uid, role: 'master', fullName: 'LITE Master Admin', email, phone: '', status: 'APPROVED', createdAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
const s = db.doc('platformSettings/main'); if (!(await s.get()).exists) await s.set({ bookingHoldMinutes: 30, whatsappNumber: '', createdAt: admin.firestore.FieldValue.serverTimestamp() });
console.log(`Master Admin ready: ${email} (uid ${user.uid}). Sign in at the LITE login page.`);
process.exit(0);
