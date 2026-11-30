function getCalculatedVolumeDifference(expectedVolume, actualVolume) {
  if (expectedVolume !== null && (typeof expectedVolume !== 'number' || !Number.isFinite(expectedVolume))) {
    return `calculatedVolume: expected a finite number or null, got ${expectedVolume}`;
  }

  if (expectedVolume === null || actualVolume === null) {
    return expectedVolume === actualVolume
      ? null
      : `calculatedVolume: expected ${expectedVolume}, got ${actualVolume}`;
  }

  return Math.abs(actualVolume - expectedVolume) > 0.001
    ? `calculatedVolume: expected ${expectedVolume}, got ${actualVolume}`
    : null;
}

module.exports = { getCalculatedVolumeDifference };
