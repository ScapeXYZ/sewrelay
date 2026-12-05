# SewRelay

SewRelay helps small production businesses enter customer orders, compare supplier quotations and record sourcing decisions. Pilot stage. No independent pilot was secured.

The owner workspace supports manual intake and revisions, manual quotations, deterministic sourcing checks, and explicit sourcing confirmation. Matching recorded quotation fixtures can suggest fields after consent and owner review. Other quotations use manual entry. The separate judge login shows clearly labeled synthetic examples in a rate-limited, read-only workspace.

Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.

Preview values cannot change saved conversion estimates, policy results or sourcing confirmation. Sourcing confirmation records a decision without authorizing money movement. Supplier payment is unavailable and recipient wallet control remains unverified.

- **Textile.** The application shows a public indicative rate. The owner-local helper passed offline verification and the final dual-RPC preflight. A tagged 1 USDT approval and subsequent allowance revocation were confirmed on Celo mainnet. No conversion or supplier payment was executed. Direct execution is closed for this release. [Release outcome](docs/textile-release-outcome.md)
- **AI.** Fixture extraction is available. One controlled synthetic OpenAI evaluation passed with six of six grounded values matching the answer key. The owner reviewed the persisted values through read-only SQL, not the application review screen. This does not establish broader live acceptance. The hosted workflow remains fixture-only with manual fallback. [Evaluation evidence](docs/evidence/ai-eval)
- **Altana.** Provisioning is excluded. The pinned SDK produced an EIP-7702 authorization with wildcard chain ID 0, outside the approved chain-scoping requirement. [Provisioning findings](docs/evidence/m1/provisioning-chain-scope.md)
- **Pilot.** The [outreach record](docs/pilot/outreach-log.md) has no recorded entries. No independent pilot, transaction, or verified commercial outcome was secured.

Celo ERC-8004 identity **#10209** is registered on mainnet. [Registration receipt](https://celoscan.io/tx/0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce). See the [review submission](docs/SUBMISSION.md) and [implementation tracker](docs/IMPLEMENTATION-TRACKER.md).

## Reproduce the application

Use Node.js **24.14.1** from [.nvmrc](.nvmrc) and PostgreSQL **16**. From the repository root, run:

```sh
npm ci
npm run build
npm start
```

The server binds to loopback. The landing, Agent and Evidence pages render without a database. For owner and judge sign-in, prepare the isolated database before starting. On a shared host, authentication requires HTTPS.

### Fresh local database

Use a newly created UTF-8 database. Connect to a dedicated local cluster as a PostgreSQL administrator. The following example uses `psql` and local PostgreSQL authentication. Set `PGHOST`, `PGPORT` and `PGUSER` for that cluster. Do not point these commands at an existing review or production database.

```sql
CREATE ROLE sewrelay_review_migrator LOGIN CREATEROLE;
CREATE ROLE sewrelay_review_app LOGIN;
CREATE DATABASE sewrelay_review OWNER sewrelay_review_migrator TEMPLATE template0 ENCODING 'UTF8';
```

Use `\password sewrelay_review_migrator` and `\password sewrelay_review_app` inside psql if the local authentication configuration needs passwords. Migration 001 creates the no-login group role `sewrelay_app` when absent. Run these PowerShell commands from the repository root using the migration login for the new database:

```powershell
$env:PGDATABASE = 'sewrelay_review'
$env:PGUSER = 'sewrelay_review_migrator'
$ids = (1..16) + 21
foreach ($id in $ids) {
  $matches = @(Get-ChildItem -File -LiteralPath db/migrations -Filter ('{0:D3}_*.sql' -f $id))
  if ($matches.Count -ne 1) { throw "Expected one migration for $id" }
  psql -X -w -v ON_ERROR_STOP=1 -f $matches[0].FullName
  if ($LASTEXITCODE -ne 0) { throw "Migration $id failed" }
}
```

Use a private PostgreSQL password file if local scram authentication requires one. The explicit selection preserves the numbering gap. It applies **001–016 and 021** only. Migrations 017–020 are present for live-AI development and are excluded from this fixture-only setup. The migration files own their transactions. The procedure is for fresh databases and must not be replayed over existing judge objects.

As the local cluster administrator, grant `sewrelay_app` to `sewrelay_review_app`, remove `CREATEROLE` from `sewrelay_review_migrator`, and restrict database connections to the intended logins:

```sql
GRANT sewrelay_app TO sewrelay_review_app;
ALTER ROLE sewrelay_review_migrator NOCREATEROLE;
REVOKE CONNECT ON DATABASE sewrelay_review FROM PUBLIC;
GRANT CONNECT ON DATABASE sewrelay_review TO sewrelay_review_migrator, sewrelay_review_app;
```

Provision accounts from a private shell. Set `SEWRELAY_SEED_DATABASE_URL` to the loopback migration-role URL. Set `SEWRELAY_OWNER_EMAIL`, `SEWRELAY_OWNER_PASSWORD`, `SEWRELAY_JUDGE_EMAIL` and `SEWRELAY_JUDGE_PASSWORD` privately with distinct owner and judge emails. Run:

```sh
npm run seed:owner
node scripts/seed-judge.mjs
```

The judge seeder creates three synthetic examples. Re-running it updates the judge credential and invalidates judge sessions while retaining one copy of each example. Start the application with the restricted app login URL in `SEWRELAY_DATABASE_URL`. Use `/login` for the owner and `/judge/login` for the judge. Keep credentials out of files tracked by Git.

Run `npm run test:presentation` after building. `npm test` runs offline tests. For the write-capable database suite, use a separate fresh disposable database and set `SEWRELAY_TEST_ADMIN_URL` and `SEWRELAY_TEST_APP_URL` privately. Then run `npm run test:db`. See the [historical test harness notes](docs/PHASE-8A-2B.md#database-rerun).
## Demonstrate the integrated workflow

Use an isolated local database seeded with synthetic records. Sign in at /login, create an order, enter exact quotation terms, compare the available suppliers and confirm a sourcing choice. Matching recorded fixtures can illustrate the owner-reviewed extraction path. For other quotations, enter the fields manually. Show the payment boundary and open /evidence for the separate registration and team-execution records. Use the [December 6 narration and shot list](docs/DEMO-DECEMBER-6.md).

The application reads only the checked-in publication manifest at [Tier 1 evidence](docs/evidence/tier-one-execution.json). The empty manifest is intentional until a real team conversion has passed independent receipt, Transfer and attribution verification and its sanitized record is approved for publication. Its schema check verifies local consistency. An explorer URL or a syntactically valid hash alone does not prove execution. The display grants no financial permission.