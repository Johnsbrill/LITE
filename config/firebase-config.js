// Copy/replace with your Firebase web app config.
// Firebase web config identifies the project; security comes from Firestore rules + Auth.
export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.firebasestorage.app",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_WEB_APP_ID"
};
export const appConfig = {
  functionsRegion: 'europe-west1', // kept for config compatibility; no Cloud Functions are used
  useEmulators: false,
  cleanShareUrls: true,
  cloudinary: { cloudName: '', uploadPreset: '' } // unsigned preset for event/profile image uploads
};
