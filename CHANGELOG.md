# Changelog

## 2026-11-30 to 2026-12-06

### New

- Added an information page for organizations considering SafeDose for care or education teams ([#817](https://github.com/rodneyg/SafeDose/pull/817)).
- Added upgrade-funnel analytics ([#847](https://github.com/rodneyg/SafeDose/pull/847)).
- Added search and social-sharing metadata ([#848](https://github.com/rodneyg/SafeDose/pull/848)).

### Improved

- Kept manual dose entry available when Photo Scan is offline or unavailable, and hardened Photo Scan checkout and large-image validation ([#816](https://github.com/rodneyg/SafeDose/pull/816), [#828](https://github.com/rodneyg/SafeDose/pull/828), [#846](https://github.com/rodneyg/SafeDose/pull/846)).
- Reduced friction in the first dose calculation and clarified manual vial-label entry ([#832](https://github.com/rodneyg/SafeDose/pull/832), [#880](https://github.com/rodneyg/SafeDose/pull/880), [#896](https://github.com/rodneyg/SafeDose/pull/896)).
- Clarified pricing and the free scan allowance, preserved guest scan counts during sign-in, and fixed subscription management ([#845](https://github.com/rodneyg/SafeDose/pull/845), [#849](https://github.com/rodneyg/SafeDose/pull/849), [#850](https://github.com/rodneyg/SafeDose/pull/850)).
- Improved accessibility labels, focus behavior, and mobile touch targets ([#840](https://github.com/rodneyg/SafeDose/pull/840), [#873](https://github.com/rodneyg/SafeDose/pull/873), [#879](https://github.com/rodneyg/SafeDose/pull/879)).
- Updated the public feature documentation ([#836](https://github.com/rodneyg/SafeDose/pull/836)).

### Fixed

- Rejected impossible birth dates instead of silently shifting them to another day ([#925](https://github.com/rodneyg/SafeDose/pull/925)).
- Made dose-log CSV exports fall back to today's date when the supplied export date is invalid ([#924](https://github.com/rodneyg/SafeDose/pull/924)).
- Recovered safely from corrupt saved sign-up prompt state ([#893](https://github.com/rodneyg/SafeDose/pull/893)).
- Made vial-supply and remaining-dose estimates reject malformed values, incompatible units, future doses, and unreadable timestamps ([#829](https://github.com/rodneyg/SafeDose/pull/829), [#837](https://github.com/rodneyg/SafeDose/pull/837), [#838](https://github.com/rodneyg/SafeDose/pull/838), [#839](https://github.com/rodneyg/SafeDose/pull/839), [#843](https://github.com/rodneyg/SafeDose/pull/843), [#844](https://github.com/rodneyg/SafeDose/pull/844), [#889](https://github.com/rodneyg/SafeDose/pull/889), [#890](https://github.com/rodneyg/SafeDose/pull/890), [#892](https://github.com/rodneyg/SafeDose/pull/892)).
- Kept unreadable dose dates last in merged history and rejected ambiguous local dose-log times during daylight-saving transitions ([#821](https://github.com/rodneyg/SafeDose/pull/821), [#826](https://github.com/rodneyg/SafeDose/pull/826), [#841](https://github.com/rodneyg/SafeDose/pull/841), [#854](https://github.com/rodneyg/SafeDose/pull/854)).
- Rejected malformed or duplicate syringe marking lists ([#835](https://github.com/rodneyg/SafeDose/pull/835)).
- Fixed Jest and web-export reliability issues and resolved outstanding implementation notes in scan, onboarding, and dose-entry code ([#825](https://github.com/rodneyg/SafeDose/pull/825), [#831](https://github.com/rodneyg/SafeDose/pull/831), [#851](https://github.com/rodneyg/SafeDose/pull/851), [#852](https://github.com/rodneyg/SafeDose/pull/852), [#881](https://github.com/rodneyg/SafeDose/pull/881), [#882](https://github.com/rodneyg/SafeDose/pull/882)).

### Engineering

- Expanded regression coverage across dose logging, personalized dosing, reconstitution, subscriptions, onboarding, account state, pricing, feedback, error handling, and shared UI ([#820](https://github.com/rodneyg/SafeDose/pull/820), [#822](https://github.com/rodneyg/SafeDose/pull/822), [#824](https://github.com/rodneyg/SafeDose/pull/824), [#830](https://github.com/rodneyg/SafeDose/pull/830), [#834](https://github.com/rodneyg/SafeDose/pull/834), [#853](https://github.com/rodneyg/SafeDose/pull/853), [#855](https://github.com/rodneyg/SafeDose/pull/855), [#856](https://github.com/rodneyg/SafeDose/pull/856), [#857](https://github.com/rodneyg/SafeDose/pull/857), [#858](https://github.com/rodneyg/SafeDose/pull/858), [#859](https://github.com/rodneyg/SafeDose/pull/859), [#860](https://github.com/rodneyg/SafeDose/pull/860), [#861](https://github.com/rodneyg/SafeDose/pull/861), [#863](https://github.com/rodneyg/SafeDose/pull/863), [#864](https://github.com/rodneyg/SafeDose/pull/864), [#865](https://github.com/rodneyg/SafeDose/pull/865), [#866](https://github.com/rodneyg/SafeDose/pull/866), [#867](https://github.com/rodneyg/SafeDose/pull/867), [#868](https://github.com/rodneyg/SafeDose/pull/868), [#869](https://github.com/rodneyg/SafeDose/pull/869), [#870](https://github.com/rodneyg/SafeDose/pull/870), [#871](https://github.com/rodneyg/SafeDose/pull/871), [#872](https://github.com/rodneyg/SafeDose/pull/872), [#874](https://github.com/rodneyg/SafeDose/pull/874), [#875](https://github.com/rodneyg/SafeDose/pull/875), [#876](https://github.com/rodneyg/SafeDose/pull/876), [#878](https://github.com/rodneyg/SafeDose/pull/878), [#891](https://github.com/rodneyg/SafeDose/pull/891), [#926](https://github.com/rodneyg/SafeDose/pull/926)).
- Updated runtime, UI, gesture-handler, Playwright, and GitHub Actions dependencies ([#883](https://github.com/rodneyg/SafeDose/pull/883), [#884](https://github.com/rodneyg/SafeDose/pull/884), [#885](https://github.com/rodneyg/SafeDose/pull/885), [#886](https://github.com/rodneyg/SafeDose/pull/886), [#887](https://github.com/rodneyg/SafeDose/pull/887)).
- Adopted and refined the shared pull-request standard ([#862](https://github.com/rodneyg/SafeDose/pull/862), [#877](https://github.com/rodneyg/SafeDose/pull/877)).
- Backfilled and published missing changelog entries ([#819](https://github.com/rodneyg/SafeDose/pull/819), [#823](https://github.com/rodneyg/SafeDose/pull/823), [#833](https://github.com/rodneyg/SafeDose/pull/833), [#842](https://github.com/rodneyg/SafeDose/pull/842)).
