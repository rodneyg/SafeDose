import { parseDoseInput, formatDoseNumber, concentrationFromDose, formatConcentration, formatDrawToText } from '..';

it('rejects numeric prefixes and nonfinite values', () => {
  expect(parseDoseInput('2.5 mg')).toBeNaN();
  expect(parseDoseInput('')).toBeNaN();
  expect(parseDoseInput('Infinity')).toBeNaN();
});
it('keeps fixed decimal formatting and planner handoff rounding', () => {
  expect(formatDoseNumber(0.12345, 2)).toBe('0.12');
  expect(formatDoseNumber(2, 3)).toBe('2.000');
  expect(concentrationFromDose(200, 1)).toBe(200);
});
it('formats marking logs', () => {
  expect(formatDrawToText({})).toBeNull();
  expect(formatDrawToText({ recommendedMarking: '10' })).toBeNull();
  expect(formatDrawToText({ recommendedMarking: '10', syringeType: 'Insulin' })).toBe('Draw to 10.00 units');
  expect(formatDrawToText({ recommendedMarking: '0.125', syringeType: 'Standard' })).toBe('Draw to 0.13 ml');
});
it('formats log concentration with original precision and suffixes', () => {
  expect(formatConcentration(1, 'mL', 1)).toBeNull();
  expect(formatConcentration(1, 'mg', 0)).toBeNull();
  expect(formatConcentration(1, 'mg', -1)).toBeNull();
  expect(formatConcentration(1, 'mg', 2)).toBe('0.5 mg/mL');
  expect(formatConcentration(200, 'mg', 1)).toBe('200 mg/mL');
  expect(formatConcentration(10, 'units', 1)).toBe('10 units/mL');
  expect(formatConcentration(1, 'mcg', 3)).toBe('0.333 mcg/mL');
});
it('returns null instead of throwing for malformed saved log values', () => {
  expect(formatDrawToText({ recommendedMarking: 'abc', syringeType: 'Insulin' })).toBeNull();
  expect(formatDrawToText({ recommendedMarking: '10 units', syringeType: 'Standard' })).toBeNull();
  expect(formatConcentration(NaN, 'mg', 1)).toBeNull();
  expect(formatConcentration(Infinity, 'mg', 1)).toBeNull();
  expect(formatConcentration(1, 'mg', Infinity)).toBeNull();
  expect(formatConcentration(1, 'mg', NaN)).toBeNull();
});
it('never shows a zero or negative strength or draw target from a saved log', () => {
  expect(formatConcentration(0, 'mg', 1)).toBeNull();
  expect(formatConcentration(-5, 'mg', 1)).toBeNull();
  expect(formatConcentration(0.0001, 'mg', 1)).toBe('<0.001 mg/mL');
  expect(formatConcentration(0.0004, 'mcg', 1)).toBe('<0.001 mcg/mL');
  expect(formatConcentration(0.0005, 'mcg', 1)).toBe('0.001 mcg/mL');
  expect(formatDrawToText({ recommendedMarking: '0', syringeType: 'Insulin' })).toBeNull();
  expect(formatDrawToText({ recommendedMarking: '-1', syringeType: 'Standard' })).toBeNull();
});
