import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuth } from 'firebase/auth';
import { rememberGuestDoseLogs, transferGuestDoseLogs, PENDING_GUEST_DOSE_UID_KEY } from './guestDoseLogTransfer';

jest.mock('firebase/auth', () => ({ getAuth: jest.fn() }));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn(),
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const guest = { uid: 'guest-uid', isAnonymous: true } as any;
const account = { uid: 'account-uid', isAnonymous: false } as any;
const mockGetAuth = getAuth as jest.Mock;
const dose = (id: string, timestamp: string, userId?: string) => ({ id, timestamp, userId });

describe('guest dose log transfer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuth.mockReturnValue({ currentUser: account });
  });

  it('merges guest and account logs newest first, dedupes, and preserves the guest copy', async () => {
    storage.getItem.mockImplementation(async key => key === PENDING_GUEST_DOSE_UID_KEY ? 'guest-uid' : key === 'dose_logs_guest-uid'
      ? JSON.stringify([dose('shared', '2026-01-02T00:00:00Z'), dose('guest', '2026-01-03T00:00:00Z')])
      : JSON.stringify([dose('shared', '2026-01-02T00:00:00Z', 'account-uid'), dose('account', '2026-01-01T00:00:00Z', 'account-uid')]));
    await transferGuestDoseLogs(account);
    expect(storage.getItem).toHaveBeenCalledWith('dose_logs_guest-uid');
    expect(storage.getItem).toHaveBeenCalledWith('dose_logs_account-uid');
    expect(storage.setItem).toHaveBeenCalledWith('dose_logs_account-uid', JSON.stringify([
      dose('guest', '2026-01-03T00:00:00Z', 'account-uid'),
      dose('shared', '2026-01-02T00:00:00Z', 'account-uid'),
      dose('account', '2026-01-01T00:00:00Z', 'account-uid'),
    ]));
    expect(storage.removeItem).toHaveBeenCalledWith(PENDING_GUEST_DOSE_UID_KEY);
    expect(storage.removeItem).not.toHaveBeenCalledWith('dose_logs_guest-uid');
  });

  it('remembers an anonymous UID across a redirect reload', async () => {
    await rememberGuestDoseLogs(guest);
    expect(storage.setItem).toHaveBeenCalledWith(PENDING_GUEST_DOSE_UID_KEY, 'guest-uid');
    storage.getItem.mockImplementation(async key => key === PENDING_GUEST_DOSE_UID_KEY ? 'guest-uid' : key === 'dose_logs_guest-uid' ? JSON.stringify([dose('guest', '2026-01-01T00:00:00Z')]) : null);
    await transferGuestDoseLogs(account);
    expect(storage.setItem).toHaveBeenLastCalledWith('dose_logs_account-uid', JSON.stringify([dose('guest', '2026-01-01T00:00:00Z', 'account-uid')]));
  });

  it('carries current month guest scans into the signed in device allowance', async () => {
    const lastReset = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
    storage.getItem.mockImplementation(async key => {
      if (key === PENDING_GUEST_DOSE_UID_KEY) return 'guest-uid';
      if (key === 'usage_guest-uid') return JSON.stringify({ scansUsed: 2, lastReset });
      if (key === 'usage_account-uid') return JSON.stringify({ scansUsed: 1, lastReset });
      return null;
    });

    await transferGuestDoseLogs(account);

    expect(storage.setItem).toHaveBeenCalledWith('usage_account-uid', JSON.stringify({ scansUsed: 3, lastReset }));
    expect(storage.removeItem).toHaveBeenCalledWith(PENDING_GUEST_DOSE_UID_KEY);
  });

  it('does not transfer when Firebase auth belongs to a different account', async () => {
    mockGetAuth.mockReturnValue({ currentUser: { uid: 'other-account' } });
    storage.getItem.mockResolvedValue('guest-uid');
    await transferGuestDoseLogs(account);
    expect(storage.getItem).toHaveBeenCalledTimes(1);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it('does not read either account key when the pending source is another signed in user', async () => {
    storage.getItem.mockResolvedValue(null);
    await transferGuestDoseLogs(account);
    expect(storage.getItem).toHaveBeenCalledTimes(1);
    expect(storage.getItem).toHaveBeenCalledWith(PENDING_GUEST_DOSE_UID_KEY);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('does not transfer when an account signs in again without a pending guest', async () => {
    storage.getItem.mockResolvedValue(null);
    await transferGuestDoseLogs(account);
    await transferGuestDoseLogs(account);
    expect(storage.getItem).toHaveBeenCalledTimes(2);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('caps merged history at 100 logs', async () => {
    const logs = Array.from({ length: 101 }, (_, i) => dose(`guest-${i}`, new Date(2026, 0, 1, 0, i).toISOString()));
    storage.getItem.mockImplementation(async key => key === PENDING_GUEST_DOSE_UID_KEY ? 'guest-uid' : key === 'dose_logs_guest-uid' ? JSON.stringify(logs) : null);
    await transferGuestDoseLogs(account);
    const written = JSON.parse(storage.setItem.mock.calls[0][1]);
    expect(written).toHaveLength(100);
    expect(written[0].id).toBe('guest-100');
  });

  it('ignores corrupt guest data, still clears the marker and carries scan usage', async () => {
    const lastReset = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
    storage.getItem.mockImplementation(async key => {
      if (key === PENDING_GUEST_DOSE_UID_KEY) return 'guest-uid';
      if (key === 'dose_logs_guest-uid') return '{not json';
      if (key === 'dose_logs_account-uid') return JSON.stringify([dose('account', '2026-01-01T00:00:00Z', 'account-uid')]);
      if (key === 'usage_guest-uid') return JSON.stringify({ scansUsed: 1, lastReset });
      return null;
    });
    await expect(transferGuestDoseLogs(account)).resolves.toBeUndefined();
    expect(storage.setItem).toHaveBeenCalledWith('dose_logs_account-uid', JSON.stringify([dose('account', '2026-01-01T00:00:00Z', 'account-uid')]));
    expect(storage.setItem).toHaveBeenCalledWith('usage_account-uid', JSON.stringify({ scansUsed: 1, lastReset }));
    expect(storage.removeItem).toHaveBeenCalledWith(PENDING_GUEST_DOSE_UID_KEY);
  });

  it('keeps guest logs when the account copy is corrupt or not an array', async () => {
    for (const bad of ['{not json', '{"id":"x"}', 'null']) {
      jest.clearAllMocks();
      mockGetAuth.mockReturnValue({ currentUser: account });
      storage.getItem.mockImplementation(async key => key === PENDING_GUEST_DOSE_UID_KEY ? 'guest-uid'
        : key === 'dose_logs_guest-uid' ? JSON.stringify([dose('guest', '2026-01-01T00:00:00Z'), null, { timestamp: 'no id' }])
        : key === 'dose_logs_account-uid' ? bad : null);
      await transferGuestDoseLogs(account);
      expect(storage.setItem).toHaveBeenCalledWith('dose_logs_account-uid', JSON.stringify([dose('guest', '2026-01-01T00:00:00Z', 'account-uid')]));
      expect(storage.removeItem).toHaveBeenCalledWith(PENDING_GUEST_DOSE_UID_KEY);
    }
  });
});
