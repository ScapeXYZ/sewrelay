# Phase 8A.2a fixture extraction

Verified on November 29, 2026 from baseline `dfd6ef21547103e313b544dc7b4641fcfe3df01c`. All case data is synthetic. No independent pilot was secured.

## Implementation

- [Fixture provider](../server/extraction/provider.ts) uses recorded JSON responses. It checks for known instruction and payment patterns and masks supported private identifiers while preserving source offsets. It makes at most two attempts and returns a reason for manual fallback.
- [Grounding](../server/extraction/grounding.ts) checks exact source spans, associates them with expected source fields, rejects conflicts and unknown fields, and reuses the core order and quote validators. Server data supplies ownership, associated revisions and other context. Suggestions carry neither wallet addresses nor payment instructions.
- [Suggestion service](../server/extraction/service.ts) checks the owner session and current revisions before inserting an independent, immutable record. [Migration 008](../db/migrations/008_fixture_extraction.sql) constrains ownership and revisions and denies update, delete and truncate to the restricted app role. The integration test verifies no automatic promotion. The application exposes no extraction route or UI.

## Evaluation

[The recorded corpus](../server/extraction/recorded.json) has 35 synthetic cases covering Nigerian English, Pidgin, multiple currency formats and mixed currencies, contradictions, missing details, injection and malformed or ungrounded responses. All 35 matched their expected outcomes. Ten produced validated suggestions and 25 returned manual fallback. One successful case required the allowed retry. Four injection fixtures returned fallback before consuming a recorded response.

The first evaluation run passed 35 of 37 tests. Two missing-field fixtures erroneously contained the fields they were meant to omit. After correcting those fixtures, the full offline suite passed with no failures. The fallback outcomes represent deliberate limits, including unknown text, unsupported fields and ambiguity.

| Check | Actual result |
| --- | --- |
| `npm test` | Exit 0. 87 passed, 0 failed, including 37 extraction tests. |
| `npm run test:db` | Exit 0. 130 passed, 0 failed on isolated PostgreSQL 16, including the 81 state pairs and 13 production origin checks. |
| Dependency guard | Exit 0. 170 lockfile entries and installed tree checked. |
| Origin coverage guard | Exit 0. 13 mutations matched. |
| Typecheck, lint and production build | Each exited 0. |
| `npm audit --json --registry=https://registry.npmjs.org` | Exit 0. Zero reported known vulnerabilities. |
| Git diff and Gitleaks 8.30.1 on staged changes | Exit 0. No findings. |

