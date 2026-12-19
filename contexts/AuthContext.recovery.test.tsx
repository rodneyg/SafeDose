import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook } from '@testing-library/react-native';
import { onAuthStateChanged, signInAnonymously, signOut, User } from 'firebase/auth';
import { completeGoogleRedirect } from '@/lib/googleAuth';
import { setAnalyticsUserProperties } from '@/lib/analytics';
import { AuthProvider, useAuth } from './AuthContext';

jest.mock('firebase/auth', () => ({
  onAuthStateChanged: jest.fn(),
  signInAnonymously: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock('@/lib/firebase', () => ({ getAuthInstance: () => ({}) }));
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
let unsubscribe: jest.Mock;

async function renderUseAuth() {
  const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await act(async () => {});
  return hook;
}

describe('AuthContext remaining recovery branches', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation();
    unsubscribe = jest.fn();
    jest.mocked(completeGoogleRedirect).mockResolvedValue(null);
    jest.mocked(signInAnonymously).mockResolvedValue({ user: anonymousUser } as never);
    jest.mocked(signOut).mockResolvedValue();
    jest.mocked(onAuthStateChanged).mockImplementation((_auth, callback) => {
      updateAuthState = callback as typeof updateAuthState;
      return unsubscribe;
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows a loading indicator and hides children until the first auth state', async () => {
    const view = render(
      <AuthProvider>
        <Text>child</Text>
      </AuthProvider>
    );
    await act(async () => {});

    expect(view.queryByText('child')).toBeNull();

    act(() => updateAuthState(anonymousUser));

    expect(view.getByText('child')).toBeTruthy();
  });

  it('finishes the Google redirect before listening and starting an anonymous session', async () => {
    jest.mocked(completeGoogleRedirect).mockResolvedValueOnce({ user: signedInUser } as never);

    const hook = await renderUseAuth();
    expect(hook.result.current).toBeNull();

    act(() => updateAuthState(signedInUser));

    expect(hook.result.current.user).toBe(signedInUser);
    expect(hook.result.current.isSigningOut).toBe(false);
    expect(onAuthStateChanged).toHaveBeenCalledTimes(1);
    expect(jest.mocked(completeGoogleRedirect).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(onAuthStateChanged).mock.invocationCallOrder[0]
    );
    expect(signInAnonymously).not.toHaveBeenCalled();
  });

  it('does not attach an auth listener when unmounted during redirect completion', async () => {
    let resolveRedirect: (value: null) => void = () => {};
    jest.mocked(completeGoogleRedirect).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRedirect = resolve;
      }) as never
    );

    const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });
    hook.unmount();
    await act(async () => {
      resolveRedirect(null);
    });

    expect(onAuthStateChanged).not.toHaveBeenCalled();
    expect(signInAnonymously).not.toHaveBeenCalled();
  });

  it('unsubscribes and cancels pending recovery timers on unmount', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));
    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });

    hook.unmount();
    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(signInAnonymously).not.toHaveBeenCalled();
  });

  it('skips a duplicate anonymous sign-in while the first is still pending', async () => {
    jest.mocked(signInAnonymously).mockReturnValue(new Promise(() => {}) as never);
    await renderUseAuth();

    act(() => updateAuthState(null));
    act(() => updateAuthState(null));

    expect(signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it('skips the post-logout anonymous sign-in when one is already pending', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));
    jest.mocked(signInAnonymously).mockReturnValue(new Promise(() => {}) as never);

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });
    // Fallback timeout begins an anonymous sign-in that never resolves.
    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(500);
      await Promise.resolve();
    });

    expect(signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it('sets hasSignedOut after logout, keeps it for guests, and clears it on real sign-in', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));
    expect(hook.result.current.hasSignedOut).toBe(false);

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });
    expect(hook.result.current.hasSignedOut).toBe(true);

    act(() => updateAuthState(anonymousUser));
    expect(hook.result.current.hasSignedOut).toBe(true);

    act(() => updateAuthState(signedInUser));
    expect(hook.result.current.hasSignedOut).toBe(false);
  });

  it('leaves hasSignedOut false when Firebase sign-out fails', async () => {
    jest.mocked(signOut).mockRejectedValueOnce(new Error('sign-out failed'));
    jest.spyOn(console, 'error').mockImplementation();
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      await expect(hook.result.current.logout()).rejects.toThrow('sign-out failed');
    });

    expect(hook.result.current.hasSignedOut).toBe(false);
  });

  it('cancels the fallback timeout when sign-out fails so no recovery sign-in fires', async () => {
    jest.mocked(signOut).mockRejectedValueOnce(new Error('sign-out failed'));
    jest.spyOn(console, 'error').mockImplementation();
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
  });

  it('clears usage and preferences from AsyncStorage on logout', async () => {
    const removeItem = jest.spyOn(AsyncStorage, 'removeItem');
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });

    expect(removeItem).toHaveBeenCalledWith('usage');
    expect(removeItem).toHaveBeenCalledWith('preferences');
    expect(removeItem).not.toHaveBeenCalledWith('onboardingComplete');
    expect(removeItem).not.toHaveBeenCalledWith('userProfile');
  });

  it('completes logout when clearing cached AsyncStorage data fails', async () => {
    jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValue(new Error('storage unavailable'));
    const warn = jest.spyOn(console, 'warn').mockImplementation();
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await expect(logout).resolves.toBeUndefined();
    });

    expect(hook.result.current.user).toBeNull();
    expect(hook.result.current.hasSignedOut).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Error clearing AsyncStorage key usage'),
      expect.any(Error)
    );
  });

  it('cancels the post-logout timer when a user arrives before it fires', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));
    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });

    act(() => updateAuthState(signedInUser));
    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });

    expect(signInAnonymously).not.toHaveBeenCalled();
    expect(hook.result.current.isSigningOut).toBe(false);
    expect(hook.result.current.user).toBe(signedInUser);
  });

  it('reports whether each authenticated user is anonymous to analytics', async () => {
    await renderUseAuth();

    act(() => updateAuthState(anonymousUser));
    expect(setAnalyticsUserProperties).toHaveBeenLastCalledWith({ is_anonymous: true });

    act(() => updateAuthState(signedInUser));
    expect(setAnalyticsUserProperties).toHaveBeenLastCalledWith({ is_anonymous: false });
  });

  it('does not report analytics user properties when no user is present', async () => {
    jest.mocked(signInAnonymously).mockReturnValue(new Promise(() => {}) as never);
    await renderUseAuth();

    act(() => updateAuthState(null));

    expect(setAnalyticsUserProperties).not.toHaveBeenCalled();
  });

  it('sets only one post-logout timer when empty auth state repeats during sign-out', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));
    const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout');

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      updateAuthState(null);
      await logout;
    });

    const postLogoutTimers = setTimeoutSpy.mock.calls.filter(([, delay]) => delay === 500);
    expect(postLogoutTimers).toHaveLength(1);
  });

  it('clears usage and preferences from web localStorage on logout and keeps profile data', async () => {
    const removeItem = jest.fn();
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const storage = { removeItem };
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
    try {
      const hook = await renderUseAuth();
      act(() => updateAuthState(signedInUser));

      await act(async () => {
        const logout = hook.result.current.logout();
        updateAuthState(null);
        await logout;
      });

      expect(removeItem).toHaveBeenCalledWith('usage');
      expect(removeItem).toHaveBeenCalledWith('preferences');
      expect(removeItem).not.toHaveBeenCalledWith('onboardingComplete');
      expect(removeItem).not.toHaveBeenCalledWith('userProfile');
    } finally {
      if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
      else Reflect.deleteProperty(globalThis, 'window');
      if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
