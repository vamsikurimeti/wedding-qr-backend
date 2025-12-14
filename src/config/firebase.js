import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let firebaseApp;
let db;
let auth;
let storage;

// Check if we are in test mode
if (process.env.NODE_ENV === 'test') {
  // Use mocks for testing
  // In a real scenario, we might use dependency injection, but for this structure
  // we'll rely on the tests mocking the module or environment
  console.log('Initializing Firebase in TEST mode');

  // Create a dummy app object
  firebaseApp = { name: '[TEST_APP]' };

  // These will be overridden by Jest mocks when running tests
  // but we provide basic structure here to prevent crashes if mocks fail
  db = {
    collection: () => ({
        doc: () => ({ get: async () => ({ exists: false }) })
    })
  };
  auth = {};
  storage = {};
} else {
  try {
    // Initialize Firebase Admin SDK
    // In production/dev, we expect the file to exist or CREDENTIALS env var
    let serviceAccount;

    try {
        const serviceAccountPath = join(__dirname, 'shareeasy-2504a-firebase-adminsdk-fbsvc-cc617e58f5.json');
        serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8'));
    } catch (e) {
        console.warn('Service account file not found. Checking environment variables...');
        // Fallback to env vars if needed, or throw if required
        if (process.env.FIREBASE_SERVICE_ACCOUNT) {
             serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        } else {
            console.warn('No service account found. Some features may not work.');
        }
    }

    if (serviceAccount) {
        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
        });

        db = admin.firestore();
        auth = admin.auth();
        storage = admin.storage(); // Initialize Storage
        console.log('Firebase Admin SDK initialized successfully');
    }
  } catch (error) {
    console.error('Error initializing Firebase Admin SDK:', error.message);
    throw error;
  }
}

export { db, auth, storage };
export default firebaseApp;
