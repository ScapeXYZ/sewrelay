# Phase 8A.1b verification

Verified November 28, 2026 against the local production build. This increment adds authenticated order intake and manual supplier quotations. T00 execution and T01 onward remain locked.

## Implementation

- The Orders list links to the saved owner-scoped detail. New intake records start at revision 1 and carry the owner’s order identifier, structured specification items, exact revenue, UTC deadline, evidence reference and unresolved fields. The form adapter calls the core order and quote parsers. It scales decimal text to atomic integer strings without floating-point money arithmetic. [Form adapter](../server/intake-input.ts) · [Core schemas](../src/schemas.ts)
- The owner explicitly confirms a complete specification before moving from Intake to Sourcing. The database locks the order, checks the revision and workflow version, and delegates the state change and event append to the existing transition function. [Intake migration](../db/migrations/003_intake.sql) · [State transition migration](../db/migrations/002_transitions.sql)
- In Sourcing, the owner can confirm and save structured supplier terms, validity start and expiry, source date, delivery deadline, and costs. A source file reference is stored as a reference. Optional pasted text is stored privately with the quotation and rendered as escaped text. The supplier recipient reference is captured from the manually confirmed field and must agree with the saved supplier reference for that owner. [Owner forms](../app/orders/forms.tsx) · [Intake service](../server/intake.ts)
- Each mutation derives the owner from the server session. Owner-scoped identifiers, composite foreign keys, unique request keys and request fingerprints prevent cross-owner attachment and duplicate writes. A conflicting quote insert rolls back its supplier insert. Existing immutable approvals and events keep their restrictions. [Intake migration](../db/migrations/003_intake.sql) · [Foundation migration](../db/migrations/001_foundation.sql)

## Verification

| Check | Result |
| --- | --- |
| Offline suite | 44 passed, 0 failed. Five form tests cover exact conversion, multiple specification items, and invalid order and quotation input. |
| PostgreSQL integration | 98 passed, 0 failed on loopback PostgreSQL 16.16 with the restricted application role. All 81 transition cases and nine foundation checks ran. Eight new cases cover persisted fields, anonymous and cross-owner rejection, stale revisions and versions, expired quotes, concurrent replay and confirmation, hostile pasted text, rollback, and recipient conflicts. |
| Guard, typecheck, lint and production build | Exit 0. The guard checked 170 lockfile entries and the installed tree. Next.js 16.4.6 built the owner routes without database credentials at build time. |
| npm audit | Exit 0. The official registry reported zero known vulnerabilities across 170 dependency entries at scan time. No dependencies were added. |
| Git diff and Gitleaks | Diff checks exited 0. Gitleaks 8.30.1 reported no findings in the staged text changes. Browser images were checked separately for private data. |

The browser exercised the optimized build served by `next start` on loopback with PostgreSQL 16.16 and a synthetic local owner in an isolated Chrome 157 profile. It signed in, reached the empty orders list, rejected overprecision without clearing the form, saved and opened an order, confirmed Sourcing, saved a manual quote, reloaded the order to verify persisted terms and inert pasted markup, followed the saved order link from the list, and signed out. A subsequent visit to the protected detail redirected to sign-in. A narrow-width check verified that the saved detail did not scroll horizontally at 390 CSS pixels. The screenshots contain synthetic records only.

| Screenshot | What it shows |
| --- | --- |
| [01 · Empty orders](evidence/phase-8a-1b/01-orders-empty.png) | Authenticated owner with an empty database view. |
| [02 · Validation](evidence/phase-8a-1b/02-order-validation.png) | Exact-input precision rejection with input retained. |
| [03 · Intake](evidence/phase-8a-1b/03-order-intake.png) | Saved synthetic order detail and explicit confirmation action. |
| [04 · Manual quotation](evidence/phase-8a-1b/04-manual-quote-form.png) | Structured fields and owner confirmation before saving. |
| [05 · Persisted quotation](evidence/phase-8a-1b/05-persisted-quotation.png) | Reloaded Sourcing detail with saved terms and literal pasted markup. |
| [06 · Signed out](evidence/phase-8a-1b/06-signed-out.png) | Protected order detail redirected to sign-in after logout. |

