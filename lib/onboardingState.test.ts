jest.mock('./firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  getDoc: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

import {
  HOME_ROUTE,
  ONBOARDING_ROUTE,
  USER_TYPE_ROUTE,
  isExistingProfile,
  persistCompletedOnboarding,
  resolveLaunchRoute,
  routeAfterGoogleSignIn,
  routeFromLocalState,
} from './onboardingState';

function memoryStorage(initial: Record<string, string | null> = {}) {
  const data: Record<string, string | null> = { ...initial };
  return {
    getItem: jest.fn(async (key: string) => (key in data ? data[key] : null)),
    setItem: jest.fn(async (key: string, value: string) => {
      data[key] = value;
    }),
    data,
  };
}

const profile = {
  isLicensedProfessional: false,
  isPersonalUse: true,
  dateCreated: '2026-01-01T00:00:00.000Z',
  userId: 'user-1',
};

describe('onboardingState', () => {
  it('routes a fresh install to onboarding', () => {
    expect(routeFromLocalState(null, null)).toBe(ONBOARDING_ROUTE);
  });

  it('routes a completed tutorial without a profile to user type', () => {
    expect(routeFromLocalState('true', null)).toBe(USER_TYPE_ROUTE);
  });

  it('routes a completed local profile to home', () => {
    expect(routeFromLocalState('true', JSON.stringify(profile))).toBe(HOME_ROUTE);
  });

  it('recognizes a saved Firestore profile', () => {
    expect(isExistingProfile(profile)).toBe(true);
    expect(isExistingProfile({})).toBe(false);
    expect(isExistingProfile(null)).toBe(false);
  });

  it('sends a returning signed-in user with a remote profile straight home', async () => {
    const storage = memoryStorage();
    const route = await resolveLaunchRoute({
      user: { uid: 'user-1', isAnonymous: false },
      loadRemoteProfile: async () => profile,
      storage,
    });
    expect(route).toBe(HOME_ROUTE);
    expect(storage.data.onboardingComplete).toBe('true');
    expect(JSON.parse(storage.data.userProfile as string).userId).toBe('user-1');
  });

  it('does not skip onboarding for anonymous users or new Google accounts', async () => {
    const storage = memoryStorage();
    await expect(resolveLaunchRoute({
      user: { uid: 'anon', isAnonymous: true },
      loadRemoteProfile: async () => profile,
      storage,
    })).resolves.toBe(ONBOARDING_ROUTE);

    await expect(resolveLaunchRoute({
      user: { uid: 'new-google', isAnonymous: false },
      loadRemoteProfile: async () => null,
      storage,
    })).resolves.toBe(ONBOARDING_ROUTE);
  });

  it('falls back to local flags when the remote profile load fails', async () => {
    const storage = memoryStorage({
      onboardingComplete: 'true',
      userProfile: JSON.stringify(profile),
    });
    await expect(resolveLaunchRoute({
      user: { uid: 'user-1', isAnonymous: false },
      loadRemoteProfile: async () => {
        throw new Error('offline');
      },
      storage,
    })).resolves.toBe(HOME_ROUTE);
  });

  it('persists onboarding completion flags', async () => {
    const storage = memoryStorage();
    await persistCompletedOnboarding(profile, storage);
    expect(storage.data.onboardingComplete).toBe('true');
    expect(JSON.parse(storage.data.userProfile as string).dateCreated).toBe(profile.dateCreated);
  });
});

  it('routes a returning sign-in to home and a new account to the fallback', async () => {
    const storage = memoryStorage();
    await expect(routeAfterGoogleSignIn({
      user: { uid: 'user-1', isAnonymous: false },
      loadRemoteProfile: async () => profile,
      fallbackRoute: '/onboarding/age',
      storage,
    })).resolves.toBe(HOME_ROUTE);

    await expect(routeAfterGoogleSignIn({
      user: { uid: 'new-google', isAnonymous: false },
      loadRemoteProfile: async () => null,
      fallbackRoute: '/onboarding/age',
      storage: memoryStorage(),
    })).resolves.toBe('/onboarding/age');
  });

describe('onboardingState storage failures', () => {
  const returningUser = { uid: 'user-1', isAnonymous: false };
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('still routes a returning user home when caching the remote profile fails', async () => {
    const storage = memoryStorage();
    storage.setItem.mockRejectedValue(new Error('storage full'));
    await expect(resolveLaunchRoute({
      user: returningUser,
      loadRemoteProfile: async () => profile,
      storage,
    })).resolves.toBe(HOME_ROUTE);
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('[onboardingState] Failed to cache remote profile locally', expect.any(Error));
  });

  it('still routes a returning sign-in home when caching the remote profile fails', async () => {
    const storage = memoryStorage();
    storage.setItem.mockRejectedValue(new Error('storage full'));
    await expect(routeAfterGoogleSignIn({
      user: returningUser,
      loadRemoteProfile: async () => profile,
      fallbackRoute: '/onboarding/age',
      storage,
    })).resolves.toBe(HOME_ROUTE);
  });

  it('keeps a remote profile load failure on the local flag path', async () => {
    const storage = memoryStorage({ onboardingComplete: 'true' });
    await expect(resolveLaunchRoute({
      user: returningUser,
      loadRemoteProfile: async () => { throw new Error('offline'); },
      storage,
    })).resolves.toBe(USER_TYPE_ROUTE);
  });

  it('does not turn a successful sign-in into an error when local flags cannot be read', async () => {
    const storage = memoryStorage();
    storage.getItem.mockRejectedValue(new Error('storage unavailable'));
    await expect(routeAfterGoogleSignIn({
      user: { uid: 'new-google', isAnonymous: false },
      loadRemoteProfile: async () => null,
      fallbackRoute: '/onboarding/age',
      storage,
    })).resolves.toBe('/onboarding/age');
    await expect(routeAfterGoogleSignIn({
      user: { uid: 'new-google', isAnonymous: false },
      loadRemoteProfile: async () => null,
      storage,
    })).resolves.toBe(ONBOARDING_ROUTE);
    expect(warn).toHaveBeenCalledWith(
      '[onboardingState] Failed to read local onboarding state after sign-in',
      expect.any(Error),
    );
  });

  it('still reports a local storage read failure at app launch so the caller can choose a route', async () => {
    const storage = memoryStorage();
    storage.getItem.mockRejectedValue(new Error('storage unavailable'));
    await expect(resolveLaunchRoute({ user: null, storage })).rejects.toThrow('storage unavailable');
  });
});
