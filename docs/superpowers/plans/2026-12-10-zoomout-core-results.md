# zoomout-core: real-repo check results

Read-only run of the built CLI against the team's work repo. Aggregate numbers only; no paths, route names, symbols or code from that repo are recorded here.

| Metric | Result | Expectation | Verdict |
|---|---|---|---|
| `summary` wall time | ~7.3 s | < 60 s | pass |
| `index` wall time | ~7.0 s | < 60 s | pass |
| Source files | 1,034 | about 1,070 | pass |
| Test files | 1,039 | about 1,000 | pass |
| Parse errors | 45 files flagged `parseError` | n/a | note |
| HTTP routes listed | 498 (498 route definitions parsed) | lists the FastAPI routes | pass |
| Frontend calls found / matched | 443 found, 415 matched to a route (94%) | non-empty | pass |
| Files containing HTTP calls | 7 | n/a | note |
| Import resolution (relative and alias imports) | 4,191 of 4,204 resolved (99.7%) | n/a | pass |
| Import edges / call edges | 9,633 / 415 | n/a | info |
| Entry points listed | 88 | n/a | info |
| Summary length | 78,262 characters | under about 25k | **fail** |

Summary section sizes (characters): Directories about 8.0k, Cross-directory imports about 2.0k, HTTP routes about 37.9k, Frontend to backend calls about 26.9k, Entry points about 3.5k.

## Findings

- Size overrun is caused entirely by the two sections the brief says must list everything (routes and matched calls). The capped sections total about 13.5k characters. Follow-up options for the AI-facing summary: group routes by file or by path prefix with counts, and group calls by caller file. Not tuned in this task.
- Matched calls are high, so no fetch-wrapper fix is needed. Calls are concentrated in a few files (7 files with HTTP calls), consistent with a central client module.
- Parse errors (45 files) were not investigated in this task.
- The check never wrote into the repo; output went to a scratch folder outside it and was deleted afterwards.
