import type { Auth, UserCredential } from 'firebase/auth';
import { loadFirebaseAuth, getLoadedFirebaseAuth } from './deferredFirebaseAuth';
import { rememberGuestDoseLogs, transferGuestDoseLogs } from './guestDoseLogTransfer';

// Start loading firebase/auth as soon as a sign-in screen loads, so the popup
// still opens inside the click that calls signInWithGoogle.
void loadFirebaseAuth().catch(() => undefined);

async function createGoogleProviderAsync() {
  const { GoogleAuthProvider } = getLoadedFirebaseAuth() ?? await loadFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export function shouldFallbackToRedirect(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code || '';
  return [
    'auth/popup-blocked',
    'auth/operation-not-supported-in-this-environment',
  ].includes(code);
}

export async function completeGoogleRedirect(auth: Auth): Promise<UserCredential | null> {
  const { getRedirectResult } = getLoadedFirebaseAuth() ?? await loadFirebaseAuth();
  try {
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
    const result = await getRedirectResult(auth);
    if (result?.user) await transferGuestDoseLogs(result.user);
    return result;
  } catch (error) {
    console.warn('[googleAuth] getRedirectResult failed', error);
    return null;
  }
}

export async function signInWithGoogle(auth: Auth): Promise<UserCredential | null> {
  const loaded = getLoadedFirebaseAuth();
  const authModule = loaded ?? await loadFirebaseAuth();
  const { signInWithPopup, signInWithRedirect } = authModule;
  const provider = new authModule.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const guestUser = auth.currentUser?.isAnonymous ? auth.currentUser : null;
  if (guestUser) await rememberGuestDoseLogs(guestUser);
  try {
    const result = await signInWithPopup(auth, provider);
    await transferGuestDoseLogs(result.user);
    return result;
  } catch (error) {
    if (shouldFallbackToRedirect(error)) {
      console.log('[googleAuth] Popup unavailable, falling back to redirect', (error as { code?: string }).code);
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw error;
  }
}
