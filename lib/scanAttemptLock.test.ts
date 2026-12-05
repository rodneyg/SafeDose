import { acquireScanAttempt } from './scanAttemptLock';

it('accepts one scan and ignores another tap until the first attempt ends', () => {
  const lock = { current: false };

  expect(acquireScanAttempt(lock, false)).toBe(true);
  expect(acquireScanAttempt(lock, false)).toBe(false);
  expect(lock.current).toBe(true);

  lock.current = false;
  expect(acquireScanAttempt(lock, false)).toBe(true);
});

it('ignores a tap while image processing is active', () => {
  expect(acquireScanAttempt({ current: false }, true)).toBe(false);
});
