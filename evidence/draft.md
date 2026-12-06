## Screenshots

Not captured: this task expressly prohibits browser use. The small copy change is covered by the focused component test.

## Recordings

Not captured: this task expressly prohibits browser use. The route transition is covered by the focused component test.

## Purpose

Remove a camera-dependent detour between onboarding and a new user's first dose calculation.

## Alignment

This addresses the highest-friction defect found in the first-launch path: optional protocol setup forced users into scanning even though manual calculation already exists and is the direct activation path.

## Problem

Declining optional protocol setup, or continuing after saving one, opened the first-scan flow. That added camera permission, scan availability, scan limits, and another prompt before a user could calculate a dose.

## Before

The protocol setup exits said they would continue to scan and routed to `startScan=true`.

## Now

The exits clearly offer the first calculation and route to `startManual=true`, opening the dose form directly.

## Reasoning

Reasoning as of 2026-12-06 00:18 ET. Reusing the existing manual-entry deep link is smaller and safer than changing scan gates or calculator behavior.

Proof: focused route assertions were updated for declining setup, continuing after saving, and retrying after a save failure.
README: not needed, this changes onboarding navigation and button copy without changing installation or documented usage.

## What changed

Changed optional protocol exits to open manual dose entry and renamed the actions to describe the user's goal.

## Changelog

### Improved

- New users can start their first dose calculation directly after optional protocol setup.

## Testing

- `git diff --check`
- `npm test -- --runInBand components/ProtocolSetup.test.tsx components/GuestPersonalizationSkip.test.tsx` (could not start because dependencies are not installed)
