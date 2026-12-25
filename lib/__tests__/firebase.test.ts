import { getAnalytics } from 'firebase/analytics';
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { firebase: { projectId: 'unit-test-project' } } } },
}));
jest.mock('firebase/app', () => ({ initializeApp: jest.fn() }));
jest.mock('firebase/auth', () => ({ getAuth: jest.fn() }));
jest.mock('firebase/firestore', () => ({ getFirestore: jest.fn() }));
jest.mock('firebase/analytics', () => ({ getAnalytics: jest.fn() }));

function loadFirebase(): typeof import('../firebase') {
  let firebase!: typeof import('../firebase');
  jest.isolateModules(() => {
    firebase = jest.requireActual('../firebase');
  });
  return firebase;
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('lazily initializes one app and one instance for each service', async () => {
  const app = { name: 'unit-test-app' };
  const auth = { currentUser: null };
  const db = { type: 'firestore' };
  (initializeApp as jest.Mock).mockReturnValue(app);
  (getAuth as jest.Mock).mockReturnValue(auth);
  (getFirestore as jest.Mock).mockReturnValue(db);

  const firebase = loadFirebase();
  expect(initializeApp).not.toHaveBeenCalled();
  expect(getAuth).not.toHaveBeenCalled();
  expect(getFirestore).not.toHaveBeenCalled();
  expect(getAnalytics).not.toHaveBeenCalled();

  await expect(firebase.getAuthInstance()).resolves.toBe(auth);
  await expect(firebase.getDbInstance()).resolves.toBe(db);
  expect(initializeApp).toHaveBeenCalledTimes(1);
  expect(initializeApp).toHaveBeenCalledWith({ projectId: 'unit-test-project' });
  expect(getAuth).toHaveBeenCalledTimes(1);
  expect(getAuth).toHaveBeenCalledWith(app);
  expect(getFirestore).toHaveBeenCalledTimes(1);
  expect(getFirestore).toHaveBeenCalledWith(app);
});

it('retries app initialization after an error without caching a failed instance', async () => {
  const failure = new Error('Firebase unavailable');
  const app = { name: 'recovered-app' };
  const auth = { currentUser: null };
  (initializeApp as jest.Mock).mockImplementationOnce(() => { throw failure; }).mockReturnValue(app);
  (getAuth as jest.Mock).mockReturnValue(auth);

  const firebase = loadFirebase();
  await expect(firebase.getAuthInstance()).rejects.toBe(failure);
  expect(getAuth).not.toHaveBeenCalled();
  await expect(firebase.getAuthInstance()).resolves.toBe(auth);
  expect(initializeApp).toHaveBeenCalledTimes(2);
});

it('shares concurrent auth and database initialization', async () => {
  const app = { name: 'shared-app' };
  const auth = { currentUser: null };
  const db = { type: 'firestore' };
  (initializeApp as jest.Mock).mockReturnValue(app);
  (getAuth as jest.Mock).mockReturnValue(auth);
  (getFirestore as jest.Mock).mockReturnValue(db);
  const firebase = loadFirebase();

  const [authOne, authTwo, dbOne, dbTwo] = await Promise.all([
    firebase.getAuthInstance(), firebase.getAuthInstance(),
    firebase.getDbInstance(), firebase.getDbInstance(),
  ]);

  expect([authOne, authTwo]).toEqual([auth, auth]);
  expect([dbOne, dbTwo]).toEqual([db, db]);
  expect(initializeApp).toHaveBeenCalledTimes(1);
  expect(getAuth).toHaveBeenCalledTimes(1);
  expect(getFirestore).toHaveBeenCalledTimes(1);
});

it('skips analytics and app initialization when there is no browser', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: undefined });
  try {
    await expect(loadFirebase().getAnalyticsInstance()).resolves.toBeUndefined();
    expect(initializeApp).not.toHaveBeenCalled();
    expect(getAnalytics).not.toHaveBeenCalled();
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
