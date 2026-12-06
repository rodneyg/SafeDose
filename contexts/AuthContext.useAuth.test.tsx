import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { onAuthStateChanged, signInAnonymously, signOut, User } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { completeGoogleRedirect } from '@/lib/googleAuth';
import { AuthProvider, useAuth } from './AuthContext';

jest.mock('firebase/auth', () => ({
  onAuthStateChanged: jest.fn(),
  signInAnonymously: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock('@/lib/firebase', () => ({ getAuthInstance: () => ({}) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { removeItem: jest.fn() },
}));
jest.mock('@/lib/googleAuth', () => ({ completeGoogleRedirect: jest.fn() }));
jest.mock('@/lib/analytics', () => ({
  logAnalyticsEvent: jest.fn(),
  setAnalyticsUserProperties: jest.fn(),
  ANALYTICS_EVENTS: { LOGOUT: 'logout' },
  USER_PROPERTIES: { IS_ANONYMOUS: 'is_anonymous' },
}));

const signedInUser = { uid: 'signed-in', isAnonymous: false } as User;
const anonymousUser = { uid: 'anonymous', isAnonymous: true } as User;
let updateAuthState: (user: User | null) => void;

async function renderUseAuth() {
  const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await act(async () => {});
  return hook;
}

describe('useAuth provider state', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.mocked(completeGoogleRedirect).mockResolvedValue(null);
    jest.mocked(signInAnonymously).mockResolvedValue({ user: anonymousUser } as never);
    jest.mocked(signOut).mockResolvedValue();
    jest.mocked(AsyncStorage.removeItem).mockResolvedValue();
    jest.mocked(onAuthStateChanged).mockImplementation((_auth, callback) => {
      updateAuthState = callback as typeof updateAuthState;
      return jest.fn();
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('throws when called outside an AuthProvider', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    try {
      expect(() => renderHook(() => useAuth())).toThrow(
        'useAuth must be used within an AuthProvider'
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it('exposes a signed-in Firebase user', async () => {
    const hook = await renderUseAuth();

    act(() => updateAuthState(signedInUser));

    expect(hook.result.current.user).toBe(signedInUser);
    expect(hook.result.current.isSigningOut).toBe(false);
  });

  it('keeps the user signed out while starting an anonymous session', async () => {
    const hook = await renderUseAuth();

    act(() => updateAuthState(null));

    expect(hook.result.current.user).toBeNull();
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it('recovers an expired signed-in session through anonymous auth', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    act(() => updateAuthState(null));

    expect(hook.result.current.user).toBeNull();
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    act(() => updateAuthState(anonymousUser));
    expect(hook.result.current.user).toBe(anonymousUser);
  });

  it('continues listening when redirect completion fails', async () => {
    const redirectError = new Error('redirect failed');
    jest.mocked(completeGoogleRedirect).mockRejectedValueOnce(redirectError);
    const warn = jest.spyOn(console, 'warn').mockImplementation();

    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    expect(warn).toHaveBeenCalledWith(
      '[AuthContext] Failed to complete Google redirect',
      redirectError
    );
    expect(hook.result.current.user).toBe(signedInUser);
    warn.mockRestore();
  });

  it('stays signed out and permits a retry when anonymous sign-in fails', async () => {
    const authError = new Error('anonymous sign-in failed');
    jest.mocked(signInAnonymously)
      .mockRejectedValueOnce(authError)
      .mockResolvedValueOnce({ user: anonymousUser } as never);
    const error = jest.spyOn(console, 'error').mockImplementation();
    const hook = await renderUseAuth();

    await act(async () => {
      updateAuthState(null);
      await Promise.resolve();
    });
    await act(async () => {
      updateAuthState(null);
      await Promise.resolve();
    });

    expect(hook.result.current.user).toBeNull();
    expect(signInAnonymously).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith(
      '[AuthContext] ❌ Error signing in anonymously:',
      authError
    );
    error.mockRestore();
  });

  it('resets signing-out state when Firebase sign-out fails', async () => {
    const signOutError = new Error('sign-out failed');
    jest.mocked(signOut).mockRejectedValueOnce(signOutError);
    const error = jest.spyOn(console, 'error').mockImplementation();
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      await expect(hook.result.current.logout()).rejects.toBe(signOutError);
    });

    expect(hook.result.current.user).toBe(signedInUser);
    expect(hook.result.current.isSigningOut).toBe(false);
    error.mockRestore();
  });

  it('retries anonymous auth after post-logout recovery fails', async () => {
    const authError = new Error('post-logout anonymous sign-in failed');
    jest.mocked(signInAnonymously)
      .mockRejectedValueOnce(authError)
      .mockResolvedValueOnce({ user: anonymousUser } as never);
    const error = jest.spyOn(console, 'error').mockImplementation();
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });

    expect(hook.result.current.user).toBeNull();
    expect(hook.result.current.isSigningOut).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(500);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(hook.result.current.isSigningOut).toBe(false);
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      '[AuthContext] ❌ Error signing in anonymously after logout:',
      authError
    );

    await act(async () => {
      updateAuthState(null);
      await Promise.resolve();
    });

    expect(signInAnonymously).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });

  it('restores an anonymous user when post-logout timeout recovery succeeds', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });

    expect(hook.result.current.user).toBeNull();
    expect(hook.result.current.isSigningOut).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(500);
      await Promise.resolve();
    });

    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    act(() => updateAuthState(anonymousUser));
    expect(hook.result.current.user).toBe(anonymousUser);
    expect(hook.result.current.isSigningOut).toBe(false);
  });

  it('uses the fallback timeout to recover when sign-out emits no empty auth state', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      await hook.result.current.logout();
    });

    expect(hook.result.current.user).toBeNull();
    expect(hook.result.current.isSigningOut).toBe(true);
    expect(signInAnonymously).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });

    expect(hook.result.current.isSigningOut).toBe(false);
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it('retries anonymous auth after fallback timeout recovery fails', async () => {
    const authError = new Error('fallback anonymous sign-in failed');
    jest.mocked(signInAnonymously)
      .mockRejectedValueOnce(authError)
      .mockResolvedValueOnce({ user: anonymousUser } as never);
    const error = jest.spyOn(console, 'error').mockImplementation();
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      await hook.result.current.logout();
    });

    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(hook.result.current.isSigningOut).toBe(false);
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      '[AuthContext] ❌ Fallback anonymous sign-in failed:',
      authError
    );

    await act(async () => {
      updateAuthState(null);
      await Promise.resolve();
    });

    expect(signInAnonymously).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });

  it('restores a Google redirect user and subscribes without an anonymous session', async () => {
    jest.mocked(completeGoogleRedirect).mockResolvedValueOnce({ user: signedInUser } as never);
    const log = jest.spyOn(console, 'log').mockImplementation();

    const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await act(async () => {});
    act(() => updateAuthState(signedInUser));

    expect(log).toHaveBeenCalledWith('[AuthContext] Restored Google redirect result', {
      uid: 'signed-in',
      isAnonymous: false,
    });
    expect(hook.result.current.user).toBe(signedInUser);
    expect(hook.result.current.isSigningOut).toBe(false);
    expect(onAuthStateChanged).toHaveBeenCalledTimes(1);
    expect(signInAnonymously).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('does not subscribe to auth changes when unmounted before redirect completion', async () => {
    let finishRedirect: (value: null) => void = () => {};
    jest.mocked(completeGoogleRedirect).mockReturnValueOnce(
      new Promise((resolve) => {
        finishRedirect = resolve as typeof finishRedirect;
      }) as never
    );
    const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });

    hook.unmount();
    await act(async () => {
      finishRedirect(null);
    });

    expect(onAuthStateChanged).not.toHaveBeenCalled();
  });

  it('unsubscribes from auth changes and clears recovery timers on unmount', async () => {
    const unsubscribe = jest.fn();
    jest.mocked(onAuthStateChanged).mockImplementation((_auth, callback) => {
      updateAuthState = callback as typeof updateAuthState;
      return unsubscribe;
    });
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));
    await act(async () => {
      await hook.result.current.logout();
    });

    hook.unmount();
    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(signInAnonymously).not.toHaveBeenCalled();
  });

  it('tracks hasSignedOut across logout and a later non-anonymous sign-in', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));
    expect(hook.result.current.hasSignedOut).toBe(false);

    await act(async () => {
      await hook.result.current.logout();
    });
    expect(hook.result.current.hasSignedOut).toBe(true);

    act(() => updateAuthState(anonymousUser));
    expect(hook.result.current.hasSignedOut).toBe(true);

    act(() => updateAuthState(signedInUser));
    expect(hook.result.current.hasSignedOut).toBe(false);
  });

  it('completes logout when clearing cached AsyncStorage keys fails', async () => {
    const storageError = new Error('storage unavailable');
    jest.mocked(AsyncStorage.removeItem).mockRejectedValue(storageError);
    const warn = jest.spyOn(console, 'warn').mockImplementation();
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      await expect(hook.result.current.logout()).resolves.toBeUndefined();
    });

    expect(hook.result.current.user).toBeNull();
    expect(hook.result.current.hasSignedOut).toBe(true);
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('usage');
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('preferences');
    expect(warn).toHaveBeenCalledWith(
      '[AuthContext] Error clearing AsyncStorage key usage:',
      storageError
    );
    warn.mockRestore();
  });

  it('cancels the fallback timer when Firebase sign-out fails', async () => {
    jest.mocked(signOut).mockRejectedValueOnce(new Error('sign-out failed'));
    const error = jest.spyOn(console, 'error').mockImplementation();
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      await expect(hook.result.current.logout()).rejects.toThrow('sign-out failed');
    });
    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });

    expect(signInAnonymously).not.toHaveBeenCalled();
    expect(hook.result.current.hasSignedOut).toBe(false);
    error.mockRestore();
  });
});
