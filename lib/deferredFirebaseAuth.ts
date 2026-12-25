import type * as FirebaseAuth from 'firebase/auth';

// Loads firebase/auth on demand so it stays out of the first-load bundle, and
// remembers the module so later calls can use it without an extra await.
let authModule: typeof FirebaseAuth | undefined;
let authModulePromise: Promise<typeof FirebaseAuth> | undefined;

export function loadFirebaseAuth(): Promise<typeof FirebaseAuth> {
  authModulePromise ??= import('firebase/auth').then((mod) => {
    authModule = mod;
    return mod;
  });
  return authModulePromise;
}

export function getLoadedFirebaseAuth(): typeof FirebaseAuth | undefined {
  return authModule;
}

type FirebaseModule = typeof import('./firebase');
let firebaseModule: FirebaseModule | undefined;
let firebaseModulePromise: Promise<FirebaseModule> | undefined;

export function loadFirebaseModule(): Promise<FirebaseModule> {
  firebaseModulePromise ??= import('./firebase').then((mod) => {
    firebaseModule = mod;
    return mod;
  });
  return firebaseModulePromise;
}

export function getLoadedFirebaseModule(): FirebaseModule | undefined {
  return firebaseModule;
}

type GoogleAuthModule = typeof import('./googleAuth');
let googleAuthModule: GoogleAuthModule | undefined;
let googleAuthModulePromise: Promise<GoogleAuthModule> | undefined;

export function loadGoogleAuthModule(): Promise<GoogleAuthModule> {
  googleAuthModulePromise ??= import('./googleAuth').then((mod) => {
    googleAuthModule = mod;
    return mod;
  });
  return googleAuthModulePromise;
}

export function getLoadedGoogleAuthModule(): GoogleAuthModule | undefined {
  return googleAuthModule;
}
