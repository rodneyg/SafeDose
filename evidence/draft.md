## Screenshots

Not applicable. This change updates code and tests only.

## Recordings

Not applicable. This change updates code and tests only.

## What changed

Pricing now states that every Free account, including guests, gets three photo scans each month. The limit modal offers Upgrade and Keep using manual mode. Guest scan counts from the current month transfer to the signed in account on the same device. Server counts still win when they are higher. The scan attempt lock now has focused double tap coverage.

## Before / After

Before, pricing named guests only, the limit modal used Cancel, and signing in transferred dose logs but not the guest scan count cached on that device. After, pricing describes the shared Free allowance, the modal names the free manual path, and same device sign in carries the current month scan count forward.

## Alignment

This addresses the scan limit and conversion modal in task T-994841232299592121795516480555. Manual dose entry remains available. Prices, plan benefits, legal text, and store listings are unchanged.

## Changelog

### Improved

* Clarified the Free scan allowance and the limit modal actions.
* Preserved the current month guest scan count during sign in.

## Testing

* `./node_modules/.bin/jest components/LimitModal.test.tsx components/UntestedComponents.test.tsx lib/hooks/useUsageTracking.paywall.test.tsx lib/guestDoseLogTransfer.test.ts lib/scanAttemptLock.test.ts components/PhotoScanErrors.integration.test.tsx --runInBand --testTimeout=30000 --silent --forceExit` passed, 6 suites and 56 tests.
* `node -e "const p=require('./lib/plans'); if(p.FREE_SCAN_LIMIT!==3) process.exit(1); for(const a of [true,false]) { if(p.getLimitForPlan('free',a)!==3) process.exit(1); } if(p.hasScanCapacity(2,3)!==true||p.hasScanCapacity(3,3)!==false) process.exit(1); console.log('plan limit checks passed')"` passed.
* `git diff --check` passed.
