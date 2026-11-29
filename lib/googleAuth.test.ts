import { completeGoogleRedirect, shouldFallbackToRedirect, signInWithGoogle } from './googleAuth';
import { getRedirectResult, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import { transferGuestDoseLogs } from './guestDoseLogTransfer';

jest.mock('./guestDoseLogTransfer', () => ({ rememberGuestDoseLogs: jest.fn(), transferGuestDoseLogs: jest.fn() }));

jest.mock('firebase/auth', () => {
  const actual = jest.requireActual('firebase/auth');
  return {
    ...actual,
    GoogleAuthProvider: class {
      setCustomParameters() {}
    },
    signInWithPopup: jest.fn(),
    signInWithRedirect: jest.fn(),
    getRedirectResult: jest.fn(),
  };
});

const mockSignInWithPopup = signInWithPopup as jest.Mock;
const mockSignInWithRedirect = signInWithRedirect as jest.Mock;
const mockGetRedirectResult = getRedirectResult as jest.Mock;

describe('googleAuth', () => {
  const auth = { authStateReady: jest.fn().mockResolvedValue(undefined), currentUser: null } as any;

  beforeEach(() => {
    jest.clearAllMocks();
    auth.currentUser = null;
  });

  it('returns a popup credential and transfers guest logs when the popup succeeds', async () => {
    (auth as any).currentUser = { uid: 'guest-uid', isAnonymous: true };
    const signedInUser = { uid: 'abc', isAnonymous: false };
    mockSignInWithPopup.mockImplementation(async () => { auth.currentUser = signedInUser; return { user: signedInUser }; });
    const result = await signInWithGoogle(auth);
    expect(result?.user.uid).toBe('abc');
    expect(transferGuestDoseLogs).toHaveBeenCalledWith(result?.user);
    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
  });

  it('falls back to redirect when the popup is blocked', async () => {
    auth.currentUser = { uid: 'guest-uid', isAnonymous: true };
    mockSignInWithPopup.mockRejectedValue({ code: 'auth/popup-blocked' });
    mockSignInWithRedirect.mockResolvedValue(undefined);
    await expect(signInWithGoogle(auth)).resolves.toBeNull();
    expect(mockSignInWithRedirect).toHaveBeenCalled();
    const { rememberGuestDoseLogs } = require('./guestDoseLogTransfer');
    expect(rememberGuestDoseLogs).toHaveBeenCalledWith({ uid: 'guest-uid', isAnonymous: true });
  });

  it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request'])('does not restart sign-in after cancellation: %s', async code => {
    mockSignInWithPopup.mockRejectedValue({ code });
    await expect(signInWithGoogle(auth)).rejects.toMatchObject({ code });
    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
  });

  it('does not swallow a real sign-in failure', async () => {
    mockSignInWithPopup.mockRejectedValue({ code: 'auth/unauthorized-domain' });
    await expect(signInWithGoogle(auth)).rejects.toMatchObject({ code: 'auth/unauthorized-domain' });
  });

  it('waits for auth to be ready, then returns the redirect result', async () => {
    mockGetRedirectResult.mockResolvedValue({ user: { uid: 'from-redirect' } });
    const result = await completeGoogleRedirect(auth);
    expect(auth.authStateReady).toHaveBeenCalled();
    expect(result?.user.uid).toBe('from-redirect');
    expect(transferGuestDoseLogs).toHaveBeenCalledWith(result?.user);
  });

  it('identifies popup failures that should use redirect', () => {
    expect(shouldFallbackToRedirect({ code: 'auth/popup-blocked' })).toBe(true);
    expect(shouldFallbackToRedirect({ code: 'auth/unauthorized-domain' })).toBe(false);
  });
});
