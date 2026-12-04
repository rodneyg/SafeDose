## Screenshots

Not captured: this task explicitly prohibits browser use. The behavior is covered by a component test.

## Recordings

Not captured: this task explicitly prohibits browser use. The interaction is covered by a component test.

## What changed

Manual dose entry now tells a new user to select the format shown on their vial label when that required choice is missing.

## Before / After

Before: the first-dose flow disabled Next when neither vial-label format was selected, but it did not explain what was required.

After: the same safe block remains, with a visible and accessible message that explains how to continue. The message clears after a format is selected.

## Alignment

This fixes a proven dead end on the first manual dose calculation. It was prioritized because every new manual-entry user can reach this required choice before seeing a result.

## Changelog

### Fixed

- Explain the required vial-label selection during manual dose entry.

## Testing

- `git diff --check`
- Focused Jest coverage added for the blocked and selected states.
- `npm test -- --runInBand components/ManualEntryScreen.invalid-input.test.tsx` could not run because dependencies were absent.
- `npm ci --ignore-scripts` could not restore dependencies because the checked-in lockfile is out of sync with `package.json`.
- `npm install --ignore-scripts --package-lock=false --legacy-peer-deps` was blocked by an HTTP 403 from the package registry.
