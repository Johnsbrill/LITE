// Copy/replace with your Firebase web app config.
// Firebase web config identifies the project; security comes from Firestore rules + Auth.
export const firebaseConfig = {
  apiKey: "AIzaSyAhZuZ-bmMaFOk2F5EZmvaQU4WNyKnOAd8",
  authDomain: "lite-d70cd.firebaseapp.com",
  projectId: "lite-d70cd",
  storageBucket: "lite-d70cd.firebasestorage.app",
  messagingSenderId: "1020138387600",
  appId: "1:1020138387600:web:c3e5e310675eb8dc2a0015"
};
export const appConfig = {
  functionsRegion: 'europe-west1', // kept for config compatibility; no Cloud Functions are used
  useEmulators: false,
  cleanShareUrls: true,
  cloudinary: { cloudName: 'vxltuoln', uploadPreset: 'pu6qflkq' } // unsigned preset for event/profile image uploads
};