For a fresh disposable database, follow the [existing PostgreSQL rerun procedure](PHASE-8A-1C.md#independent-postgresql-rerun) with migrations 001–008 applied in order, then build and run `npm run test:db`. The existing isolated cluster received migration 008 during this verification.

The fixture evaluation does not measure live model accuracy. It accepts recognized fixture text and documented field patterns, including ISO dates and supported NGN/USD amounts. Its privacy and injection heuristics cover known patterns. Arbitrary forwarded text still requires manual entry. No live provider or financial operation ran. T00 remains locked pending Altana eligibility, and T01 onward remains locked.

## Targeted closeout

Baseline `ec8eaf270c3b909cfe1df063f779bb6abeb8ccb6`. [Migration 009](../db/migrations/009_extraction_audit.sql) adds separately immutable masked input evidence and validation runs. Each run links to its input evidence and, on success, its standalone suggestion. Evidence records the masked fixture text, its UTF-8 SHA-256 and server capture time. Runs record the provider `sewrelay-recorded-fixtures`, model identifier `none`, SHA-256 of the versioned offline response contract, outcome, optional rejection reason, count and server timestamp. Each consumed response has a masked output, outcome and timestamp in the run's immutable attempt log. A preflight injection rejection records its warning with zero attempts. A repeated request for the same revision, fixture and response contract returns the stored result.

Missing-field guidance comes from absent or blank recognized roles. A quotation draft asks for those fields and carries no invented values or destination. Drafts stay in the validation record for manual review. Neither a draft nor a failed response can become an order or quotation fact through this backend. The fixture service has no browser route or sending capability. An unknown fixture ID yields manual fallback before acquiring input evidence. Historical suggestions are unchanged. They lack attempt evidence until a matching fixture is explicitly revalidated, and original attempt data is never reconstructed.

The original 35 fixture cases and their outcomes are unchanged. Additional regressions check exact blank spans, absent fields, supplier drafts, retry logs and zero-attempt injection warnings. PostgreSQL checks audit links, content and hashes, replay, ownership, immutability and unchanged business records.

The first closeout database run passed 129 of 131 tests. Two administrative truncate assertions expected the immutability trigger, but PostgreSQL rejected the plain truncate earlier because of the new foreign keys. The isolated admin probes now reach the trigger using a cascading truncate, which the trigger rejects. The restricted role tests still use plain truncate and verify permission denial.

| Closeout check | Result |
| --- | --- |
| Offline tests | 89 passed, 0 failed. |
| PostgreSQL 16 and production HTTP | 131 passed, 0 failed, including all 81 state pairs and 13 mutation origin checks. |
| Dependency and origin coverage guards | Passed for 170 lockfile entries and 13 mutation checks. |
| Typecheck, lint and production build | All exited 0. |
| npm audit | Official registry reported zero known vulnerabilities. The first sandboxed request could not reach the advisory endpoint. |
| Git diff checks and staged Gitleaks | Passed with no findings. |

Apply migrations 001–009 for a fresh disposable database. The existing isolated test cluster received migration 009. The UI foundation was unchanged. See [tooling](TOOLING.md) and the [implementation tracker](IMPLEMENTATION-TRACKER.md).

## Retrospective red/green regression replay

Claude requested Superpowers regression evidence after the extraction changes were committed. The plugin was unavailable, so the red/green methodology was applied directly. This replay does not establish that the original implementation was developed test-first. The [same probe file](../test/extraction-replay.mjs) ran in both detached worktrees without any pipeline changes. Each worktree used a separate new database on the existing loopback PostgreSQL 16 cluster and the same installed dependency tree.

Both `git worktree add` operations, both database creations, and all migrations exited 0. The commands below use `$root` for the scratch directory and `$pgBin` for the local PostgreSQL binaries. Credentials were supplied privately to PostgreSQL and the two replay URL variables.

```powershell
git worktree add --detach "$root/red" ec8eaf270c3b909cfe1df063f779bb6abeb8ccb6
git worktree add --detach "$root/green" 6724c17d9032e10accfc1d7d59047100f46d830b
# Repeat with $side set to red and green and set the two REPLAY_*_URL variables for that database.
$tree = "$root/$side"
$db = "sewrelay_replay_6724_$side"
& "$pgBin/createdb.exe" -h 127.0.0.1 -p 55483 -U sewrelay_admin $db
New-Item -ItemType Junction -Path "$tree/node_modules" -Target 'C:/dev/sewrelay/node_modules'
foreach ($file in (Get-ChildItem "$tree/db/migrations/*.sql" | Sort-Object Name)) {
  & "$pgBin/psql.exe" -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55483 -U sewrelay_admin -d $db -f $file.FullName
}
Copy-Item test/extraction-replay.mjs "$tree/test/extraction-replay.mjs"
node --test "$tree/test/extraction-replay.mjs"
```

| Named test | Previous implementation, migrations 001–008 | Corrected implementation, migrations 001–009 |
| --- | --- | --- |
| immutable extraction input evidence | `AssertionError [ERR_ASSERTION]: accepted suggestion has no input evidence ID` | Passed. Masked source and hash matched, restricted update and administrative delete were rejected. |
| provider and prompt-version metadata | `AssertionError [ERR_ASSERTION]: no validation record links to the suggestion` | Passed. Provider, model marker and independently recalculated contract hash matched. |
| validation outcome persistence | `AssertionError [ERR_ASSERTION]: manual fallback left no persisted outcome` | Passed. The rejected output, reason, timestamp and missing-field outcome persisted with no suggestion ID. |
| grounded missing-information guidance | `AssertionError [ERR_ASSERTION]: absent availability was not reported` | Passed. Availability was identified as absent with no invented span or value. |
| unsent supplier message draft | `AssertionError [ERR_ASSERTION]: no clarification draft was returned` | Passed. The clarification was saved as guidance and the quotation revision count remained one. |

Node summaries were `tests 5, pass 0, fail 5` (exit 1) and `tests 5, pass 5, fail 0` (exit 0). Both runs reached the feature assertions using authenticated synthetic fixtures. The probe verified persisted draft-only behavior. The source review established that the fixture service has no sending path.

| Full acceptance command | Exit | Observed output |
| --- | ---: | --- |
| `npm test` | 0 | `tests 89, pass 89, fail 0` |
| `npm run test:db` | 0 | `tests 131, pass 131, fail 0` |
| `npm run guard` through the acceptance scripts | 0 | `Dependency guard passed for 170 lockfile entries and the installed tree` |
| `npm run guard:origin` through the acceptance scripts | 0 | `Origin coverage guard matched 13 production mutation checks` |
| `npm run typecheck`, `npm run lint`, `npm run build` | 0 each | Typecheck and lint completed without diagnostics. The build emitted the production route table. |
| `npm audit --json --registry=https://registry.npmjs.org` | 0 | `vulnerabilities: {}`, total 0 |
| `git diff --check`, `git diff --cached --check` | 0 each | No whitespace errors. |
| `gitleaks git --staged --redact --no-banner .` | 0 | `no leaks found` |
