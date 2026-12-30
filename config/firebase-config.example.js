// Example only. Keep your real Firebase web config in firebase-config.js.
export const firebaseConfig = {
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_WEB_APP_ID'
};
export const appConfig = {
  functionsRegion: 'europe-west1', // Must match functions/.env LITE_REGION.
  useEmulators: false,
  cleanShareUrls: true,
  cloudinary: { cloudName: 'YOUR_CLOUDINARY_CLOUD_NAME', uploadPreset: 'YOUR_UNSIGNED_UPLOAD_PRESET' }
};
