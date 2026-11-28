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

Draft revision editing is outside this increment. An order saved with unresolved fields stays in Intake. Supplier and evidence references are owner-entered data. Source authenticity and recipient identity are unverified. Comparison, approval records, AI extraction, messaging, uploads and financial execution remain outside the implemented workflow. The browser evidence is local engineering work and carries no pilot or traction claim.
