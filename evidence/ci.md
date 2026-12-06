# CI evidence

## Before

The GitHub check name and log excerpt could not be retrieved from this checkout. The repository has no remote configured, `gh auth status` reports no signed-in GitHub host, and the public GitHub API request is blocked by the environment proxy with HTTP 403.

The failure mechanism visible in the draft tests is endpoint rate-limit state shared at module scope. Requests therefore need distinct source addresses so later failure-path assertions do not receive an unrelated HTTP 429.

## Fix

Commit: `c986b9050a96cc83099a739c493529d7c98e1a82`.

The request fixture now uses unique IPv6 documentation addresses. Unlike the prior IPv4 template, it remains syntactically valid if the suite grows beyond 254 requests.

## After

`gh pr checks` output could not be obtained because this checkout has no GitHub remote or authenticated GitHub session. The targeted Jest command also could not run because dependencies are absent and the registry is blocked with HTTP 403.
