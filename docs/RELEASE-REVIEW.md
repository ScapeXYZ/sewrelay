# Proposed AskBots release inventory

Base commit: 908f665cc44934377aedb1a6ee14ea528f0b67ba. This list contains the paths proposed for the review commit, relative to the repository root. Existing baseline files remain inherited. Use this explicit allowlist after independent acceptance.

Proposed commit message: `feat: prepare fixture-only SewRelay review release`

## Proposed paths

```text
app/actions.ts
app/agent/page.tsx
app/brand.ts
app/evidence/page.tsx
app/judge/header.tsx
app/judge/judge.module.css
app/judge/login/page.tsx
app/judge/page.tsx
app/landing-icon.tsx
app/landing.module.css
app/login/page.tsx
app/login/password-field.tsx
app/orders/[id]/extraction/error.tsx
app/orders/[id]/page.tsx
app/orders/[id]/quotation/page.tsx
app/orders/[id]/sourcing/page.tsx
app/orders/forms.tsx
app/orders/journey.tsx
app/orders/new/page.tsx
app/orders/page.tsx
app/orders/textile-preview.tsx
app/orders/workspace.module.css
app/orders/workspace.tsx
app/page.tsx
app/presentation/presentation.module.css
app/presentation/shell.tsx
app/style.css
app/ui/brand-mark.tsx
app/ui/components.module.css
db/migrations/021_judge_workspace.sql
docs/IMPLEMENTATION-TRACKER.md
docs/RELEASE-REVIEW.md
docs/SUBMISSION.md
package.json
public/brand/symbol.svg
public/brand/tailoring-workshop.jpg
public/brand/wordmark-dark.svg
public/brand/wordmark-light.svg
README.md
scripts/seed-judge.mjs
server/judge.ts
server/textile-preview.ts
test/foundation.test.mjs
test/postgres.integration.mjs
test/presentation-http.mjs
test/production-http.mjs
test/textile-preview-http-fixture.mjs
test/textile-preview.test.mjs

```

## Scope and evidence

One tree contains the accepted action-first presentation, fixture extraction and manual procurement, deterministic sourcing and recipient checks, separate judge login and examples, and the Textile public preview. The judge migration is byte-for-byte the frozen release's 021. The fresh install procedure explicitly selects 001–016 and 021. PostgreSQL 16.16 fresh UTF-8 checks previously passed for that selection and for judge seed, password rotation, access limits and schema grants.

The ERC-8004 registration was independently refreshed using public Celo RPC. Chain ID 42220, successful receipt at block 84309164, zero transaction value, one matching mint to the recorded owner and current ownerOf(10209) all matched. [Submission and receipt details](SUBMISSION.md#identity-evidence)

Prior application baseline: 347 passing checks. Prior and current verification are distinct. Live AI, Textile conversion, Altana provisioning and supplier payments remain unavailable. No independent pilot was secured.

## Excluded workspace paths and artifacts

Keep the in-progress `scripts/textile-g1/` helper, `docs/runbooks/textile-direct.md`, and the broader uncommitted edits to `docs/DECISIONS.md`, `docs/SOURCES.md` and `docs/runbooks/M1.md` in the local workspace. The detailed local reconciliation report is ignored. The proposed change contains no screenshots, environment files, credentials, claim tokens, wallet proofs, database dumps or temporary artifacts. The tailoring image is a public product asset. Historical screenshots already tracked at the base remain inherited and are outside this publication delta. The failed AI evidence and frozen release history remain available in their separate worktree.

## Current release verification

- Built an isolated copy reconstructed from the base commit plus the 48 proposed files. Node 24.14.1, clean npm ci and production build passed. Dependency, origin and public presentation guards passed. The production presentation suite passed 8/8.
- Scanned the 48-file publication delta using redacted Gitleaks output. Four generic-api-key findings resolve to the public sellToken and buyToken contract addresses in the Textile preview adapter and its test. A separate pattern scan found no claim-token literals, private-key PEM blocks or password-bearing PostgreSQL URLs. This scan covers the proposed change.
- No standalone migration runner is shipped. The README supplies the explicit psql selection and role boundary for new UTF-8 databases. The earlier fresh database verification executed the same SQL selection through PostgreSQL using the Node client. Existing databases were not migrated for this review.
- The remaining release gate is independent acceptance of the exact allowlist. Submission and any hosting update require separate approval. Review the current published source and host identity before presenting either as this local candidate.