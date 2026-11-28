# SewRelay

## Local owner workspace

Phase 8A.1b supports owner sign-in, an owner-scoped orders list, order intake, explicit confirmation into Sourcing, and manual supplier quotations. Owners can revise orders and quotations and review their history. Pasted quotation text is stored unchanged in a separate immutable record with its SHA-256 and capture time. Amounts are stored as exact atomic integers. Dates and times are shown in UTC. Quote comparison, approval workflows, AI extraction and file uploads are outside this increment. Financial execution remains disabled.

Use Node.js 24.14.1, pinned in [.nvmrc](.nvmrc), and the committed npm lockfile. For an isolated local PostgreSQL 16 database, apply the four [SQL migrations](db/migrations/) in order as the database owner. Give the application a separate non-owner login that inherits `sewrelay_app`. Supply its local connection URL in `SEWRELAY_DATABASE_URL`. Provision a local owner with `npm run seed:owner` using a local migration connection in `SEWRELAY_SEED_DATABASE_URL` and privately supplied `SEWRELAY_OWNER_EMAIL` and `SEWRELAY_OWNER_PASSWORD`. Both dev and start scripts bind to loopback. Session cookies always set Secure, HttpOnly and SameSite=Lax. Chrome was verified on literal loopback for local HTTP.

`npm test` runs offline tests. Build before running `npm run test:db`, which also starts the production build on a temporary loopback port. The database suite writes only synthetic records to the disposable PostgreSQL database. See the [safe local rerun commands and prerequisites](docs/PHASE-8A-1B.md#reproduce-locally).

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
