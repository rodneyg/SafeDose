import { getLeastRecentlyUsedSite, wasSiteUsedRecently } from './injectionSites';
import type { DoseLog, InjectionSite } from '../types/doseLog';

// Fixed clock so the 7 day rotation warning is tested at its exact edge.
const NOW = new Date('2026-06-15T12:00:00.000Z');

const log = (site: InjectionSite | undefined, timestamp: string, id = 'log'): DoseLog => ({
  id,
  substanceName: 'Test Substance',
  doseValue: 10,
  unit: 'mg',
  calculatedVolume: 0.5,
  injectionSite: site,
  timestamp,
});

// Same local-calendar arithmetic the helper uses, so DST cannot skew the edge.
const daysBeforeNow = (days: number) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - days);
  return d;
};

describe('wasSiteUsedRecently with a fixed clock', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('treats a dose exactly at the cutoff as not recent', () => {
    const atCutoff = daysBeforeNow(7).toISOString();
    expect(wasSiteUsedRecently('abdomen_L', [log('abdomen_L', atCutoff)], 7)).toBe(false);
  });

  it('treats a dose one millisecond inside the cutoff as recent', () => {
    const inside = new Date(daysBeforeNow(7).getTime() + 1).toISOString();
    expect(wasSiteUsedRecently('abdomen_L', [log('abdomen_L', inside)], 7)).toBe(true);
  });

  it('defaults to a 7 day window when no threshold is given', () => {
    const inside = new Date(daysBeforeNow(7).getTime() + 1).toISOString();
    const outside = daysBeforeNow(8).toISOString();
    expect(wasSiteUsedRecently('thigh_R', [log('thigh_R', inside)])).toBe(true);
    expect(wasSiteUsedRecently('thigh_R', [log('thigh_R', outside)])).toBe(false);
  });

  it('honors a custom threshold', () => {
    const twoDaysAgo = daysBeforeNow(2).toISOString();
    expect(wasSiteUsedRecently('arm_L', [log('arm_L', twoDaysAgo)], 1)).toBe(false);
    expect(wasSiteUsedRecently('arm_L', [log('arm_L', twoDaysAgo)], 3)).toBe(true);
  });

  it('does not flag a site whose only log has a corrupt timestamp', () => {
    expect(() => wasSiteUsedRecently('glute_L', [log('glute_L', 'not-a-date')], 7)).not.toThrow();
    expect(wasSiteUsedRecently('glute_L', [log('glute_L', 'not-a-date')], 7)).toBe(false);
  });

  it('still flags a recent valid log listed after a corrupt one', () => {
    const history = [log('glute_R', 'not-a-date', 'bad'), log('glute_R', daysBeforeNow(1).toISOString(), 'good')];
    expect(wasSiteUsedRecently('glute_R', history, 7)).toBe(true);
  });

  it('ignores recent logs that have no injection site', () => {
    const history = [log(undefined, daysBeforeNow(1).toISOString())];
    expect(wasSiteUsedRecently('abdomen_R', history, 7)).toBe(false);
  });
});

describe('getLeastRecentlyUsedSite edge inputs', () => {
  it('suggests a site whose only log is corrupt, since it has no known use', () => {
    const sites: InjectionSite[] = ['abdomen_L', 'abdomen_R', 'thigh_L', 'thigh_R', 'glute_L', 'glute_R', 'arm_L'];
    const history = [
      ...sites.map((site, i) => log(site, daysBeforeNow(i + 1).toISOString(), `ok-${site}`)),
      log('arm_R', 'not-a-date', 'bad-arm_R'),
    ];
    expect(getLeastRecentlyUsedSite(history)).toBe('arm_R');
  });

  it('ignores logs without an injection site when looking for unused sites', () => {
    const history = [log(undefined, daysBeforeNow(1).toISOString())];
    expect(getLeastRecentlyUsedSite(history)).toBe('abdomen_L');
  });
});
