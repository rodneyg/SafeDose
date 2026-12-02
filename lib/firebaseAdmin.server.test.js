const mockCert = jest.fn((c) => ({ cert: c }));
const mockGetApp = jest.fn(() => 'existing-app');
const mockGetApps = jest.fn(() => []);
const mockInitializeApp = jest.fn(() => 'new-app');
const mockGetAuth = jest.fn((app) => ({ authFor: app }));
const mockGetFirestore = jest.fn((app) => ({ dbFor: app }));

jest.mock('firebase-admin/app', () => ({
  cert: mockCert,
  getApp: mockGetApp,
  getApps: mockGetApps,
  initializeApp: mockInitializeApp,
}));
jest.mock('firebase-admin/auth', () => ({ getAuth: mockGetAuth }));
jest.mock('firebase-admin/firestore', () => ({ getFirestore: mockGetFirestore }));

const { getBillingFirebase } = require('./firebaseAdmin.server');

describe('getBillingFirebase', () => {
  const saved = {};
  const keys = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];

  beforeEach(() => {
    keys.forEach((k) => { saved[k] = process.env[k]; });
    process.env.FIREBASE_PROJECT_ID = 'test-project';
    process.env.FIREBASE_CLIENT_EMAIL = 'billing@test-project.example';
    process.env.FIREBASE_PRIVATE_KEY = 'line1\\nline2';
    jest.clearAllMocks();
    mockGetApps.mockReturnValue([]);
  });

  afterEach(() => {
    keys.forEach((k) => {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    });
  });

  it.each(keys)('throws when %s is missing and does not initialize', (key) => {
    delete process.env[key];
    expect(() => getBillingFirebase()).toThrow('Firebase billing credentials are missing');
    expect(mockInitializeApp).not.toHaveBeenCalled();
  });

  it('throws when a credential is an empty string', () => {
    process.env.FIREBASE_PRIVATE_KEY = '';
    expect(() => getBillingFirebase()).toThrow('Firebase billing credentials are missing');
  });

  it('initializes a new app and turns escaped newlines in the private key into real ones', () => {
    const result = getBillingFirebase();
    expect(mockCert).toHaveBeenCalledWith({
      projectId: 'test-project',
      clientEmail: 'billing@test-project.example',
      privateKey: 'line1\nline2',
    });
    expect(mockInitializeApp).toHaveBeenCalledTimes(1);
    expect(mockGetAuth).toHaveBeenCalledWith('new-app');
    expect(mockGetFirestore).toHaveBeenCalledWith('new-app');
    expect(result).toEqual({ auth: { authFor: 'new-app' }, db: { dbFor: 'new-app' } });
  });

  it('reuses the existing app instead of initializing a second one', () => {
    mockGetApps.mockReturnValue(['existing-app']);
    const result = getBillingFirebase();
    expect(mockInitializeApp).not.toHaveBeenCalled();
    expect(mockGetApp).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ auth: { authFor: 'existing-app' }, db: { dbFor: 'existing-app' } });
  });
});
