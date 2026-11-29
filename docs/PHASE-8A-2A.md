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

## Privacy and prompt integrity

Baseline `021683e3654f923805dbfb049b9fa64ab4ecada3`. The new tests were written and run before changing the implementation. This increment used the Superpowers test-first methodology directly because the plugin was unavailable. Node and PostgreSQL produced the results below. All fixtures and error markers were synthetic. The earlier retrospective replay was not rerun.

| Named regression | First run | After implementation |
| --- | --- | --- |
| synthetic business figures and typed identifiers survive masking byte for byte | Failed. A phone-like monetary value and typed identifiers were altered. | Passed. |
| synthetic local, international and private identifiers are masked at unchanged offsets | Failed. International phone formats and a labeled personal name remained visible. | Passed. |
| synthetic ambiguous numeric contact or account data is withheld and requires manual review | Failed. Unclassified account-like digits remained visible. | Passed. |
| synthetic grounding rejects partial and complete masks, altered substrings and mismatched values | Failed. A single-character mask passed grounding. | Passed. |
| synthetic full contract hash binds instructions and the runtime output schema | Failed with `full fixture contract artifact is missing`. | Passed. |
| synthetic two failed attempts fall back and operational errors omit sensitive markers | Both retry assertions passed. The error-stack assertion failed because it contained the synthetic marker. | Passed. |
| fixture audit links immutable masked evidence, rejected attempts and eligible suggestions | Failed because `masking_version` was `undefined`. | See the full database result below. |

The initial `node --test test/extraction.test.mjs` returned `tests 45, pass 39, fail 6` (exit 1). The targeted PostgreSQL command `node --test --test-name-pattern 'fixture audit links' test/postgres.integration.mjs` returned `tests 1, pass 0, fail 1` (exit 1) on PostgreSQL 16.16. The offline rerun returned `tests 45, pass 45, fail 0` (exit 0). All 35 original evaluation fixtures retained their outcomes. Existing tests for byte-for-byte spans, missing-field guidance and retry accounting also passed.

Two focused iterations used `node --test --test-name-pattern 'ambiguous numeric' test/extraction.test.mjs`. Each returned `tests 1, pass 0, fail 1` (exit 1) before its fix and `tests 1, pass 1, fail 0` (exit 0) after. The first exposed an unclassified space-grouped number. The second exposed a long number under a date label that bypassed masking even though it was not a date. A focused check for trailing control characters in the output schema also passed (exit 0).

- [Masking](../server/extraction/masking.ts) preserves UTF-16 offsets and distinguishes explicit business fields from phone-like private values. Ambiguous unlabeled long numeric values are masked and cause manual fallback. Detection is limited to the recognized formats and labels. Asterisks are reserved as masking markers in extraction claims, so even a literal asterisk requires manual handling.
- [Grounding](../server/extraction/grounding.ts) requires an exact span in the masked source and an independently validated normalized value. Masked claims cannot become grounded suggestions. If the owner supplies the actual value, it must go through the separate manual edit validation path. Extraction still has no promotion or review route.
- [Prompt contract](../server/extraction/contract.ts) contains the complete fixture instructions and strict, reference-based output schema in one versioned artifact. Sorted-key JSON encoded as UTF-8 is hashed with SHA-256. Runtime output validation reads the same schema. The provider remains `sewrelay-recorded-fixtures` and the model marker remains `none`.
- [Extraction service](../server/extraction/service.ts) surfaces approved error messages or the generic `extraction_unavailable` code for unexpected write errors. Raw inputs and outputs are kept out of operational errors. Masked fixture evidence and attempt output remain in the immutable audit records. The retry cap remains two attempts.
- [Migration 010](../db/migrations/010_extraction_masking_version.sql) records `sewrelay-mask/v1` for new input evidence. Historical rows keep a null version. The migration check found 17 prior evidence records and 17 prior validation runs with identical counts and hash checksums before and after. All 17 historical evidence versions remained null. Source hashes and older prompt hashes retain their original meaning.

