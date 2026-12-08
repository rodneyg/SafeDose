import React from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { act, render, renderHook } from '@testing-library/react-native';
import { onAuthStateChanged, signInAnonymously, signOut, User } from 'firebase/auth';
import { completeGoogleRedirect } from '@/lib/googleAuth';
import { AuthProvider, useAuth } from './AuthContext';

// Covers the AuthContext recovery branches that the sign-out, failure and
// provider-state suites do not reach: the loading empty state, duplicate
// empty auth events during logout, timers cancelled by a fresh sign-in, and
// the fallback timer yielding to an anonymous sign-in already in flight.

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

async function renderUseAuth() {
  const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await act(async () => {});
  return hook;
}

describe('AuthContext recovery branches', () => {
  let log: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    log = jest.spyOn(console, 'log').mockImplementation();
    jest.mocked(completeGoogleRedirect).mockResolvedValue(null);
    jest.mocked(signInAnonymously).mockResolvedValue({ user: anonymousUser } as never);
    jest.mocked(signOut).mockResolvedValue();
    jest.mocked(onAuthStateChanged).mockImplementation((_auth, callback) => {
      updateAuthState = callback as typeof updateAuthState;
      return jest.fn();
    });
  });

  afterEach(() => {
    log.mockRestore();
    jest.useRealTimers();
  });

  it('shows a loading indicator and hides children until the first auth state arrives', async () => {
    const screen = render(
      <AuthProvider>
        <Text>app content</Text>
      </AuthProvider>
    );
    await act(async () => {});

    expect(screen.queryByText('app content')).toBeNull();
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).not.toBeNull();

    act(() => updateAuthState(null));

    expect(screen.getByText('app content')).toBeTruthy();
    screen.unmount();
  });

  it('keeps loading while a Google redirect is still pending', async () => {
    jest.mocked(completeGoogleRedirect).mockReturnValue(new Promise(() => {}));
    const screen = render(
      <AuthProvider>
        <Text>app content</Text>
      </AuthProvider>
    );
    await act(async () => {});

    expect(onAuthStateChanged).not.toHaveBeenCalled();
    expect(screen.queryByText('app content')).toBeNull();
    screen.unmount();
  });

  it('schedules a single post-logout recovery when Firebase emits empty state twice', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      updateAuthState(null);
      await logout;
    });

    expect(log).toHaveBeenCalledWith(
      '[AuthContext] Logout timeout already set - skipping duplicate timeout'
    );
    expect(signInAnonymously).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(500);
      await Promise.resolve();
    });

    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(hook.result.current.isSigningOut).toBe(false);
  });

  it('cancels post-logout recovery when a user signs in before the delay ends', async () => {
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
    expect(hook.result.current.user).toBe(signedInUser);
    expect(hook.result.current.isSigningOut).toBe(false);
    expect(hook.result.current.hasSignedOut).toBe(false);
  });

  it('cancels the fallback timer when an anonymous user arrives after logout', async () => {
    const hook = await renderUseAuth();
    act(() => updateAuthState(signedInUser));

    await act(async () => {
      await hook.result.current.logout();
    });
    expect(hook.result.current.isSigningOut).toBe(true);

    act(() => updateAuthState(anonymousUser));

    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });

    expect(signInAnonymously).not.toHaveBeenCalled();
    expect(hook.result.current.user).toBe(anonymousUser);
    expect(hook.result.current.isSigningOut).toBe(false);
    expect(hook.result.current.hasSignedOut).toBe(true);
  });

  it('skips a duplicate anonymous sign-in when the fallback fires during one already in flight', async () => {
    jest.mocked(signInAnonymously).mockReturnValue(new Promise(() => {}) as never);
    const hook = await renderUseAuth();

    act(() => updateAuthState(null));
    expect(signInAnonymously).toHaveBeenCalledTimes(1);

    await act(async () => {
      await hook.result.current.logout();
    });
    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await Promise.resolve();
    });

    expect(log).toHaveBeenCalledWith(
      '[AuthContext] ⚠️ Fallback timeout reached - forcing sign out state reset'
    );
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(hook.result.current.isSigningOut).toBe(false);
  });

  it('skips a duplicate anonymous sign-in on empty state during logout while one is in flight', async () => {
    jest.mocked(signInAnonymously).mockReturnValue(new Promise(() => {}) as never);
    const hook = await renderUseAuth();

    act(() => updateAuthState(null));
    await act(async () => {
      const logout = hook.result.current.logout();
      updateAuthState(null);
      await logout;
    });
    await act(async () => {
      jest.advanceTimersByTime(500);
      await Promise.resolve();
    });

    expect(log).toHaveBeenCalledWith(
      '[AuthContext] Anonymous sign-in already in progress - skipping duplicate attempt'
    );
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(hook.result.current.isSigningOut).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(9_500);
      await Promise.resolve();
    });

    expect(hook.result.current.isSigningOut).toBe(false);
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
  });
});
