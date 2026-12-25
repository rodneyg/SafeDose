import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Analytics } from "firebase/analytics";
import type { Firestore } from "firebase/firestore";
import Constants from "expo-constants";

// Firebase configuration from app.config.js
const firebaseConfig = Constants.expoConfig?.extra?.firebase || {
  apiKey: "AIzaSyCOcwQe3AOdanV43iSwYlNxhzSKSRIOq34",
  authDomain: "safedose-e320d.firebaseapp.com",
  projectId: "safedose-e320d",
  storageBucket: "safedose-e320d.firebasestorage.app",
  messagingSenderId: "704055775889",
  appId: "1:704055775889:web:6ff0d3de5fea40b5b56530",
  measurementId: "G-WRY88Q57KK",
};

// Lazy initialization - nothing is initialized at module load time
let app: FirebaseApp | undefined = undefined;
let authInstance: Auth | undefined = undefined;
let dbInstance: Firestore | undefined = undefined;
let analyticsInstance: Analytics | undefined = undefined;
let appPromise: Promise<FirebaseApp> | undefined;
let authPromise: Promise<Auth> | undefined;
let dbPromise: Promise<Firestore> | undefined;
let analyticsPromise: Promise<Analytics | undefined> | undefined;

const getFirebaseApp = (): Promise<FirebaseApp> => {
  if (app) return Promise.resolve(app);
  appPromise ??= import("firebase/app").then(({ initializeApp }) => {
    app = initializeApp(firebaseConfig);
    return app;
  }).catch((error) => {
    appPromise = undefined;
    throw error;
  });
  return appPromise;
};

export const getAuthInstance = (): Promise<Auth> => {
  if (authInstance) return Promise.resolve(authInstance);
  authPromise ??= Promise.all([import("firebase/auth"), getFirebaseApp()]).then(([{ getAuth }, firebaseApp]) => {
    authInstance = getAuth(firebaseApp);
    return authInstance;
  }).catch((error) => {
    authPromise = undefined;
    throw error;
  });
  return authPromise;
};

export const getDbInstance = (): Promise<Firestore> => {
  if (dbInstance) return Promise.resolve(dbInstance);
  dbPromise ??= Promise.all([import("firebase/firestore"), getFirebaseApp()]).then(([{ getFirestore }, firebaseApp]) => {
    dbInstance = getFirestore(firebaseApp);
    return dbInstance;
  }).catch((error) => {
    dbPromise = undefined;
    throw error;
  });
  return dbPromise;
};

export const getAnalyticsInstance = (): Promise<Analytics | undefined> => {
  if (typeof window === "undefined") return Promise.resolve(undefined);
  if (analyticsInstance) return Promise.resolve(analyticsInstance);
  analyticsPromise ??= Promise.all([import("firebase/analytics"), getFirebaseApp()]).then(([{ getAnalytics }, firebaseApp]) => {
      analyticsInstance = getAnalytics(firebaseApp);
    return analyticsInstance;
  }).catch((error) => {
    console.error('[Firebase] Analytics initialization failed:', error);
    analyticsPromise = undefined;
    return undefined;
  });
  return analyticsPromise;
};
