# zoomout-core: real-repo check results

Read-only run of the built CLI against the team's work repo. Aggregate numbers only; no paths, route names, symbols or code from that repo are recorded here.

| Metric | Result | Expectation | Verdict |
|---|---|---|---|
| `summary` wall time | ~6.7 s | < 60 s | pass |
| `index` wall time | ~6.6 s | < 60 s | pass |
| Source files | 1,034 | about 1,070 | pass |
| Test files | 1,039 | about 1,000 | pass |
| HTTP routes listed | 498 (498 route definitions parsed) | lists the FastAPI routes | pass |
| Frontend calls found / matched | 443 found, 415 matched to a route (94%) | non-empty | pass |
| Files containing HTTP calls | 7 | n/a | info |
| Import resolution (relative and alias imports) | 4,191 of 4,204 resolved (99.7%) | n/a | pass |
| Import edges / call edges | 9,633 / 415 | n/a | info |
| Entry points listed | 88 | n/a | info |
| Summary length | 22,615 characters (was 78,262 before section budgets) | under about 25k | pass |

Summary section sizes (characters, after budgets): Directories about 8.0k, Cross-directory imports about 2.0k, HTTP routes about 5.8k (budget 6,000, grouped form), Frontend to backend calls about 3.3k (budget 5,000, grouped form), Entry points about 3.5k.

## Findings

- Routes and calls exceeded their budgets as full lists, so both sections switched to the grouped form (498 routes, 415 calls). The size problem is resolved.
- Matched calls are high (94%), so no fetch-wrapper fix is needed. Calls are concentrated in a few files, consistent with a central client module.
- Known limit: route resolution covers Python (FastAPI) routes only; TS-defined routes are not resolved.
- Parse errors: 45 files flagged `parseError`. By extension: 42 `.tsx`, 3 `.ts`, 0 Python. By kind: 21 test files, 24 source files. Cause split: 0 over the size limit (those are skipped before parsing), 0 read failures. The flag is set for both a grammar ERROR node and a caught extractor exception, and the index does not distinguish them, so all 45 are "grammar error or extractor exception" (not separable). No fix attempted here.
- The check never wrote into the repo; output went to a scratch folder outside it and was deleted afterwards.

## Re-check after the final-review fixes (HEAD 1be0599)

Same read-only run, same aggregate-only rule.

| Metric | Result | Note |
|---|---|---|
| Source / test files | 1,034 / 1,039 | unchanged |
| Route definitions parsed | 498 | unchanged |
| Routes in the route table | 493 | 5 routes dropped because their mount prefix cannot be proven (never guess a prefix) |
| Frontend HTTP calls found | 438 | wrapper-function detection by camelCase name segment |
| Call edges (exact) | 409 | was 415 before the fixes; the difference is routes/calls the stricter rules refuse to guess |
| Import edges | 9,633 | unchanged |
| Parse errors | 45 | unchanged; root cause still open |
| `index` wall time | ~20 s (single cold run, includes process start) | < 60 s, pass |
| Summary length | 22,971 characters | under about 25k, pass |

An intermediate version of the call-detection fix accepted only a bare `fetch(...)` and dropped call edges to 4 on this repo; the shipped rule restores recall while still rejecting look-alikes such as `capitalize('/x')` and `map.get('/x')`.
