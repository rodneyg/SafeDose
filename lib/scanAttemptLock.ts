export type ScanAttemptLock = { current: boolean };

export function acquireScanAttempt(lock: ScanAttemptLock, isProcessing: boolean): boolean {
  if (lock.current || isProcessing) return false;
  lock.current = true;
  return true;
}