## Sources and scope

Server Actions and server-side authentication follow current guidance reviewed November 28, 2026. PostgreSQL’s transaction rules support the state/event and supplier/quotation writes. [Next.js forms](https://nextjs.org/docs/app/guides/forms) · [Next.js authentication](https://nextjs.org/docs/app/guides/authentication) · [PostgreSQL 16 transactions](https://www.postgresql.org/docs/16/tutorial-transactions.html) · [Source register](SOURCES.md#phase-8a1b-implementation-references)

The original acceptance run above preceded the revisions below. Supplier and evidence references are owner-entered data. Source authenticity and recipient identity remain unverified. Comparison, an approval workflow, AI extraction, messaging, uploads and financial execution are outside this increment. The browser evidence is local engineering work and carries no pilot or traction claim.

## Final 8A.1b acceptance corrections

- A complete paste is captured before browser form serialization. The action validates the text and sends it unchanged to PostgreSQL. PostgreSQL calculates `encode(sha256(convert_to(NEW.raw_text,'UTF8')),'hex')` and records the capture time. A composite foreign key binds the evidence to the quote, order, owner and source date. The application role can read through the owner-scoped server service and cannot update, delete or truncate the evidence tables. Text saved before this migration had already been trimmed. The migration hashes the text still available and leaves the original capture time unknown. A reference-only submission has no pasted-text evidence. [Database migration](../db/migrations/004_revisions.sql) · [Form capture](../app/orders/forms.tsx) · [Server validation](../server/intake-input.ts)
- Logical identifiers stay fixed. An order edit in Intake or Sourcing and a quotation edit in Sourcing append immutable revisions. The order row lock and revision/version checks serialize conflicting changes. Owners can correct unresolved fields in Intake and explicitly confirm the new revision. A quotation may reuse its prior paste or capture new evidence. An order revision leaves earlier quote revisions available in history and marks their terms as applying to the earlier order. [Revision service](../server/intake.ts) · [Database migration](../db/migrations/004_revisions.sql)
- The approval foreign key binds the exact order and quote revisions. The revision-only gate `current_revision_approvals` matches the current order revision and excludes a quotation with a newer revision. Historical approvals are retained. The opt-in v3 digest binds `supplierQuoteRevision` alongside `orderRevision` and keeps the previous v2 format intact. The view and digest establish revision integrity for future work. There is no approval issuance or financial execution flow in this increment. [Database migration](../db/migrations/004_revisions.sql) · [Digest builder](../src/approval.ts)
- Secure, HttpOnly, SameSite=Lax and the existing session expiry apply even when the old local HTTP environment flag is set. Next.js uses its default Server Action origin policy with no added allowed origins. The production HTTP test sends the same rendered form across origins and from the same origin with the same authenticated session. The cross-origin form is rejected and creates no order. The successful control creates one order. The test also verifies anonymous mutation rejection and owner isolation on both revision screens. [Cookie settings](../app/actions.ts) · [Configuration](../next.config.mjs) · [HTTP and database tests](../test/postgres.integration.mjs) · [Next.js data security](https://nextjs.org/docs/app/guides/data-security) · [Next.js authentication](https://nextjs.org/docs/app/guides/authentication) · [Server Actions origin policy](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions)

### Verified versions and checks

Node runtime `24.14.1` is pinned in [.nvmrc](../.nvmrc). Installed direct dependencies matched the root manifest and corresponding lockfile entries. Runtime packages were Next.js `16.4.6`, pg `8.23.1`, React `19.3.1` and React DOM `19.3.1`. TypeScript declaration packages carry independent versions: `@types/node` `24.10.0`, `@types/pg` `8.23.1`, `@types/react` `19.3.3` and `@types/react-dom` `19.3.0`. The toolchain was npm `11.18.0`, TypeScript `5.9.3`, ESLint `10.16.0`, and TypeScript ESLint parser `8.74.0`. No dependency versions changed.

| Check | Result |
| --- | --- |
| Offline suite | 45 passed, 0 failed. Includes a v3 digest check for both revision fields. |
| PostgreSQL and production HTTP | 104 passed, 0 failed on PostgreSQL 16.16. All previous tests ran, including the 81 state pairs. |
| Dependency guard, typecheck, lint, build and Git diff | Exit 0. The guard checked 170 lockfile entries and the installed tree. |
| Official npm audit | Exit 0 and zero known vulnerabilities at scan time. |
| Gitleaks | Version 8.30.1 exited 0 with no findings in staged text. Images were reviewed separately. |

The production Chrome check signed in on loopback, created a synthetic order with an unresolved field, corrected the field through a revision, confirmed Intake, pasted synthetic quotation evidence, revised the amount, reloaded history, independently calculated the displayed evidence hash, and signed out. [Intake edit](evidence/phase-8a-1b/corrections/01-revise-intake.png) · [Revision history and evidence](evidence/phase-8a-1b/corrections/02-history-and-evidence.png) · [Signed out](evidence/phase-8a-1b/corrections/03-signed-out.png)

### Reproduce locally

Use a disposable PostgreSQL 16 cluster bound to loopback. The example assumes port `55483`, a cluster admin named `postgres`, and a fresh database named `sewrelay_foundation`. Run this only in the disposable cluster. Use the `\password` prompts to set both local test passwords.

```powershell
Set-Location C:\dev\sewrelay
node --version
npm.cmd ci --ignore-scripts
psql -X -h 127.0.0.1 -p 55483 -U postgres -d postgres -W
```

```sql
CREATE ROLE sewrelay_app NOLOGIN;
CREATE ROLE sewrelay_test_admin LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE sewrelay_test_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE IN ROLE sewrelay_app;
\password sewrelay_test_admin
\password sewrelay_test_app
CREATE DATABASE sewrelay_foundation OWNER sewrelay_test_admin;
\q
```

Apply each migration once in order. `psql` prompts for the schema owner password. Enter the same local passwords at the subsequent hidden prompts. Keep connection strings in the current shell and remove them when finished.

```powershell
foreach ($migration in (Get-ChildItem db/migrations/*.sql | Sort-Object Name)) {
  psql -X -h 127.0.0.1 -p 55483 -U sewrelay_test_admin -d sewrelay_foundation -W -v ON_ERROR_STOP=1 -f $migration.FullName
  if ($LASTEXITCODE -ne 0) { throw "Migration failed: $($migration.Name)" }
}
npm.cmd test
if ($LASTEXITCODE -ne 0) { throw "Offline suite failed" }
$env:NEXT_TELEMETRY_DISABLED = '1'
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
function Read-TestUrl($role) {
  $secret = Read-Host "Password for $role" -AsSecureString
  $encoded = [Uri]::EscapeDataString([Net.NetworkCredential]::new('', $secret).Password)
  "postgresql://${role}:${encoded}@127.0.0.1:55483/sewrelay_foundation"
}
$env:SEWRELAY_TEST_ADMIN_URL = Read-TestUrl sewrelay_test_admin
$env:SEWRELAY_TEST_APP_URL = Read-TestUrl sewrelay_test_app
try {
  npm.cmd run test:db
  if ($LASTEXITCODE -ne 0) { throw "Integration suite failed" }
} finally {
  Remove-Item Env:SEWRELAY_TEST_ADMIN_URL, Env:SEWRELAY_TEST_APP_URL
  Remove-Item Function:Read-TestUrl
}
```

The integration command launches the built app on a temporary loopback port and writes synthetic rows to the disposable database. It does not need any external service.
