## Screenshots

Not applicable: test-only change.

## Recordings

Not applicable: no interaction or flow change.

## What changed

Use a unique valid IPv6 documentation address for each mocked billing request. This keeps shared endpoint rate limits from changing later failure-path assertions into unrelated 429 responses, even as the suite grows.

## Before / After

Before, the fixture generated IPv4 addresses whose final segment eventually exceeded the valid range. After, it generates unique IPv6 documentation addresses without that limit.

## Alignment

This is limited to the failing billing endpoint test path and does not change production billing behavior.

## Changelog

Not applicable: test-only change.

## Testing

- `npm test -- --runInBand api/__tests__/billing-failure-paths.test.js` (not run: Jest is unavailable because dependency installation is blocked by HTTP 403)
