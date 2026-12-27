import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { UserProfileProvider, useUserProfile, withTimeout } from './UserProfileContext';
import { useAuth } from './AuthContext';
import { setDocWithEnv } from '../lib/firestoreWithEnv';
import {
  ANALYTICS_EVENTS,
  logAnalyticsEvent,
  setPersonalizationUserProperties,
} from '../lib/analytics';
import { WarningLevel } from '../types/userProfile';

jest.mock('./AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/firebase', () => ({ db: {}, getDbInstance: async () => ({}) }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_db, _collection, uid) => ({ uid })),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
}));
jest.mock('../lib/firestoreWithEnv', () => ({ setDocWithEnv: jest.fn() }));
jest.mock('../lib/analytics', () => ({
  logAnalyticsEvent: jest.fn(),
  setPersonalizationUserProperties: jest.fn(),
  ANALYTICS_EVENTS: {
    PROFILE_BACKED_UP: 'profile_backed_up',
    PROFILE_BACKUP_FAILED: 'profile_backup_failed',
    PROFILE_SAVED_FIREBASE: 'profile_saved_firebase',
    PROFILE_SAVE_FIREBASE_FAILED: 'profile_save_firebase_failed',
    PROFILE_SAVED_LOCAL_ONLY: 'profile_saved_local_only',
  },
}));

const profile = {
  isLicensedProfessional: false,
  isProfessionalAthlete: false,
  isPersonalUse: true,
  isCosmeticUse: false,
  isPerformanceUse: false,
  isRecoveryUse: false,
  dateCreated: '2026-01-01T00:00:00.000Z',
};

describe('withTimeout', () => {
  afterEach(() => jest.useRealTimers());

  it('clears its timer when the operation finishes first', async () => {
    jest.useFakeTimers();

    await expect(withTimeout(Promise.resolve('saved'), 10000, 'timed out')).resolves.toBe('saved');

    expect(jest.getTimerCount()).toBe(0);
  });

  it('rejects at the deadline without leaving a timer behind', async () => {
    jest.useFakeTimers();
    const operation = withTimeout(new Promise<never>(() => {}), 10000, 'timed out');

    jest.advanceTimersByTime(10000);

    await expect(operation).rejects.toThrow('timed out');
    expect(jest.getTimerCount()).toBe(0);
  });
});

let observed: ReturnType<typeof useUserProfile> | undefined;

function Probe() {
  observed = useUserProfile();
  return null;
}

async function renderProvider() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<UserProfileProvider><Probe /></UserProfileProvider>);
  });
  return tree;
}

describe('UserProfileProvider', () => {
  let tree: ReactTestRenderer | undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({ user: null });
    (getDoc as jest.Mock).mockResolvedValue({ exists: () => false });
    (setDoc as jest.Mock).mockResolvedValue(undefined);
    (setDocWithEnv as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.removeItem as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => {
    act(() => tree?.unmount());
    tree = undefined;
    observed = undefined;
  });

  it('requires consumers to be rendered inside the provider', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => create(<Probe />)).toThrow('useUserProfile must be used within a UserProfileProvider');
    consoleError.mockRestore();
  });

  it('loads a signed-out profile from local storage and derives its safety messaging', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify(profile));

    tree = await renderProvider();

    expect(observed).toMatchObject({
      profile,
      isLoading: false,
      warningLevel: WarningLevel.MODERATE,
      disclaimerText: 'Personal use: Double-check calculations and consult your healthcare provider.',
    });
    expect(getDoc).not.toHaveBeenCalled();
    expect(setPersonalizationUserProperties).toHaveBeenCalledWith(profile);
  });

  it('saves locally and records the local-only branch when signed out', async () => {
    tree = await renderProvider();

    await act(async () => observed!.saveProfile(profile));

    expect(AsyncStorage.setItem).toHaveBeenCalledWith('userProfile', JSON.stringify(profile));
    expect(setDocWithEnv).not.toHaveBeenCalled();
    expect(logAnalyticsEvent).toHaveBeenCalledWith(
      ANALYTICS_EVENTS.PROFILE_SAVED_LOCAL_ONLY,
      expect.objectContaining({ isPersonalUse: true }),
    );
    expect(observed?.profile).toEqual(profile);
  });

  it('adds the current user ID and saves an authenticated profile to Firebase', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: { uid: 'user-1', isAnonymous: false } });
    (getDoc as jest.Mock)
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValue({ exists: () => true });
    tree = await renderProvider();

    await act(async () => observed!.saveProfile(profile));

    const savedProfile = { ...profile, userId: 'user-1' };
    expect(doc).toHaveBeenCalledWith({}, 'userProfiles', 'user-1');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('userProfile', JSON.stringify(savedProfile));
    expect(setDocWithEnv).toHaveBeenCalledWith({ uid: 'user-1' }, savedProfile);
    expect(logAnalyticsEvent).toHaveBeenCalledWith(
      ANALYTICS_EVENTS.PROFILE_SAVED_FIREBASE,
      expect.objectContaining({ userId: 'user-1', userType: 'authenticated' }),
    );
    expect(observed?.profile).toEqual(savedProfile);
  });

  it('keeps a local save when Firebase rejects it and reports the failure', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: { uid: 'anonymous-1', isAnonymous: true } });
    (setDocWithEnv as jest.Mock).mockRejectedValue(new Error('offline'));
    tree = await renderProvider();

    await act(async () => observed!.saveProfile(profile));

    expect(observed?.profile).toEqual({ ...profile, userId: 'anonymous-1' });
    expect(logAnalyticsEvent).toHaveBeenCalledWith(
      ANALYTICS_EVENTS.PROFILE_SAVE_FIREBASE_FAILED,
      expect.objectContaining({ error: 'offline' }),
    );
  });

  it('clears local and Firebase data for a signed-in user', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: { uid: 'user-1', isAnonymous: false } });
    (getDoc as jest.Mock)
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValue({ exists: () => true });
    tree = await renderProvider();
    await act(async () => observed!.saveProfile(profile));

    await act(async () => observed!.clearProfile());

    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('userProfile');
    expect(setDoc).toHaveBeenCalledWith({ uid: 'user-1' }, {}, { merge: false });
    expect(observed?.profile).toBeNull();
    expect(observed?.warningLevel).toBe(WarningLevel.STRICT);
  });
});
