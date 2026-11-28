# SewRelay

## Local foundation

Phase 8A.1a includes an owner sign-in and sign-out flow, server-managed sessions, an owner-scoped order list, a PostgreSQL 16 foundation and a tested order-transition service. The interface shows a real empty state when no local orders exist. Intake, quote comparison and approval screens are outside this increment. Financial execution is disabled in server and database code. Phase 7B, T00 and subsequent tests remain locked.

Use Node.js 24 and the committed npm lockfile. For an isolated local PostgreSQL 16 database, apply the two [SQL migrations](db/migrations/) in order as the database owner. Give the application a separate non-owner login that inherits `sewrelay_app`. Supply its local connection URL in `SEWRELAY_DATABASE_URL`. Provision a local owner with `npm run seed:owner` using a local migration connection in `SEWRELAY_SEED_DATABASE_URL` and privately supplied `SEWRELAY_OWNER_EMAIL` and `SEWRELAY_OWNER_PASSWORD`. The password is hashed with scrypt. Keep credentials out of Git and logs. Set `SEWRELAY_LOCAL_HTTP=1` only for loopback HTTP, then run `npm run dev`. Both dev and start scripts bind to loopback.

`npm test` runs offline tests. `npm run test:db` requires a freshly migrated disposable loopback database named `sewrelay_foundation`, with `SEWRELAY_TEST_ADMIN_URL` and `SEWRELAY_TEST_APP_URL` set for the schema owner and restricted login respectively. Tests add synthetic records to that database. See the [verification notes](docs/PHASE-8A-1A.md).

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
