import { firebaseConfig, appConfig } from "../../config/firebase-config.js";
import { t } from "../i18n/i18n.js";
import { initializeApp, getAuth, getFirestore, connectAuthEmulator, connectFirestoreEmulator } from "./sdk.js";

export { appConfig };
const hasConfig = !!firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith("YOUR_") && !String(firebaseConfig.projectId).startsWith("YOUR_");

export let app = null, auth = null, db = null, isConfigured = false;
if (hasConfig) {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    if (appConfig.useEmulators) {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
    }
    isConfigured = true;
  } catch (e) {
    // Keep the app bootable (and tests runnable) when Firebase SDK/init is unavailable.
    console.warn("LITE: Firebase initialization failed; running in unconfigured mode.", e);
    app = auth = db = null;
    isConfigured = false;
  }
}
let second = null;
export function secondaryClient() {
  if (!isConfigured) throw new Error(t("srv.notConfigured"));
  if (!second) {
    const sapp = initializeApp(firebaseConfig, "provision");
    const sauth = getAuth(sapp), sdb = getFirestore(sapp);
    if (appConfig.useEmulators) { connectAuthEmulator(sauth, "http://127.0.0.1:9099", { disableWarnings: true }); connectFirestoreEmulator(sdb, "127.0.0.1", 8080); }
    second = { auth: sauth, db: sdb };
  }
  return second;
}
export function requireBackend() {
  if (!isConfigured) throw new Error(t("srv.notConfigured"));
}