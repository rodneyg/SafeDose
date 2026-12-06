# Draft pull request

## Screenshots

Not applicable: this reliability fix has no UI changes.

## Recordings

Not applicable: this reliability fix has no interaction changes.

## What changed

Reject malformed scan usage counts instead of treating them as zero. Add edge coverage for missing, nonnumeric, negative, fractional, infinite, string, and unsafe-integer counts.

## Before / After

Before, malformed values could be converted to zero and allow another scan. After, only nonnegative safe integers can have scan capacity.

## Alignment

This protects dosing trust by failing closed when scan usage data is corrupt, while keeping the change limited to reliability.

## Changelog

### Fixed

- Reject invalid photo-scan usage counts when checking capacity.

## Testing

- `node --check lib/plans.js`
- `git diff --check`
- Dependency-free Node assertions for valid, exhausted, unlimited, and malformed usage counts
- `npm test -- --runInBand lib/plans.test.js` could not start because dependencies are not installed in this checkout.
