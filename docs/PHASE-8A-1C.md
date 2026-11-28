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

## Final acceptance corrections

Baseline `283c9c3a21b1a3ab7e2c635d65a977288df67782`.

- **A — Recipient registry.** A stable supplier UUID identifies one owner-scoped recipient across revisions. The owner supplies and repeats a nonzero 20-byte hexadecimal address, selects Celo mainnet (42220), sets active status and records how control was confirmed. The server supplies owner identity and capture time. The supplier row lock and database sequence check reject competing revisions. The restricted role cannot change prior records. An absent, inactive or nonmatching latest revision blocks eligibility. Address-format validation and a human note are evidence of the owner's review. They do not establish cryptographic wallet control. [Migration 006](../db/migrations/006_recipient_approval_review.sql) · [Registry service](../server/recipients.ts)
- **B — Approval integrity.** The exact fields shown in the approval review are the fields serialized in the canonical payload. The owner explicitly confirms the shown digest. Inside the write transaction, the server locks the order and recipient, rechecks the proposal and current quote, order, policy and recipient revisions, reruns policy against database time, and recomputes the digest. Stale or altered reviews are rejected. The approval stores the linked recipient revision. The unique proposal-derived nonce and database expiry enforce uniqueness and eligibility. The current approval view requires the active confirmation state version, which is unique per order, and the latest active recipient and policy. Earlier approvals stay in history, including v1 records issued before the registry. New internal approvals use `sewrelay:non-financial-sourcing-approval:v2`. Financial v3 approval issuance is **BLOCKED** pending authoritative asset configuration, a firm quote, verified recipient and validated execution constraints. [Canonical review](../server/sourcing-review.ts) · [Approval transaction](../server/sourcing.ts) · [Current eligibility view](../db/migrations/006_recipient_approval_review.sql)
- **C — Specific origin rejection.** Reviewed installed Next.js 16.4.6 `node_modules/next/dist/server/app-render/action-handler.js` around lines 440–482. On an Origin/Host mismatch the handler logs that the host header “does not match” the origin and aborts the action. It then throws `Invalid Server Actions request.` for the rendered form path. The production integration run observed HTTP 500 with that exact mismatch diagnostic. The harness retains only a count for the two expected synthetic hosts. Each rejected request added one matching diagnostic and preserved database and session state. Corresponding same-origin forms returned HTTP 303. [Next.js data security](https://nextjs.org/docs/app/guides/data-security) · [Production HTTP harness](../test/production-http.mjs)
- **D — Coverage guard.** The build and verification scripts compare detected Server Action exports, literal command lists and mutation route methods with named production HTTP checks. Inline and re-exported actions fail closed and must be represented as named, covered actions. The guard matched 13 production mutation checks. An isolated synthetic action produced `Origin coverage mismatch. Missing [uncoveredSyntheticAction], unknown [].` and exit 1. The offline guard test also injected an uncovered command and POST route. [Origin coverage guard](../scripts/origin-coverage.mjs)

### Final verification

| Check | Result |
| --- | --- |
| Offline suite | 46 passed, 0 failed. |
| PostgreSQL 16.16 and production HTTP | 127 passed, 0 failed. The full 81-pair matrix and all 13 specific origin mismatch checks ran. |
| Recipient registry and approval | Tested malformed address, unequal entries, unsupported chain, isolation, immutable history, concurrent revisions, altered reviews, superseded revisions and expired approvals. The HTTP review fields matched the canonical payload, and concurrent or reopened approvals yielded at most one current record. |
| Dependency guard, origin coverage guard, typecheck, lint, production build and Git diff | Exit 0. |
| npm audit | Exit 0, zero known vulnerabilities from the official registry. |
| Gitleaks | Version 8.30.1 exited 0 with no findings in staged text. Screenshots were reviewed separately. |

Local Chrome verified the registry and exact approval review using a synthetic address string and an explicitly synthetic confirmation note. The browser recorded an internal approval, verified its digest after reload and showed it as superseded after a cap change. [Recipient registry](evidence/phase-8a-1c/corrections/01-recipient-registry.png) · [Comparison](evidence/phase-8a-1c/corrections/02-quotation-comparison.png) · [Exact review](evidence/phase-8a-1c/corrections/03-exact-approval-review.png) · [Current approval](evidence/phase-8a-1c/corrections/04-current-approval.png) · [Superseded approval](evidence/phase-8a-1c/corrections/05-superseded-approval.png)

### Independent PostgreSQL rerun

The existing disposable cluster uses PostgreSQL 16.16 on `127.0.0.1:55483`. Its directory is `%LOCALAPPDATA%\Temp\sewrelay-pg16-f7619d7232544c149786fd471f92c1cb`, with the cluster in `data` and portable binaries in `pgsql\bin`. The existing `sewrelay_foundation` database was verified at that address with migration 006 applied, a restricted `sewrelay_local` login, and zero non-synthetic owners. Migrations 001–006 are already applied in that database. For a fresh disposable cluster, use the [bootstrap procedures](PHASE-8A-1B.md#reproduce-locally) and apply all six migrations in order exactly once.

```powershell
Set-Location C:\dev\sewrelay
$cluster = Join-Path $env:LOCALAPPDATA 'Temp\sewrelay-pg16-f7619d7232544c149786fd471f92c1cb'
$pgctl = Join-Path $cluster 'pgsql\bin\pg_ctl.exe'
& $pgctl -D "$cluster\data" status
if ($LASTEXITCODE -ne 0) {
  & $pgctl -D "$cluster\data" -l "$cluster\postgres.log" -o '-h 127.0.0.1 -p 55483' -w start
  if ($LASTEXITCODE -ne 0) { throw 'Scratch PostgreSQL did not start' }
}
if (!(Test-NetConnection 127.0.0.1 -Port 55483 -InformationLevel Quiet)) { throw 'Scratch PostgreSQL port is closed' }

function Read-SewRelayTestUrl($role, $localCredentialFile) {
  $secure = Read-Host "Password for $role (Enter uses the existing scratch credential file)" -AsSecureString
  $password = if ($secure.Length) { [Net.NetworkCredential]::new('', $secure).Password } else {
    (Get-Content -Raw -LiteralPath (Join-Path $cluster $localCredentialFile)).Trim()
  }
  $encoded = [Uri]::EscapeDataString($password)
  "postgresql://${role}:${encoded}@127.0.0.1:55483/sewrelay_foundation"
}
try {
  $env:SEWRELAY_TEST_ADMIN_URL = Read-SewRelayTestUrl sewrelay_admin admin-pw.txt
  $env:SEWRELAY_TEST_APP_URL = Read-SewRelayTestUrl sewrelay_local app-pw.txt
  $env:NEXT_TELEMETRY_DISABLED = '1'
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
  npm.cmd run test:db
  if ($LASTEXITCODE -ne 0) { throw 'Integration suite failed' }
} finally {
  Remove-Item Env:SEWRELAY_TEST_ADMIN_URL, Env:SEWRELAY_TEST_APP_URL -ErrorAction SilentlyContinue
  Remove-Item Function:Read-SewRelayTestUrl
}
```

The test suite adds synthetic rows to this disposable database. Keep the password prompts and existing local credential files private. Avoid printing the environment variables or their values.
