// Example only. Keep your real Firebase web config in firebase-config.js.
export const firebaseConfig = {
  apiKey: "AIzaSyAhZuZ-bmMaFOk2F5EZmvaQU4WNyKnOAd8",
  authDomain: "lite-d70cd.firebaseapp.com",
  projectId: "lite-d70cd",
  storageBucket: "lite-d70cd.firebasestorage.app",
  messagingSenderId: "1020138387600",
  appId: "1:1020138387600:web:c3e5e310675eb8dc2a0015"
};
export const appConfig = {
  functionsRegion: 'europe-west1', // Must match functions/.env LITE_REGION.
  useEmulators: false,
  cleanShareUrls: true,
  cloudinary: { cloudName: 'vxltuoln', uploadPreset: 'pu6qflkq' }
};