# SewRelay

No independent pilot was secured. The current evidence comes from local engineering tests with synthetic data.

See the [submission draft](docs/SUBMISSION.md), [UI foundation verification](docs/UI-FOUNDATION.md), [extraction review verification](docs/PHASE-8A-2B.md), [tooling workflow](docs/TOOLING.md) and [implementation tracker](docs/IMPLEMENTATION-TRACKER.md).

## Local owner workspace

Phase 8A.1c supports owner sign-in, order intake and revisions, manual supplier quotations, and owner-selected sourcing plans. The sourcing view compares quotations against a versioned policy and an owner-maintained recipient registry. The owner reviews the exact terms and policy evaluation before recording an immutable **Sourcing confirmation**. This does not move money. Every displayed recipient carries “Wallet control not verified.” Financial v3 approval issuance is blocked without authoritative settlement terms, and execution remains disabled.

Phase 8A.2a adds a fixture-only extraction backend with immutable masked input evidence, validation logs and separately stored suggestions. Missing fields can produce manual clarification guidance and an unsent supplier draft. The backend has no browser action or automatic promotion. See the [extraction evaluation](docs/PHASE-8A-2A.md).

Phase 8A.2b adds quotation extraction review for authenticated owners. Matching recorded fixtures run locally after consent. Owners resolve ambiguous values, review individual fields, and explicitly save a validated quotation revision. Supplier clarification drafts can be copied and marked sent by the owner. Delivery is unverified. Other quotations can use manual entry.

Use Node.js 24.14.1, pinned in [.nvmrc](.nvmrc), and the committed npm lockfile. For an isolated local PostgreSQL 16 database, apply all sixteen [SQL migrations](db/migrations/) in order as the database owner. Give the application a separate non-owner login that inherits `sewrelay_app`. Supply its local connection URL in `SEWRELAY_DATABASE_URL`. Provision a local owner with `npm run seed:owner` using a local migration connection in `SEWRELAY_SEED_DATABASE_URL` and privately supplied `SEWRELAY_OWNER_EMAIL` and `SEWRELAY_OWNER_PASSWORD`. Both dev and start scripts bind to loopback. Session cookies always set Secure, HttpOnly and SameSite=Lax.

`npm test` runs offline tests. Build before running `npm run test:db`, which also starts the production build on a temporary loopback port. The database suite writes only synthetic records to a disposable database. The origin coverage guard runs during verification and builds. See the [8A.1c verification](docs/PHASE-8A-1C.md) and [commands for the existing isolated test cluster](docs/PHASE-8A-1C.md#independent-postgresql-rerun).

SewRelay is the provisional name of a production operations agent in validation for [Agents Open for Business](https://www.loops.house/agents-open-for-business).

Small production businesses fulfilling international orders have to coordinate local suppliers, materials, workers and production expenses across currencies and payment systems. SewRelay would turn each order into a production plan and prepare the expenses needed to fulfill it.

The intended users are independent small production and procurement businesses. The first pilot depends on genuine user availability.

## Proposed workflow

1. Capture order requirements and identify the materials, suppliers, labor and deadlines involved.
2. Prepare an itemized production plan, estimated expenses and any currency conversion required.
3. Route each proposed spend through a deterministic policy engine and obtain explicit human approval before any financial action.
4. Record the approved action and its outcome against the order for reconciliation.

## Hackathon targets and status

- **Primary track** — Textile FX.
- **Secondary track** — Altana Smart Agentic Wallets.
- **Target network** — Celo mainnet, chain ID `42220`.
- **Attribution tag** — `celo_a320d50f98ec`.
- **Deadline** — December 7, 2026, 09:00 GMT / 10:00 WAT.

Live Textile FX and Altana interoperability, organizer attribution and ERC-8004 integration remain unverified. Loops repository association is unverified. Agent wallet creation and ERC-8004 registration are pending. No pilot business or supplier has been secured.
