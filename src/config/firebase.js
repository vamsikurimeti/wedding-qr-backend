import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let firebaseApp;

try {
  // Initialize Firebase Admin SDK
  const serviceAccountPath = join(__dirname, 'shareeasy-2504a-firebase-adminsdk-fbsvc-cc617e58f5.json');
  const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8'));

  firebaseApp = admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });

  console.log('Firebase Admin SDK initialized successfully');
} catch (error) {
  console.error('Error initializing Firebase Admin SDK:', error.message);
  console.error('Make sure firebase-service-account.json exists in config/ directory');
  throw error;
}

export const db = admin.firestore();
export const auth = admin.auth();
export default firebaseApp;