For a fresh disposable PostgreSQL database, use the [isolated rerun procedure](PHASE-8A-1C.md#independent-postgresql-rerun) and apply migrations **001–010** in order exactly once. For the existing isolated cluster with 001–009 already applied, run `psql -X -v ON_ERROR_STOP=1 -f db/migrations/010_extraction_masking_version.sql` using the private migration connection, then run `npm run build` and `npm run test:db` with the restricted app connection and test-only admin connection. Migration 010 is already applied in the cluster used for this verification.

| Acceptance command | Exit | Observed output |
| --- | ---: | --- |
| `npm test` | 0 | `tests 95, pass 95, fail 0` |
| `npm run test:db` | 0 | `tests 131, pass 131, fail 0`. The named fixture audit test verified both evidence links and masking versions, rejected an unversioned insert, and rejected a masking version edit. |
| Dependency and origin coverage guards | 0 each | 170 lockfile entries checked and 13 production mutation checks matched. |
| Typecheck, lint and production build | 0 each | No typecheck or lint diagnostics. Production route table generated. |
| `npm audit --json --registry=https://registry.npmjs.org` | 0 | 0 known vulnerabilities. |
| Git diff checks and staged Gitleaks | 0 each | No whitespace errors or secret findings. |

## Ambiguous-value policy correction

Baseline `f271493e48403617bc126471c2133cd52fd6e90d`. The tests were written and run before changing the implementation. The earlier privacy record documents v1. The current policy is `sewrelay-mask/v2` and uses the existing version column from migration 010. No new migration or historical rewrite was needed.

| Named regression | Before implementation | After implementation |
| --- | --- | --- |
| synthetic policy preserves both naira forms and masks explicit Nigerian phones | Passed. The existing code preserved both `₦1,500,000` and `₦1500000` and masked both `+234` and leading-zero phone formats in contact text. | Passed. |
| synthetic ambiguous business amounts survive only in private review and block provider attempts | Failed because the owner-only review text was absent. The older behavior blocked submission but discarded the owner-review copy. | Passed. Ambiguous phone- and account-like amounts stayed exact at the original offsets in the private copy. The warning reported offsets only, and the processing path consumed zero responses. |
| fixture ambiguity review is owner-only and original values stay out of audit and business facts | Failed before fixture setup with `unknown_fixture`. After adding only the synthetic fixture, it still failed because the explicit warning was absent (`Cannot read properties of undefined (reading 'code')`). | Passed. Authenticated owner review returned the private copy, cross-owner and anonymous access were denied, and no suggestion or business change was created. |

`node --test test/extraction.test.mjs` initially returned `tests 47, pass 46, fail 1` (exit 1). After the implementation and addition of the dedicated ambiguity fixture it returned `tests 48, pass 48, fail 0` (exit 0). Both red runs of `node --test --test-name-pattern 'fixture ambiguity review' test/postgres.integration.mjs` returned `tests 1, pass 0, fail 1` (exit 1) against PostgreSQL 16.16. The database acceptance suite reran the same named test. The 35 original fixture entries and expected outcomes were retained.

[Masking v2](../server/extraction/masking.ts) creates a redacted evidence copy and a separate review copy. Clearly identified private values are masked in both. An ambiguous amount is preserved in the review copy and redacted at matching UTF-16 offsets in evidence. The [provider preflight](../server/extraction/provider.ts) stops on an ambiguity warning before reading any fixture response. The [authenticated review service](../server/extraction/service.ts) retrieves the private copy only for the owner and the associated blocked evidence. It reconstructs the copy from the recorded synthetic fixture. The audit and normal extraction responses carry the redacted evidence, safe reason or offsets only. No live provider or third-party plugin received data.

The future review UI must show the warning and let the owner resolve it through a separately validated manual edit. This increment adds no UI, external processing path or automatic promotion. The fixture-only path does not store originals for future arbitrary input.

| Acceptance command | Exit | Observed output |
| --- | ---: | --- |
| `npm test` | 0 | `tests 98, pass 98, fail 0` |
| `npm run test:db` | 0 | `tests 132, pass 132, fail 0` |
| Dependency and origin coverage guards | 0 each | 170 lockfile entries checked and 13 production mutation checks matched. |
| Typecheck, lint and production build | 0 each | No diagnostics. Production build generated the route table. |
| `npm audit --json --registry=https://registry.npmjs.org` | 0 | 0 known vulnerabilities reported. |
| Git diff checks and staged Gitleaks | 0 each | No whitespace errors or secret findings. |

## Flag-and-hold decision persistence

Baseline `bf3679416cbcaec8c9895aba5587ecc6438147b4`. New tests were written and executed before implementation. Only synthetic data was used.

| Named test and command | Red | Green |
| --- | --- | --- |
| `synthetic exact classifications preserve currency context and flag only unresolved numeric candidates` via `node --test --test-name-pattern 'exact classifications' test/extraction.test.mjs` | Exit 1, `tests 1, pass 0, fail 1`. A long NGN amount after prose was masked because the currency appeared outside a recognized field. | Exit 0, `tests 1, pass 1, fail 0`. |
| `flag-and-hold stores exact private spans and immutable owner decisions before preparing text` via `node --test --test-name-pattern 'flag-and-hold' test/postgres.integration.mjs` | Exit 1, `tests 1, pass 0, fail 1`. Assertion: `owner review is missing bound private evidence`. | Exit 0 in the focused rerun together with the existing owner-review test, `tests 2, pass 2, fail 0`. |

The first database rerun after implementation failed with `extraction_unavailable`. A local SQL check found the quotation revision had been queried from the quotation root, which has no revision column. The corrected query reads the latest immutable quotation revision. Both focused tests then passed.

[Masking v3](../server/extraction/masking.ts) retains v2's separation between the private review copy and redacted evidence. It now recognizes currency context in prose, including naira suffixes and NGN prefixes. An unqualified seven-digit amount is preserved without inferring a currency. Unformatted 10–13 digit candidates are held. The tests cover the four required naira spellings, both Nigerian phone formats, email, order numbers, dates and quantities. Existing v2 review records remain readable under their historical policy and are not backfilled.

[Migration 011](../db/migrations/011_extraction_owner_decisions.sql) stores private original spans separately. Each decision binds the authenticated owner, evidence ID, source hash, exact immutable span and offsets, masking version, choice and a database timestamp. The restricted application role can insert and read records. Database triggers prevent edits, deletion and truncation. The migration check found unchanged counts and checksums across 40 existing evidence rows and 40 existing validation runs.

The [owner decision service](../server/extraction/service.ts) checks session ownership, current order and quote revisions and exact evidence. Replaying the same choice returns its original timestamp. A conflicting choice or altered evidence is rejected. Even after a partial resolution, no provider call is made and no text is released for processing. After all ambiguous spans are resolved, the server can prepare the exact approved input, starting from redacted evidence and restoring only explicitly kept spans. A recognized phone stays masked by default and can be restored only by a recorded owner choice. Manual entry is still available. No business records change when a decision is recorded or when text is prepared.

Private values appear only in the authenticated server review or the prepared server result. Both are separate from audit queries and operational errors. No provider call, web route, consent screen or automatic promotion exists for the prepared text. A future authorized provider path must recheck consent, current revisions and the exact prepared payload before sending. This implementation accepts only repository fixtures.

### Database rerun

For a fresh disposable PostgreSQL 16 database, apply migrations **001–011** in order exactly once. For the isolated cluster with 001–010 applied, run `psql -X -v ON_ERROR_STOP=1 -f db/migrations/011_extraction_owner_decisions.sql` as the database owner. Migration 011 was applied to the cluster used in this verification. Build and run `npm run test:db` using the [isolated connection setup](PHASE-8A-1C.md#independent-postgresql-rerun). Keep both connection URLs and passwords private.

| Acceptance command | Exit | Observed output |
| --- | ---: | --- |
| `npm test` | 0 | `tests 99, pass 99, fail 0` |
| `npm run test:db` | 0 | `tests 133, pass 133, fail 0` on PostgreSQL 16.16. |
| Dependency and origin coverage guards | 0 each | Checked 170 lockfile entries and matched 13 production mutation checks. |
| Typecheck, lint and production build | 0 each | Typecheck and lint completed without diagnostics. Production routes built. |
| `npm audit --json --registry=https://registry.npmjs.org` | 0 | Zero known vulnerabilities reported. |
| Git diff checks and staged Gitleaks | 0 each | No whitespace errors or secret findings. |

All 230 baseline tests and the fixture corpus were retained. Evidence came from the local Node test runner, PostgreSQL, Git and Gitleaks.

## Original raw evidence and decision integrity

Baseline `523bcd3eec88f1b1d41f1022644568dcffa0b341`. Six database regressions were written and executed before implementation. The classification rows were independently named and already passed at baseline. All test content was synthetic.

The [raw review service](../server/extraction/raw-review.ts) reads the original immutable quotation evidence row for the authenticated owner and current revisions. It recomputes the UTF-8 SHA-256 before deriving any spans. Reference-only quotations return manual fallback without a run. [Migration 012](../db/migrations/012_raw_extraction_integrity.sql) binds the raw row, raw hash, masking version and exact order and quotation revisions to the redacted input. Existing fixture records were preserved without raw links. The old fixture-only write and review paths were moved into the [synthetic regression harness](../test/extraction-legacy-fixture.ts). The server entry point exports the raw-backed operations.

The service derives each span hash from the verified original substring. Decision changes append a superseding record after locking the owner order and rechecking current revisions. Database uniqueness and foreign keys prevent a branch or a link to another span or owner. The latest unsuperseded decision wins. Keeping a default-masked phone requires the separate confirmation **“I confirm this value will be sent to an external AI model.”** The exact confirmation is stored with the decision. Running recorded fixtures performs no external transfer.

The decision-set hash is SHA-256 over UTF-8 JSON containing the domain `sewrelay-effective-decisions/v1` and offset-sorted arrays of start, end, span hash, choice, effective decision ID and confirmation. The prepared input hash is the SHA-256 of the exact prepared UTF-8 text. Before fixture processing, the server recomputes both hashes plus the raw hash, masking version and prompt-contract hash under the same order lock. An unresolved span returns zero attempts and creates no run. A changed decision invalidates the previous binding. The fixture boundary hashes the text it actually consumes for grounding. Historical run receipts remain immutable. There is no live provider adapter.

### Test-first database evidence

The command `node --test --test-name-pattern '^raw (evidence|decisions|runs):' test/postgres.integration.mjs` returned `tests 6, pass 0, fail 6` (exit 1) before implementation and `tests 6, pass 6, fail 0` (exit 0) afterward on PostgreSQL 16.16.

| Exact test name | Red output | Green |
| --- | --- | --- |
| raw evidence: original stored quotation and independently verified UTF-8 hash | Strict equality failed because the raw evidence ID was `undefined`. | Passed. Exact Unicode and CRLF input and the recalculated hash matched. A corrupted read was rejected. |
| raw evidence: reference-only quotations use manual fallback | Strict equality failed because the baseline returned `ambiguous_sensitive_value` instead of `raw_evidence_required`. | Passed. |
| raw decisions: reject invalid offsets and span hashes | `TypeError: Cannot read properties of undefined (reading 'slice')`. The raw text was absent. | Passed. |
| raw decisions: immutable supersession and latest decision wins | `TypeError: extractionService.recordRawQuotationDecisionForSession is not a function`. | Passed. Includes app-role update and delete denial and stale revision rejection. |
| raw decisions: phone override requires explicit external-AI confirmation and owner session | Same missing decision entry point. | Passed. Includes cross-owner and anonymous denial. |
| raw runs: incomplete hold has zero calls and changed decision invalidates exact prepared input | Same missing decision entry point. | Passed. Both successful fixture invocations recorded the exact binding. The stale binding created no run. |

### Classification results

`node --test --test-name-pattern '^classification:' test/extraction.test.mjs` returned `tests 15, pass 15, fail 0` (exit 0) at baseline. The same named tests passed in the complete offline run.

| Exact test name | Result |
| --- | --- |
| classification: grouped naira symbol | PASS |
| classification: grouped naira suffix | PASS |
| classification: ungrouped naira symbol | PASS |
| classification: ungrouped NGN prefix | PASS |
| classification: unqualified seven-digit amount | PASS |
| classification: unformatted 10-digit value | PASS |
| classification: unformatted 11-digit value | PASS |
| classification: unformatted 12-digit value | PASS |
| classification: unformatted 13-digit value | PASS |
| classification: Nigeria +234 phone | PASS |
| classification: Nigeria leading-zero phone | PASS |
| classification: email address | PASS |
| classification: order number | PASS |
| classification: date | PASS |
| classification: quantity | PASS |

### Raw integrity database rerun

Apply migrations **001–012** in order for a fresh disposable database. All twelve migrations exited 0 in a fresh PostgreSQL 16 database. For a database already at 011, run `psql -X -v ON_ERROR_STOP=1 -f db/migrations/012_raw_extraction_integrity.sql` as the database owner. Upgrade verification preserved the counts and checksums of 57 historical input records and 57 historical validation runs. Then build and run `npm run test:db` using the [isolated connection setup](PHASE-8A-1C.md#independent-postgresql-rerun). Keep both test connections and credentials private.

### Full acceptance

The first typecheck exited 2 with TS7053 because TypeScript inferred a possible `remaining` key in the ready binding. The explicit held/ready union resolved the error. The final rerun returned the results below.

| Check | Exit | Actual result |
| --- | ---: | --- |
| `npm test` | 0 | `tests 114, pass 114, fail 0` |
| `npm run test:db` | 0 | `tests 139, pass 139, fail 0` |
| Dependency and origin coverage guards | 0 each | 170 lockfile entries and 13 production mutation checks. |
| Typecheck, lint and production build | 0 each | No diagnostics. Production routes generated. |
| npm audit | 0 | Zero known vulnerabilities reported. |
| Git diff checks and staged Gitleaks | 0 each | No whitespace errors or secret findings. |

All 232 baseline tests and the original fixture corpus were retained. The new tests and migration checks ran locally using Node, the PostgreSQL 16.16 test cluster, Git and Gitleaks. No real evidence or credentials were passed to a provider or plugin.

## Raw-backed run persistence integration

Baseline `1f6063d849fa2b3bafed8baa4bb84c568dc0ed2d`. This increment preserves the existing masking, raw evidence, owner decisions and run gates. All test inputs were synthetic.

[Migration 013](../db/migrations/013_raw_extraction_run_evidence.sql) adds an immutable private detail row for new raw-backed run receipts. It enforces the SHA-256 of the exact prepared UTF-8 input and matches the owner, run ID, input hash, prompt hash, attempt count and outcome to the parent receipt. The fixture runner stores the receipt and its details in the same transaction. The details include the recorded-fixture provider, model marker `none`, timestamped validation attempts with sanitized outputs, accepted suggestions with source offsets, and fallback guidance with unsent supplier drafts. The [authenticated read service](../server/extraction/raw-review.ts) scopes reads to the owner, order and run. It can read historical receipts. Older receipts have no detail row because older executions did not retain those values. Migration verification found the same count and checksum for eight historical receipts before and after.

The authorized [order fixture service](../server/extraction/order-fixture.ts) runs recorded order fixtures against a current authenticated owner order and retains suggestions and attempts through the existing immutable order-scoped records. The raw evidence model is quotation-only. Order fixtures use their recorded source with null quotation references and have no raw quotation link or quotation decision set. Neither path writes order or quotation facts, and no draft is sent. No browser route or live provider was added.

### Test-first persistence results

`node --test --test-name-pattern '^(raw persistence|order persistence boundary):' test/postgres.integration.mjs` returned `tests 3, pass 0, fail 3` (exit 1) before implementation and `tests 3, pass 3, fail 0` (exit 0) afterward on PostgreSQL 16.16.

| Exact test name | Red output | Green |
| --- | --- | --- |
| raw persistence: exact private provider input, retry evidence and grounded suggestion are immutable | `TypeError: extractionService.readExtractionRunForSession is not a function` | Passed. Exact input, hash, metadata, retry outcomes, offsets, replay, isolation, immutable rows and denial of an invalid input hash verified. |
| raw persistence: validation fallback retains missing-field grounds and an unsent draft | `TypeError: extractionService.readExtractionRunForSession is not a function` | Passed. Missing availability guidance and draft persisted. An invalid response's wallet value was masked in the attempt log. |
| order persistence boundary: authorized workflow retains recorded order suggestions without quotation evidence links | `TypeError: run is not a function` | Passed. Authenticated order execution and replay persisted a suggestion, with owner and revision checks and no quotation evidence link. |

### Persistence database rerun

Apply migrations **001–013** in order for a fresh disposable PostgreSQL 16 database. For a disposable database at 012, apply `psql -X -v ON_ERROR_STOP=1 -f db/migrations/013_raw_extraction_run_evidence.sql` as the database owner using the private migration connection. Migration 013 was applied to the test cluster. Use the [isolated rerun setup](PHASE-8A-1C.md#independent-postgresql-rerun), then build and run `npm run test:db`.

| Acceptance check | Exit | Actual result |
| --- | ---: | --- |
| `npm test` | 0 | `tests 114, pass 114, fail 0` |
| `npm run test:db` | 0 | `tests 142, pass 142, fail 0` |
| Dependency and origin coverage guards | 0 each | 170 lockfile entries checked and 13 production mutation checks matched. |
| Typecheck, lint and production build | 0 each | No typecheck or lint diagnostics. Production routes generated. |
| npm audit | 0 | Zero known vulnerabilities reported. |
| Git diff checks and staged Gitleaks | 0 each | No whitespace errors or secret findings. |

All 253 baseline tests and the recorded fixture corpus were retained. Evidence came from local Node and PostgreSQL runs, Git and Gitleaks.

## Individual attempt and grounding records

Baseline `1335381fa8fc60a51ef16413d95185538818ddbd`. The four focused regressions were written and executed before implementation. The provider-input check already passed. All data was synthetic.

[Migration 014](../db/migrations/014_raw_extraction_attempts.sql) binds each immutable attempt row to its authoritative run and input evidence, including provider, model, prompt hash, attempt number, outcome, allowlisted error code, sanitized output and timestamp. The database enforces attempts 1 and 2 only, within the run's declared count. Grounding rows bind to the individual attempt. Accepted claims retain exact prepared-source substrings and offsets. Rejected attempts retain outcomes for submitted claim roles and safe source offsets when available. Masked and rejected claims carry no source text. Malformed JSON has an attempt outcome with no attributable claim. The fixture runner creates no business facts.

The [owner read service](../server/extraction/raw-review.ts) assembles the persisted run, exact prepared input, suggestions, attempts and grounding records. It checks current order and quotation revisions and the unchanged canonical effective-decision hash in one database snapshot. Superseded runs remain readable through the same owner scope. The [test-only provider spy](../test/postgres.integration.mjs) wraps the actual fixture boundary via a Node loader hook. It captures the received UTF-8 bytes, verifies the independent SHA-256 and reads the persisted record with fixture lookup disabled. The production entry point has no injected provider.

Migration verification found the same count and checksum for all 12 historical JSON detail rows before and after. Historical rows keep their JSON and receive no synthesized normalized attempts or grounding records. The original fixture entries are unchanged. One synthetic masked-claim fixture was added for coverage.

### Test-first regression output

`node --test --test-name-pattern '^raw (attempt rows|provider spy|review status|grounding records):' test/postgres.integration.mjs` returned `tests 4, pass 1, fail 3` (exit 1) before implementation and `tests 4, pass 4, fail 0` (exit 0) afterward.

| Exact named regression | Baseline output | Green output |
| --- | --- | --- |
| raw attempt rows: reconstruct run and enforce immutable two-attempt evidence | `AssertionError [ERR_ASSERTION]: individual attempt rows are missing` | PASS. Two bound rows, reconstruction, accepted substring and mutation denials verified. |
| raw provider spy: received UTF-8 bytes and independently hashed persisted input match | PASS. Captured bytes and independently recalculated SHA-256 matched. | PASS. Persisted review was also readable with fixture lookup disabled. |
| raw review status: decisions and stale quotation or order revisions supersede immutable runs | Strict equality failed, `undefined` instead of `current`. | PASS. Initial current status, decision supersession, quote and order staleness, and unchanged historical details verified. |
| raw grounding records: rejected and masked claims retain no private source text | `AssertionError [ERR_ASSERTION]: grounding rows are missing` | PASS. Rejected and masked claims were recorded without private source text or a successful suggestion. |

### Attempt evidence database rerun

Apply migrations **001–014** in order for a fresh disposable database. For a disposable database at 013, apply `psql -X -v ON_ERROR_STOP=1 -f db/migrations/014_raw_extraction_attempts.sql` as the database owner using the private migration connection. Migration 014 is applied in the verification cluster. Use the [isolated rerun setup](PHASE-8A-1C.md#independent-postgresql-rerun), then build and run `npm run test:db`.

| Acceptance check | Exit | Actual result |
| --- | ---: | --- |
| `npm test` | 0 | `tests 115, pass 115, fail 0` |
| `npm run test:db` | 0 | `tests 146, pass 146, fail 0` on PostgreSQL 16.16. |
| Both dependency and origin coverage guards | 0 each | 170 lockfile entries checked and 13 production mutation checks matched. |
| Typecheck, lint and production build | 0 each | Production route table generated without diagnostics. |
| npm audit | 0 | Zero known vulnerabilities reported. |
| Git diff checks and staged Gitleaks | 0 each | No whitespace errors or secret findings. |

All 256 baseline tests and 36 baseline fixture entries were retained. Evidence came from the local Node test runner, PostgreSQL, Git and Gitleaks.

## Migration 014 acceptance corrections

Baseline `50277f299029b27243c326f5a5b0a2f5ca1590e7`. All four focused regressions were written and executed before implementation. Verification used only synthetic data on PostgreSQL 16.16.

- [Migration 015](../db/migrations/015_extraction_acceptance.sql) normalizes persisted attempt arrays in their original ordinal order. It copies timestamps, outcomes, provider metadata and sanitized output. It aborts on a count, ordinal or value mismatch. On the isolated upgrade, PostgreSQL reported `INSERT 0 18`. Existing and backfilled rows totaled 50 attempts across 36 unchanged JSON evidence rows. Receipts without attempt evidence acquire no invented history. Historical claim rows keep their original fields and have null claim reasons and text.
- The [fixture boundary](../server/extraction/fixture-boundary.ts) receives only `preparedText`, `systemInstructions` and `outputSchema`. Fixture selection, raw evidence, owner and order context, and grounding stay in [local orchestration](../server/extraction/provider.ts). The test-only spy captures the complete request after resolution, verifies the exact key set and fixed contract, confirms masked values are absent, and independently checks the UTF-8 bytes and SHA-256 against persisted evidence.
- [Owner review](../server/extraction/raw-review.ts) keeps the existing fact-derived status and adds its reason. When several facts changed, it reports order revision, quotation revision, decision-set hash, masking version or prompt hash in that order. Unchanged runs report `unchanged`. Old runs remain readable.
- [Claim audit](../server/extraction/grounding.ts) records one entry per identifiable submitted field, even when multiple fields are unrecognized. It reports `accepted`, `rejected_masked`, `ungrounded` or `possible_injection`, with a reason code. A rejected attempt does not certify other submitted claims. Accepted claims preserve the exact prepared-source substring. Rejected model text is available only through authenticated owner evidence after redaction of sensitive text and values hidden in the prepared source. Operational logs and public evidence carry no claim text. Unparseable responses still have an attempt outcome without attributable claims.

### Acceptance 015 red and green results

The command `node --test --test-name-pattern '^(historical attempt backfill|complete provider request|raw supersession reasons|claim audit records)' test/postgres.integration.mjs` returned `tests 4, pass 0, fail 4` (exit 1) before implementation and `tests 4, pass 4, fail 0` (exit 0) afterward.

| Exact test name | Red output | Green output |
| --- | --- | --- |
| historical attempt backfill preserves persisted counts, order and metadata | Strict equality failed. Zero normalized rows for a two-attempt historical receipt. | PASS. Both original attempts matched their order, timestamps, outcomes and provider metadata. |
| complete provider request contains only prepared text and fixed contract | `AssertionError [ERR_ASSERTION]: complete provider request was not captured` | PASS. The three allowed keys, fixed contract, exact input bytes and independently calculated SHA-256 matched. |
| raw supersession reasons identify unchanged decisions, changed hashes and newer revisions | `AssertionError [ERR_ASSERTION]: unchanged`. The reason was absent. | PASS. All five table-driven states returned the expected status and reason. |
| claim audit records exact accepted, masked, ungrounded and injection-flagged outcomes | `AssertionError [ERR_ASSERTION]: synthetic-one-retry`. The claim outcome was absent. | PASS. All four claim classes and reason codes matched. Masked source values stayed out of rejected claim text. |

### Acceptance 015 database rerun

Apply migrations **001–015** in order for a fresh disposable PostgreSQL 16 database. For a disposable database at 014, apply `psql -X -v ON_ERROR_STOP=1 -f db/migrations/015_extraction_acceptance.sql` as the database owner using the private migration connection. Migration 015 is applied to the verification cluster. Use the [isolated rerun setup](PHASE-8A-1C.md#independent-postgresql-rerun), then build and run `npm run test:db`.

| Acceptance check | Exit | Observed output |
| --- | ---: | --- |
| `npm test` | 0 | `tests 116, pass 116, fail 0` |
| `npm run test:db` | 0 | `tests 150, pass 150, fail 0` |
| Dependency and origin coverage guards | 0 each | 170 lockfile entries checked and 13 production mutation checks matched. |
| Typecheck, lint and production build | 0 each | No typecheck or lint diagnostics. Production routes generated. |
| npm audit | 0 | Zero known vulnerabilities reported. |
| Git diff checks and staged Gitleaks | 0 each | No whitespace errors or secret findings. |

All 261 baseline tests and all 37 baseline fixture entries were retained. One synthetic claim-injection fixture was added. The masking and decision-integrity algorithms were unchanged.
