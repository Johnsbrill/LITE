import { firebaseConfig } from '../config/firebase-config.js';

const id = String(process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId || '');
export const projectId = /^YOUR_/.test(id) ? '' : id;
