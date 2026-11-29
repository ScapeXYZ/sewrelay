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
