import { initializeApp, getApps, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

// On Cloud Run, Firebase Admin uses the service account's Application Default
// Credentials. Local development can use GOOGLE_APPLICATION_CREDENTIALS.
if (!getApps().length) {
  initializeApp({
    credential: applicationDefault(),
    ...(process.env.VITE_FIREBASE_PROJECT_ID ? { projectId: process.env.VITE_FIREBASE_PROJECT_ID } : {}),
  });
}

export const adminAuth = getAuth();
