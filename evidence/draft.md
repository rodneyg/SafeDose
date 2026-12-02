## Screenshots

Not captured. This change fixes limit enforcement without changing the modal's visual design, and the required test dependencies could not be installed because the package registry returned HTTP 403.

## Recordings

Not captured. The repository's test dependencies are unavailable in this environment, so the interaction could not be run safely.

## What changed

- Enforce the configured monthly dose-log limit before saving another log.
- Update coverage to prove that dose 10 saves and dose 11 opens the existing soft wall for guests and Photo Scan subscribers.
- Add a changelog entry.

## Before / After

Before: an account with 10 saved doses could save an eleventh dose even though its monthly limit was 10.

After: the tenth dose still saves, and the eleventh attempt follows the existing continue-without-saving upgrade flow.

## Alignment

This is the smallest shippable correction for #270. The scan wall and dose-log modal already exist, so this change closes the remaining off-by-one gap without changing pricing or checkout behavior.

## Changelog

### Fixed

- Enforce the ten-dose monthly save limit before showing the existing soft upgrade wall.

## Testing

- `git diff --check`
- `npm test -- --runInBand lib/hooks/useLogUsageTracking.anonymous.test.ts lib/hooks/useLogUsageTracking.account-race.test.tsx components/LogLimitModal.test.tsx` (blocked because Jest is not installed)
- `npm ci --ignore-scripts` (blocked because the package registry returned HTTP 403)

Fixes #270
