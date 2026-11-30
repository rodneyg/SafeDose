const { getCalculatedVolumeDifference } = require('../evaluation-validator');

const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');

it('runs the standalone evaluator and reports unsupported cases separately', () => {
  const script = resolve(__dirname, '../validate-evals.js');
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });

  if (result.error) throw result.error;
  expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
  expect(result.stdout).toContain('Passed: 7');
  expect(result.stdout).toContain('Failed: 0');
  expect(result.stdout).toContain('Skipped: 5');
});

describe('expected calculatedVolume validation', () => {
  it('rejects a missing expected calculatedVolume', () => {
    expect(getCalculatedVolumeDifference(undefined, 1)).toMatch(/finite number or null/);
  });

  it('rejects a string expected calculatedVolume', () => {
    expect(getCalculatedVolumeDifference('1', 1)).toMatch(/finite number or null/);
  });

  it('keeps explicit null expectations exact', () => {
    expect(getCalculatedVolumeDifference(null, null)).toBeNull();
    expect(getCalculatedVolumeDifference(null, 1)).toMatch(/expected null, got 1/);
  });

  it('accepts finite numbers within the existing tolerance', () => {
    expect(getCalculatedVolumeDifference(1, 1.0005)).toBeNull();
    expect(getCalculatedVolumeDifference(1, 1.002)).toMatch(/expected 1, got 1.002/);
  });
});
