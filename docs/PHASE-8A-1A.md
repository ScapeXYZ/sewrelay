# Phase 8A.1a verification

T00 and all settlement tests remain locked. This increment contains the core acceptance correction and a local foundation with no financial execution, external AI provider or wallet dependency.

## Core acceptance excerpts

| Requirement | Source excerpt or check |
| --- | --- |
| Explicit precision | Order and quote both require `decimals`. The parser uses `integer(0, 255)`. Policy requires matching order and config precision, and a cross-currency rate must match both precisions. [Schemas](../src/schemas.ts) · [Policy](../src/policy.ts) |
| Exact amount arithmetic | `amount * BigInt(rate.numerator) * 10n ** BigInt(rate.toDecimals)` divided by the exact scaled denominator. Outgoing uses denominator minus one before division, incoming uses zero. Policy margin uses exact cross multiplication and receives `now` from its caller. [Policy](../src/policy.ts) |
| Authorized configuration | Chain must equal configured chain. Both assets resolve through validated configured references, with addresses, decimal precision and currency in the digest. Recipient is canonicalized as a lowercase hexadecimal address. The library cannot verify identity or quote authenticity. [Approval](../src/approval.ts) |
| Complete bindings | Canonical array contains the chain, asset tuples, recipient, principal, maximum fee, order/revision, quote ID, policy version, nonce, approval expiry, quote expiry and existing network/target constraints. [Approval](../src/approval.ts) |
| Versioned serialization | `sewrelay:supplier-payment-approval:v2` uses ordered JSON in UTF-8 and SHA-256. Prior digests require re-approval. [Core contract](PHASE-8A-PRE.md) |
| Hostile input and mutation tests | The suite independently mutates every digest field, reverses key order, rejects own `__proto__` from JSON, tests 6↔18 decimal conversion and verifies both rounding directions. [Core tests](../test/core.test.mjs) |

## Foundation verification

- Node `24.14.1`, npm `11.18.0`, Next `16.4.6`, React and React DOM `19.3.1`, pg `8.23.1`. TypeScript `5.9.3`, ESLint `10.16.0`, TypeScript ESLint parser `8.74.0`. Declaration pins are Node `24.10.0`, pg `8.23.1`, React `19.3.3` and React DOM `19.3.0`. Official npm registry versions and package repositories were checked. Registry tarball origins and integrity are in the [lockfile](../package-lock.json). Lifecycle scripts were disabled. [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) · [Next.js authentication](https://nextjs.org/docs/app/guides/authentication) · [Node crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html)
- PostgreSQL `16.16` ran on loopback in a dedicated scratch cluster. EDB portable archive SHA-256 matched the official checksum. No pre-existing PostgreSQL installation was found. Both migrations applied successfully. [EDB binaries](https://www.enterprisedb.com/download-postgresql-binaries) · [Numeric types](https://www.postgresql.org/docs/16/datatype-numeric.html) · [Constraints](https://www.postgresql.org/docs/16/ddl-constraints.html) · [Database privileges](https://www.postgresql.org/docs/16/ddl-priv.html)
- `npm test` passed 39 tests, 36 core and 3 foundation. `npm run test:db` passed 9 real PostgreSQL tests under the restricted application role. Tests exercised two synthetic owners, expired and revoked sessions, cross-owner reads and writes, explicit rollback, event insert failure, concurrent conflicts, idempotent replay, immutable records, fractional rejection and disabled financial states. [Integration suite](../test/postgres.integration.mjs)
- Typecheck, lint, library build and optimized Next.js build exited 0. The dependency guard checked 170 lockfile entries and the installed tree. An initial lint dependency graph produced an invalid optional peer and was replaced with the smaller pinned parser configuration. The final npm audit exited 0 with 0 known vulnerabilities. It checks published advisories and cannot certify the packages.
- Security boundary is a trusted local server and restricted database login. The PostgreSQL role is shared by the server. Browser owner IDs are ignored or rejected at the server boundary. The application has no public transition endpoint in this increment. Local bootstrap, server sessions and shell were tested with synthetic accounts. Production rate limiting, account recovery, deployment, and higher-risk functionality are outside this increment.

Chrome captured the actual local `next start` build at 1280 × 800. The browser confirmed unauthenticated redirect, successful synthetic login, an HTTP-only SameSite=Lax cookie, the authenticated empty workspace, and logout with a subsequent redirect. [Local sign-in](evidence/phase-8a-1a/local-app/login-local.png) · [Empty workspace with a synthetic local owner](evidence/phase-8a-1a/local-app/orders-empty-local.png)

The [public indicative dry run](evidence/phase-8a-1a/t00-dry-run/README.md) is separate from the app and is not T00 execution.
