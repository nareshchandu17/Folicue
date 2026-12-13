import { cert, getApp, getApps, initializeApp, App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getStorage } from 'firebase-admin/storage';

const isEmulatorEnvironment = (): boolean => {
  return (
    process.env.NODE_ENV !== 'production' &&
    Boolean(
      process.env.FIRESTORE_EMULATOR_HOST ||
        process.env.FIREBASE_AUTH_EMULATOR_HOST ||
        process.env.FIREBASE_STORAGE_EMULATOR_HOST
    )
  );
};

const getFirebaseAdmin = () => {
  const hasServiceAccount = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64);
  const usingEmulators = isEmulatorEnvironment();

  if (!hasServiceAccount && !usingEmulators) {
    console.warn(
      'FIREBASE_SERVICE_ACCOUNT_BASE64 env var is missing. Backend push notifications and admin verification will be disabled.'
    );
    return null;
  }

  try {
    let firestoreConfig: any = {};
    try {
      firestoreConfig = require('../../firebase-applet-config.json');
    } catch {}

    const storageBucket =
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      firestoreConfig?.storageBucket ||
      `${process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || 'folicue-emulator'}.appspot.com`;

    let app: App;
    if (getApps().length > 0) {
      app = getApp();
    } else if (usingEmulators) {
      const projectId =
        process.env.FIREBASE_PROJECT_ID ||
        process.env.GCLOUD_PROJECT ||
        process.env.VITE_FIREBASE_PROJECT_ID ||
        'folicue-emulator';
      app = initializeApp({ projectId, storageBucket });
    } else if (hasServiceAccount) {
      const serviceAccountJson = Buffer.from(
        process.env.FIREBASE_SERVICE_ACCOUNT_BASE64!,
        'base64'
      ).toString('utf8');
      const serviceAccount = JSON.parse(serviceAccountJson);
      const clientProjectId = process.env.VITE_FIREBASE_PROJECT_ID || firestoreConfig?.projectId;
      if (clientProjectId && serviceAccount.project_id && clientProjectId !== serviceAccount.project_id) {
        console.error(
          `[firebase-admin] Project mismatch: FIREBASE_SERVICE_ACCOUNT_BASE64 is for "${serviceAccount.project_id}" while VITE_FIREBASE_PROJECT_ID is "${clientProjectId}". Firebase ID token verification will reject client tokens with 401.`
        );
      }
      app = initializeApp({
        credential: cert(serviceAccount),
        storageBucket: serviceAccount.project_id ? `${serviceAccount.project_id}.appspot.com` : storageBucket,
      });
    } else {
      const projectId =
        process.env.FIREBASE_PROJECT_ID ||
        process.env.VITE_FIREBASE_PROJECT_ID ||
        process.env.GCLOUD_PROJECT ||
        'folicue-emulator';
      app = initializeApp({ projectId, storageBucket });
    }

    const db = getFirestore(app);
    const databaseId =
      process.env.VITE_FIRESTORE_DATABASE_ID ||
      process.env.FIRESTORE_DATABASE_ID ||
      firestoreConfig?.firestoreDatabaseId;
    if (databaseId && !usingEmulators) {
      db.settings({ databaseId });
    }

    return {
      adminApp: app,
      adminDb: db,
      adminAuth: getAuth(app),
      adminMessaging: getMessaging(app),
      adminStorage: getStorage(app),
    };
  } catch (e) {
    console.error('Failed to initialize Firebase Admin:', e);
    return null;
  }
};

export const firebaseAdmin = getFirebaseAdmin();
