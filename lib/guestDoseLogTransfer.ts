import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuth, type User } from 'firebase/auth';
import type { DoseLog } from '../types/doseLog';
import { sortLogsNewestFirst } from './doseLogTimestamp';
import { FREE_SCAN_LIMIT } from './plans';

export const PENDING_GUEST_DOSE_UID_KEY = 'pending_guest_dose_uid';

function currentMonthStart(): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

async function transferGuestScanUsage(guestUid: string, accountUid: string): Promise<void> {
  const start = currentMonthStart();
  const [guestValue, accountValue] = await Promise.all([
    AsyncStorage.getItem(`usage_${guestUid}`),
    AsyncStorage.getItem(`usage_${accountUid}`),
  ]);
  let guest: { scansUsed?: number; lastReset?: string } | null = null;
  let account: { scansUsed?: number; lastReset?: string } | null = null;
  try { guest = guestValue ? JSON.parse(guestValue) : null; } catch { return; }
  try { account = accountValue ? JSON.parse(accountValue) : null; } catch { account = null; }
  if (!guest || !guest.lastReset || guest.lastReset < start) return;
  const accountScans = account && account.lastReset && account.lastReset >= start
    ? Number(account.scansUsed) || 0
    : 0;
  const guestScans = Number(guest.scansUsed) || 0;
  await AsyncStorage.setItem(`usage_${accountUid}`, JSON.stringify({
    scansUsed: Math.min(FREE_SCAN_LIMIT, accountScans + guestScans),
    lastReset: start,
  }));
}

function parseStoredLogs(value: string | null): DoseLog[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((log): log is DoseLog => !!log && typeof log === 'object' && typeof log.id === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Preserve a device guest key across redirect based Google sign in. */
export async function rememberGuestDoseLogs(user: User | null | undefined): Promise<void> {
  if (!user?.isAnonymous || !user.uid) return;
  await AsyncStorage.setItem(PENDING_GUEST_DOSE_UID_KEY, user.uid);
}

/** Copy only this device's anonymous logs to the signed in user's local key. */
export async function transferGuestDoseLogs(user: User | null | undefined): Promise<void> {
  if (!user || user.isAnonymous || !user.uid) return;
  const guestUid = await AsyncStorage.getItem(PENDING_GUEST_DOSE_UID_KEY);
  if (!guestUid || guestUid === user.uid) return;
  // Firebase replaces currentUser before the popup promise resolves. Refuse a
  // stale marker if auth currently belongs to a different signed-in account.
  const currentUser = getAuth().currentUser;
  if (currentUser && currentUser.uid !== user.uid) return;
  const guestKey = `dose_logs_${guestUid}`;
  const accountKey = `dose_logs_${user.uid}`;
  const [guestData, accountData] = await Promise.all([AsyncStorage.getItem(guestKey), AsyncStorage.getItem(accountKey)]);
  const guestLogs = parseStoredLogs(guestData);
  const accountLogs = parseStoredLogs(accountData);
  const merged = new Map<string, DoseLog>();
  accountLogs.forEach(log => merged.set(log.id, log));
  guestLogs.forEach(log => { if (!merged.has(log.id)) merged.set(log.id, { ...log, userId: user.uid }); });
  const sorted = sortLogsNewestFirst(Array.from(merged.values())).slice(0, 100);
  if (sorted.length > 0) await AsyncStorage.setItem(accountKey, JSON.stringify(sorted));
  await transferGuestScanUsage(guestUid, user.uid);
  await AsyncStorage.removeItem(PENDING_GUEST_DOSE_UID_KEY);
}
