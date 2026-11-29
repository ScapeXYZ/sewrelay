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
