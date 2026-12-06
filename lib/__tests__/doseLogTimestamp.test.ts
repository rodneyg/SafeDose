import {
  BACKDATE_LIMIT_DAYS,
  compareLogsNewestFirst,
  formatLogDate,
  parseLocalDateTimeInput,
  resolveDoseTimestamp,
  sortLogsNewestFirst,
  timestampErrorMessage,
} from '../doseLogTimestamp';

// TZ is pinned to America/Detroit by jest.global-setup.js so DST cases stay active.

const now = new Date('2026-11-24T12:00:00.000Z');

describe('resolveDoseTimestamp', () => {
  it('uses now when no time is given', () => {
    expect(resolveDoseTimestamp(undefined, now)).toEqual({ ok: true, iso: now.toISOString() });
    expect(resolveDoseTimestamp('', now)).toEqual({ ok: true, iso: now.toISOString() });
  });

  it('keeps an earlier time as the log timestamp', () => {
    expect(resolveDoseTimestamp('2026-11-23T08:30:00.000Z', now)).toEqual({
      ok: true,
      iso: '2026-11-23T08:30:00.000Z',
    });
  });

  it('rejects a future time', () => {
    expect(resolveDoseTimestamp('2026-11-24T13:00:00.000Z', now)).toEqual({ ok: false, reason: 'future' });
  });

  it('never saves a time past now when inside the clock slack', () => {
    const r = resolveDoseTimestamp('2026-11-24T12:00:30.000Z', now);
    expect(r).toEqual({ ok: true, iso: now.toISOString() });
  });

  it('allows exactly 30 days back and rejects older', () => {
    expect(resolveDoseTimestamp('2026-10-25T12:00:00.000Z', now).ok).toBe(true);
    expect(resolveDoseTimestamp('2026-10-25T11:59:00.000Z', now)).toEqual({ ok: false, reason: 'too_old' });
  });

  it('rejects text that is not a date', () => {
    expect(resolveDoseTimestamp('not a date', now)).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('parseLocalDateTimeInput', () => {
  it('treats blank as now', () => {
    expect(parseLocalDateTimeInput('   ')).toBeUndefined();
  });

  it('parses local date and time in the process timezone', () => {
    const iso = parseLocalDateTimeInput('2026-11-23 08:30');
    expect(iso).toBe(new Date(2026, 10, 23, 8, 30).toISOString());
  });

  it('rejects a local time skipped by the spring DST transition', () => {
    expect(parseLocalDateTimeInput('2026-03-08 02:30')).toBeNull();
  });

  it('rejects a local time repeated by the fall DST transition', () => {
    expect(parseLocalDateTimeInput('2026-11-01 01:30')).toBeNull();
  });

  it('returns null for bad or impossible input', () => {
    expect(parseLocalDateTimeInput('11/23/2026')).toBeNull();
    expect(parseLocalDateTimeInput('2026-02-31 08:30')).toBeNull();
    expect(parseLocalDateTimeInput('2026-11-23 25:00')).toBeNull();
  });
});

describe('sortLogsNewestFirst', () => {
  it('keeps the newest dose when an unreadable timestamp is last at the 100 entry cap', () => {
    const validLogs = Array.from({ length: 100 }, (_, index) => ({
      id: `valid-${index}`,
      timestamp: new Date(Date.UTC(2026, 0, 1) + index * 60_000).toISOString(),
    }));
    const newestDose = { id: 'newest-dose', timestamp: '2026-02-01T00:00:00.000Z' };
    const cachedLogs = [...validLogs, { id: 'unreadable', timestamp: 'not-a-date' }];
    const persistedLogs = sortLogsNewestFirst([...cachedLogs, newestDose]).slice(0, 100);

    expect(persistedLogs).toHaveLength(100);
    expect(persistedLogs[0]).toEqual(newestDose);
    expect(persistedLogs.some((log) => log.id === 'unreadable')).toBe(false);
    expect(persistedLogs.filter((log) => log.id.startsWith('valid-'))).toHaveLength(99);
  });

  it('orders by timestamp so a backdated log sits in its place', () => {
    const logs = [
      { id: 'newest', timestamp: '2026-11-24T10:00:00.000Z' },
      { id: 'backdated', timestamp: '2026-11-22T09:00:00.000Z' },
      { id: 'middle', timestamp: '2026-11-23T09:00:00.000Z' },
    ];
    const sorted = sortLogsNewestFirst(logs);
    expect(sorted.map((l) => l.id)).toEqual(['newest', 'middle', 'backdated']);
    expect(logs[0].id).toBe('newest'); // input not mutated
  });
});

describe('timestampErrorMessage', () => {
  it('gives a clear message for each rejection reason', () => {
    expect(timestampErrorMessage('future')).toBe('The time cannot be in the future.');
    expect(timestampErrorMessage('too_old')).toBe(`You can log a dose from the last ${BACKDATE_LIMIT_DAYS} days.`);
    expect(timestampErrorMessage('invalid')).toContain('YYYY-MM-DD HH:MM');
  });
});

describe('compareLogsNewestFirst', () => {
  const at = (timestamp: string) => ({ timestamp });

  it('puts the later timestamp first', () => {
    expect(compareLogsNewestFirst(at('2026-11-24T10:00:00.000Z'), at('2026-11-24T09:00:00.000Z'))).toBeLessThan(0);
    expect(compareLogsNewestFirst(at('2026-11-24T09:00:00.000Z'), at('2026-11-24T10:00:00.000Z'))).toBeGreaterThan(0);
  });

  it('treats equal timestamps as tied', () => {
    expect(compareLogsNewestFirst(at('2026-11-24T10:00:00.000Z'), at('2026-11-24T10:00:00.000Z'))).toBe(0);
  });

  it('sorts an unreadable timestamp after a readable one and ties two unreadable ones', () => {
    expect(compareLogsNewestFirst(at('nope'), at('2026-11-24T10:00:00.000Z'))).toBe(1);
    expect(compareLogsNewestFirst(at('2026-11-24T10:00:00.000Z'), at('nope'))).toBe(-1);
    expect(compareLogsNewestFirst(at('nope'), at('also bad'))).toBe(0);
  });

  it('does not change the input array when sorting', () => {
    const logs = [at('2026-11-24T08:00:00.000Z'), at('2026-11-24T10:00:00.000Z')];
    const sorted = sortLogsNewestFirst(logs);
    expect(sorted[0].timestamp).toBe('2026-11-24T10:00:00.000Z');
    expect(logs[0].timestamp).toBe('2026-11-24T08:00:00.000Z');
  });
});

describe('formatLogDate', () => {
  it('formats a readable timestamp as a local date', () => {
    expect(formatLogDate('2026-11-24T12:00:00.000Z')).toBe(new Date('2026-11-24T12:00:00.000Z').toLocaleDateString());
  });

  it('shows a plain label for an unreadable timestamp instead of Invalid Date', () => {
    expect(formatLogDate('not a date')).toBe('Unknown date');
    expect(formatLogDate('')).toBe('Unknown date');
  });
});
