# SewRelay

Pilot stage. No independent pilot was secured. The current evidence comes from local engineering tests with synthetic data.

See the [submission draft](docs/SUBMISSION.md), [presentation verification](docs/PRESENTATION-VERIFICATION.md), [extraction review verification](docs/PHASE-8A-2B.md), [tooling workflow](docs/TOOLING.md) and [implementation tracker](docs/IMPLEMENTATION-TRACKER.md).

## Public presentation

The landing page at `/` introduces the workflow. The `/evidence` and `/agent` pages report the current evidence and identity status. All three render without database credentials. Sign in through `/login` to use the authenticated `/orders` workspace.

```sh
npm ci
npm run build
npm start
```

Open the loopback URL printed by Next.js. The production public routes and anonymous workspace boundary can be checked in a separate terminal after building with `npm run test:presentation`.

## Local owner workspace

Phase 8A.1c supports owner sign-in, order intake and revisions, manual supplier quotations, and owner-selected sourcing plans. The sourcing view compares quotations against a versioned policy and an owner-maintained recipient registry. The owner reviews the exact terms and policy evaluation before recording an immutable **Sourcing confirmation**. This does not move money. Every displayed recipient carries “Wallet control not verified.” Financial v3 approval issuance is blocked without authoritative settlement terms, and execution remains disabled.

Phase 8A.2a adds a fixture-only extraction backend with immutable masked input evidence, validation logs and separately stored suggestions. Missing fields can produce manual clarification guidance and an unsent supplier draft. The backend has no browser action or automatic promotion. See the [extraction evaluation](docs/PHASE-8A-2A.md).

Phase 8A.2b adds quotation extraction review for authenticated owners. Matching recorded fixtures run locally after consent. Owners resolve ambiguous values, review individual fields, and explicitly save a validated quotation revision. Supplier clarification drafts can be copied and marked sent by the owner. Delivery is unverified. Other quotations can use manual entry.

Use Node.js 24.14.1, pinned in [.nvmrc](.nvmrc), and the committed npm lockfile. For an isolated local PostgreSQL 16 database, apply all sixteen [SQL migrations](db/migrations/) in order as the database owner. Give the application a separate non-owner login that inherits `sewrelay_app`. Supply its local connection URL in `SEWRELAY_DATABASE_URL`. Provision a local owner with `npm run seed:owner` using a local migration connection in `SEWRELAY_SEED_DATABASE_URL` and privately supplied `SEWRELAY_OWNER_EMAIL` and `SEWRELAY_OWNER_PASSWORD`. Both dev and start scripts bind to loopback. Session cookies always set Secure, HttpOnly and SameSite=Lax.

`npm test` runs offline tests. Build before running `npm run test:db`, which also starts the production build on a temporary loopback port. The database suite writes only synthetic records to a disposable database. On the verification machine, run `powershell.exe -NoProfile -File C:\dev\sewrelay-tools\rerun-postgres.ps1` after building to verify both local roles and run the database suite. The script reads credentials privately. For a fresh installation use the [database prerequisites](docs/PHASE-8A-2B.md#database-rerun).

Presentation closeout observed 122 offline, 174 PostgreSQL and 6 public-route checks passing. The origin and financial dependency guards run during verification and builds. The presentation copy guard also runs during production builds. [Commands and observations](docs/PRESENTATION-VERIFICATION.md#closeout-verification)

The [submission draft’s market research](docs/SUBMISSION.md#external-market-context) uses published Nigerian MSME and enterprise research for context. SewRelay adoption and cost reductions remain unverified.

SewRelay is the provisional name of a production operations agent in validation for [Agents Open for Business](https://www.loops.house/agents-open-for-business).

Small production businesses fulfilling international orders have to coordinate local suppliers, materials, workers and production expenses across currencies and payment systems. SewRelay would turn each order into a production plan and prepare the expenses needed to fulfill it.

The intended users are independent small production and procurement businesses. The first pilot depends on genuine user availability.

## Proposed workflow

1. Capture order requirements and identify the materials, suppliers, labor and deadlines involved.
2. Prepare an itemized production plan, estimated expenses and any currency conversion required.
3. Route each proposed spend through a deterministic policy engine and obtain explicit human approval before any financial action.
4. Record the approved action and its outcome against the order for reconciliation.

## Hackathon targets and status

- Altana Smart Agentic Wallets is conditional on the December 1 noon eligibility and budget checkpoint.
- Textile FX is optional after M1. R0 is the conditional registration fallback. No sponsor qualification is claimed.
- **Target network** — Celo mainnet, chain ID `42220`.
- **Attribution tag** — `celo_a320d50f98ec`.
- **Deadline** — December 7, 2026, 09:00 GMT / 10:00 WAT.

Live Textile FX and Altana interoperability, organizer attribution and ERC-8004 integration remain unverified. Loops repository association is unverified. Agent wallet creation and ERC-8004 registration are pending. No pilot business or supplier has been secured.
