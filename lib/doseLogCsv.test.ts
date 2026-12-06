import { buildDoseLogCsv, escapeCsvCell, doseLogCsvFileName, DOSE_LOG_CSV_HEADER } from './doseLogCsv';
import { DoseLog } from '../types/doseLog';

const base: DoseLog = {
  id: '1',
  substanceName: 'Semaglutide',
  doseValue: 0.25,
  unit: 'mg',
  calculatedVolume: 0.1,
  syringeType: 'Insulin',
  injectionSite: 'abdomen_L',
  timestamp: '2026-11-20T15:30:00.000Z',
  notes: 'felt fine',
};

describe('escapeCsvCell', () => {
  it('leaves plain text alone and blanks empty values', () => {
    expect(escapeCsvCell('abc')).toBe('abc');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell('')).toBe('');
  });
  it('quotes commas, quotes and line breaks', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('one\ntwo')).toBe('"one\ntwo"');
  });
  it.each(['=1+1', '+5', '-2', '@SUM(A1)'])('guards formula start %p', (v) => {
    expect(escapeCsvCell(v).startsWith("'") || escapeCsvCell(v).startsWith('"\'')).toBe(true);
  });
  it('leaves tab-prefixed plain text unchanged', () => {
    expect(escapeCsvCell('\tx')).toBe('\tx');
  });
  it.each([' =1+1', '\t=1+1', '\v=1+1', '\f=1+1', '\u00a0=1+1', '\u200b=1+1', '\u200c=1+1', '\u200d=1+1', '\u2060=1+1', '\ufeff=1+1'])(
    'guards formulas after leading whitespace or controls in %p', value => {
      expect(escapeCsvCell(value)).toBe(`'${value}`);
    },
  );
  it('guards and quotes together', () => {
    expect(escapeCsvCell('=HYPERLINK("x","y")')).toBe('"\'=HYPERLINK(""x"",""y"")"');
  });
});

describe('buildDoseLogCsv', () => {
  it('writes the header and one row per log', () => {
    const csv = buildDoseLogCsv([base]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(DOSE_LOG_CSV_HEADER.join(','));
    expect(lines[1]).toBe('2026-11-20T15:30:00.000Z,Semaglutide,0.25,mg,Insulin,Abdomen Left,felt fine');
  });
  it('writes every log as its own row in input order', () => {
    const second = { ...base, id: '2', substanceName: 'BPC-157', timestamp: '2026-11-21T09:15:00.000Z', notes: 'second dose' };
    const lines = buildDoseLogCsv([base, second]).trim().split('\r\n');

    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('Semaglutide');
    expect(lines[2]).toContain('2026-11-21T09:15:00.000Z,BPC-157');
    expect(lines[2]).toContain('second dose');
  });
  it('leaves empty fields blank', () => {
    const csv = buildDoseLogCsv([{ ...base, syringeType: undefined, injectionSite: undefined, notes: undefined }]);
    expect(csv.trim().split('\r\n')[1]).toBe('2026-11-20T15:30:00.000Z,Semaglutide,0.25,mg,,,');
  });
  it('handles commas, quotes and formula notes in a row', () => {
    const csv = buildDoseLogCsv([{ ...base, substanceName: 'BPC, 157', notes: '=cmd|"x"' }]);
    expect(csv).toContain('"BPC, 157"');
    expect(csv).toContain('"\'=cmd|""x"""');
  });
  it('keeps a zero dose and guards a negative dose from spreadsheet formulas', () => {
    const zero = buildDoseLogCsv([{ ...base, doseValue: 0 }]).trim().split('\r\n')[1];
    expect(zero).toBe('2026-11-20T15:30:00.000Z,Semaglutide,0,mg,Insulin,Abdomen Left,felt fine');
    const negative = buildDoseLogCsv([{ ...base, doseValue: -1 }]).trim().split('\r\n')[1];
    expect(negative.split(',')[2]).toBe("'-1");
  });
  it('writes the raw id for an injection site with no label', () => {
    const csv = buildDoseLogCsv([{ ...base, injectionSite: 'retired_site' as DoseLog['injectionSite'] }]);
    expect(csv.trim().split('\r\n')[1]).toContain(',Insulin,retired_site,felt fine');
  });
  it('quotes a bare carriage return and guards a formula after one', () => {
    expect(escapeCsvCell('a\rb')).toBe('"a\rb"');
    expect(escapeCsvCell('\r=1+1')).toBe('"\'\r=1+1"');
  });
  it('gives only the header for no logs and blanks a bad date', () => {
    expect(buildDoseLogCsv([])).toBe(DOSE_LOG_CSV_HEADER.join(',') + '\r\n');
    expect(buildDoseLogCsv([{ ...base, timestamp: 'nope' }])).toContain('\r\n,Semaglutide');
  });
});

describe('doseLogCsvFileName', () => {
  it('uses the date', () => {
    expect(doseLogCsvFileName(new Date('2026-11-24T10:00:00Z'))).toBe('safedose-dose-log-2026-11-24.csv');
  });

  it('falls back to today for an invalid date instead of throwing', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T12:00:00Z'));
    try {
      expect(doseLogCsvFileName(new Date('not a date'))).toBe('safedose-dose-log-2026-12-06.csv');
    } finally {
      jest.useRealTimers();
    }
  });
});
