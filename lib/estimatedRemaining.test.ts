import { estimatedRemaining, halfLifeHours } from './estimatedRemaining';
import type { DoseLog } from '../types/doseLog';
const dose = (doseValue: number, unit: string, timestamp: string) => ({ doseValue, unit, timestamp } as DoseLog);
const at = new Date('2026-01-02T00:00:00Z');
test('one dose halves after one half-life', () => {
  expect(estimatedRemaining([dose(10, 'mg', '2026-01-01T00:00:00Z')], at, 24, 'hours', 'mg')).toBeCloseTo(5);
});
test('sums earlier doses and excludes future doses', () => {
  expect(estimatedRemaining([dose(10, 'mg', '2026-01-01T00:00:00Z'), dose(4, 'mg', '2026-01-02T00:00:00Z'), dose(99, 'mg', '2026-01-03T00:00:00Z')], at, 1, 'days', 'mg')).toBeCloseTo(9);
});
test('converts days and mass units without combining incompatible units', () => {
  expect(halfLifeHours(2, 'days')).toBe(48);
  expect(estimatedRemaining([dose(1000, 'mcg', '2026-01-01T00:00:00Z'), dose(7, 'units', '2026-01-01T00:00:00Z')], at, 1, 'days', 'mg')).toBeCloseTo(0.5);
});
test('matches non-mass units without case or surrounding-space differences', () => {
  expect(estimatedRemaining([dose(10, 'units', '2026-01-02T00:00:00Z')], at, 24, 'hours', ' UNITS ')).toBe(10);
});
test('matches mass units without case or surrounding-space differences', () => {
  expect(estimatedRemaining([dose(10, ' MG ', '2026-01-02T00:00:00Z')], at, 24, 'hours', ' mg ')).toBe(10);
});
test('does not combine different non-mass units', () => {
  expect(estimatedRemaining([dose(10, 'units', '2026-01-02T00:00:00Z')], at, 24, 'hours', 'mL')).toBeNull();
});
test('does not report an estimate without a usable output unit or compatible dose', () => {
  const logs = [dose(10, 'mg', '2026-01-01T00:00:00Z')];
  expect(estimatedRemaining(logs, at, 24, 'hours', '')).toBeNull();
  expect(estimatedRemaining(logs, at, 24, 'hours', 'units')).toBeNull();
  expect(estimatedRemaining([dose(10, 'mg', '2026-01-03T00:00:00Z')], at, 24, 'hours', 'mg')).toBeNull();
});
test.each([undefined, 0, -1, NaN])('missing or invalid half-life %s hides estimate', value => {
  expect(estimatedRemaining([], at, value, 'hours', 'mg')).toBeNull();
});
test('ignores malformed timestamps and non-positive or non-finite doses', () => {
  const logs = [
    dose(10, 'mg', 'not-a-date'),
    dose(0, 'mg', '2026-01-01T00:00:00Z'),
    dose(-5, 'mg', '2026-01-01T00:00:00Z'),
    dose(NaN, 'mg', '2026-01-01T00:00:00Z'),
    dose(Infinity, 'mg', '2026-01-01T00:00:00Z'),
    dose(10, 'mg', '2026-01-01T00:00:00Z'),
  ];
  expect(estimatedRemaining(logs, at, 24, 'hours', 'mg')).toBeCloseTo(5);
});
test('returns null when every log is malformed or non-positive', () => {
  const logs = [dose(10, 'mg', 'not-a-date'), dose(0, 'mg', '2026-01-01T00:00:00Z')];
  expect(estimatedRemaining(logs, at, 24, 'hours', 'mg')).toBeNull();
});
test('an infinite half-life is not usable', () => {
  expect(halfLifeHours(Infinity, 'hours')).toBeNull();
  expect(estimatedRemaining([dose(10, 'mg', '2026-01-01T00:00:00Z')], at, Infinity, 'days', 'mg')).toBeNull();
});
test('ignores saved logs with a missing or non-string unit instead of throwing', () => {
  const logs = [
    { doseValue: 10, timestamp: '2026-01-01T00:00:00Z' } as DoseLog,
    { doseValue: 10, unit: null, timestamp: '2026-01-01T00:00:00Z' } as unknown as DoseLog,
    { doseValue: 10, unit: 5, timestamp: '2026-01-01T00:00:00Z' } as unknown as DoseLog,
    dose(10, 'mg', '2026-01-01T00:00:00Z'),
  ];
  expect(estimatedRemaining(logs, at, 24, 'hours', 'mg')).toBeCloseTo(5);
  expect(estimatedRemaining(logs.slice(0, 3), at, 24, 'hours', 'mg')).toBeNull();
});
