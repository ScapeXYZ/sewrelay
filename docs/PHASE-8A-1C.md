# Phase 8A.1c verification

Baseline `29b6cd17e16c07dff5a04086b32340635db346d5`. Verified locally on November 28, 2026 with Node 24.14.1, Next.js 16.4.6 and PostgreSQL 16.16. This increment records owner sourcing decisions. Financial execution remains disabled.

## Implemented workflow

- The order detail links to the authenticated comparison. Current and older quotation revisions display their material and labor costs, currency and precision, availability, deadlines, validity, evidence reference and hash, and order revision match. Ineligible offers stay visible with their reasons. Eligibility requires captured text evidence with an integrity hash and timestamp. A hash establishes the integrity of stored bytes. The owner still reviews the supplier's terms and source. [Comparison view](../app/orders/%5Bid%5D/sourcing/page.tsx) · [Comparison adapter](../server/sourcing-policy.ts)
- The owner sets the margin floor in basis points, maximum expenditure, spending cap, maximum fee, additional production costs, fee estimate, and approved recipient reference. Monetary input stays exact and the existing `evaluateSpending` returns the displayed totals, estimated profit, margin and policy reasons. The server takes the evaluation time from PostgreSQL. Mixed-currency policy evaluation requires a current owner-entered estimate with matching currency direction and decimals, positive rational rate, source reference and UTC validity. An estimate applies only to its configured corridor. [Policy core](../src/policy.ts) · [Sourcing policy adapter](../server/sourcing-policy.ts)
- Only an eligible current quotation with passing policy can become Proposed plan. The owner explicitly confirms the selected order, quote and policy revisions to enter Awaiting approval. State transitions and append-only events use the existing transition function in the same transaction as their sourcing records. Saving a policy version while in review, or explicitly returning to Sourcing, supersedes the active proposal and any sourcing approval. Reopening uses the existing reverse transitions. [Sourcing service](../server/sourcing.ts) · [Migration 005](../db/migrations/005_sourcing.sql)
- The non-financial approval is an authenticated internal decision. Inside the write transaction the server locks the owner-scoped order, reads current revisions and policy, checks terms against server time, reruns policy, computes a canonical SHA-256 digest and writes an immutable approval. The canonical record binds the owner, proposal, order and quote revisions, recipient reference, quotation costs, policy version, fee terms, evidence hash, expiries and nonce. Its domain is `sewrelay:non-financial-sourcing-approval:v1`. The database checks the digest against the canonical bytes and separates current eligibility from immutable history. [Approval write](../server/sourcing.ts) · [Approval constraints and eligibility](../db/migrations/005_sourcing.sql)
- The settlement review is blocked because there is no authoritative settlement recipient address, payment and fee asset configuration, firm provider quote or validated execution constraints. The server-side financial review adapter uses the existing `buildRevisionApprovalDigest` v3 format for complete authoritative terms. The current app provides no such terms and creates no v3 payment approval. Synthetic v3 fixtures stay in tests. The non-financial record cannot be used for settlement. [Financial review boundary](../server/sourcing-policy.ts) · [Existing v3 digest](../src/approval.ts)

## Verification

| Check | Result |
| --- | --- |
| Offline tests | 45 passed, 0 failed. Includes existing exact arithmetic and v3 digest tests. |
| PostgreSQL and production HTTP | 122 passed, 0 failed on PostgreSQL 16.16, including all 81 state pairs and 12 HTTP mutation cases. Six new database cases cover eligibility, exact boundaries, origin-independent authorization, proposal guards, rollback, immutable approval and revision/policy supersession. |
| Cross-origin controls | All five sourcing commands returned HTTP 500 cross-origin and HTTP 303 for the corresponding same-origin control. Denial preserved sessions and scoped database records. An anonymous command redirected to login, a cross-owner submission wrote nothing, and replay of a superseded approval wrote nothing. |
| Dependency guard, typecheck, lint and production build | Exit 0. The dependency guard checked the 170 lockfile entries and installed tree. |
| npm audit | Official registry returned zero known vulnerabilities. No dependencies were added. |
| Git diff and Gitleaks | Diff checks exited 0. Gitleaks 8.30.1 reported no findings in staged text. Synthetic screenshots were visually checked. |

The browser ran the local production build with a synthetic owner and order, recorded two supplier quotations, confirmed eligible and ineligible results, reviewed policy totals, selected and confirmed a proposal, recorded the non-financial approval, reloaded and verified its digest, changed the cap and saw the same approval become historical, confirmed financial execution was disabled, and signed out. The production HTTP suite also replayed the obsolete approval and verified that it created no record.

| Screenshot | Verified state |
| --- | --- |
| [Quotation comparison](evidence/phase-8a-1c/01-quotation-comparison.png) | Two saved synthetic quotations with different eligibility and actual policy output. |
| [Current approval](evidence/phase-8a-1c/02-current-approval.png) | Persisted non-financial approval, digest and blocked settlement review after reload. |
| [Superseded approval](evidence/phase-8a-1c/03-superseded-approval.png) | Prior digest retained after a material cap change. |

## Sources and limits

Server Actions use authenticated server-side reads and mutations with the framework's default origin protection. The database transaction contains the relevant policy recheck and record writes. [Next.js data security](https://nextjs.org/docs/app/guides/data-security) · [Next.js authentication](https://nextjs.org/docs/app/guides/authentication) · [PostgreSQL 16 transactions](https://www.postgresql.org/docs/16/tutorial-transactions.html)

An eligible sourcing proposal depends on manually reviewed terms. Recipient identity, source authenticity, live conversion and settlement compatibility remain unverified. The selected proposal stays in Awaiting approval after the internal approval is recorded. T00 requires its separate budget and execution authorization. T01 onward remains locked. The verification records are engineering evidence with synthetic data.
