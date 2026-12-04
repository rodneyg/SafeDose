## Screenshots

Not captured: this task prohibits browser use.

## Recordings

Not captured: this task prohibits browser use.

## What changed

The exhausted Photo Scan modal now labels its two paths as Upgrade and Keep using manual mode. Pricing now states that every Free account, including guests, gets three photo scans each month.

## Before / After

Before, the free path was labeled Cancel and pricing called out only guests. After, the modal names manual mode directly and pricing describes the shared Free account allowance.

## Alignment

This fixes the conversion gate named in task T-994841232299592121795516480555 without changing prices, plan benefits, legal text, or manual dose access.

## Changelog

### Improved

* Made the Photo Scan limit choices and Free account allowance clearer.

## Testing

* `node -e "const p=require('./lib/plans'); if(p.FREE_SCAN_LIMIT!==3) process.exit(1); for(const a of [true,false]) { if(p.getLimitForPlan('free',a)!==3) process.exit(1); } if(p.hasScanCapacity(2,3)!==true||p.hasScanCapacity(3,3)!==false) process.exit(1); console.log('plan limit checks passed')"`
* `git diff --check`
* Focused Jest command could not run because dependencies are not installed and registry access returned HTTP 403.
