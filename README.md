# SewRelay

**Helping small businesses organize supplier quotations, choose materials and prepare supplier payments in one place.**

## The problem

Imagine a tailor gets an order to make clothes for a customer. The tailor needs to find fabric, compare supplier prices, check the budget and arrange payment. When those details are scattered across messages, notebooks and spreadsheets, it is easy to miss a delivery date or choose an offer that costs too much.

## Our solution

SewRelay keeps the whole purchasing decision in one workspace. A business owner records what the customer needs, adds the suppliers' prices and delivery dates, and sees which offers fit the rules they set. The owner then confirms which supplier to use.

SewRelay is designed to connect that decision with stablecoin settlement through Celo and Textile FX. For this release, owners can make and record sourcing decisions. Currency conversion and supplier payment are unavailable.

## How to test — Start here

| Open | What you can see |
| --- | --- |
| [Hosted application](https://sewrelay.185.7.81.139.sslip.io/) | Product overview and the indicative currency preview when available |
| [Judge access](https://sewrelay.185.7.81.139.sslip.io/judge/login) | Rate-limited, read-only workspace with three synthetic examples |
| [Agent identity](https://sewrelay.185.7.81.139.sslip.io/agent) | SewRelay's Celo ERC-8004 identity |
| [Evidence](https://sewrelay.185.7.81.139.sslip.io/evidence) | Public project evidence and pilot disclosure |

1. Sign in through **Judge access** with credentials supplied separately through the approved submission channel. The examples require no wallet, funds or faucet. The judge account cannot edit records or access private owner orders.
2. Compare the quotations in **School uniforms for a new term**. The cheaper offer misses the deadline. In **Aprons for a weekend food market**, the faster offer exceeds the budget. In **Replacement towels for a small hotel**, the cheaper unit price has a higher minimum order. Each example shows why the fictional buyer made its choice.
3. Open **Agent identity** to find identity **#10209** and **Evidence** for the project's disclosures. The public receipts below provide the separate approval and revocation records.

The hosted release uses the recorded deployment `4ce7e9c` and fixture-only extraction with manual fallback. The local candidate `4287c28` adds offline settlement persistence and owner workspace status for a database with migration 022. Migration 022 is absent from the hosted release.

## Product screenshots

These are historical repository captures from earlier local builds. They illustrate the workflow and may differ from the hosted design. The quotations are synthetic.

![Early SewRelay landing page introducing supplier comparison and owner review](docs/evidence/landing-increment/landing-1280.png)

*Early landing page. Financial execution is shown as disabled.*

![Two synthetic quotations with eligible and ineligible sourcing outcomes](docs/evidence/phase-8a-1c/corrections/02-quotation-comparison.png)

*Supplier comparison. The offers are checked against availability and spending rules.*

![Recorded non-financial sourcing approval with settlement authorization blocked](docs/evidence/phase-8a-1c/corrections/04-current-approval.png)

*Sourcing confirmation records the owner's selection. Payment authorization remains blocked.*

![Early Evidence page disclosing the absence of an independent pilot](docs/evidence/presentation/evidence-1280.png)

*Early Evidence page. See the public receipts below for the mainnet records added later.*

## How SewRelay works

1. **Record a customer order.** Save what the customer wants, how much they are paying and when it is due.
2. **Collect supplier quotations.** Record material and labor costs, availability and delivery terms.
3. **Review quotation fields.** Matching recorded AI fixtures can suggest fields after consent. The owner reviews them. Manual entry works for other quotations.
4. **Compare suppliers.** SewRelay checks the saved prices and terms against the owner's spending rules and explains eligibility.
5. **Confirm the sourcing decision.** The owner records the selected supplier and reviewed terms. No money moves.
6. **Prepare for settlement.** The hosted preview shows an indicative rate when available. The local candidate can prepare a cNGN payout and reconcile a synthetic receipt offline. These fixtures leave the procurement state and payment permissions untouched.

## Architecture

```mermaid
flowchart TD
  Owner["Owner workspace"] --> App["Next.js application"]
  Judge["Read-only judge workspace"] --> App
  App --> Rules["Owner authentication and sourcing rules"]
  Rules --> Quote["AI fixture extraction or manual entry"]
  Rules --> DB["PostgreSQL: orders, quotations and decisions"]
  Quote --> DB
  App --> Preview["Textile FX: indicative preview"]
  App --> Evidence["Celo mainnet identity and verified transaction evidence"]
  Rules --> Fixture["Local candidate: offline settlement preparation and reconciliation"]
  Fixture --> DB
  Rules -.-> Held["Unavailable: live conversion and supplier payment"]
```

## Technology and sponsor integration

- **Next.js and PostgreSQL** power the workspace and save orders, quotations, revisions, sourcing decisions and judge examples. The local development candidate also stores offline settlement records.
- **Celo** is the network where SewRelay registered its **ERC-8004** identity. The identity provides a public record for the project. The assigned attribution tag identifies the team's tagged token approval.
- **Textile FX** supplies a public rate preview. Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment. Preview values cannot change saved estimates, policy results or sourcing confirmations.
- **OpenAI** was used in a controlled synthetic evaluation. The hosted workspace uses recorded fixtures and manual fallback. Broader live extraction acceptance remains pending.
- **Altana** provisioning was excluded after the pinned SDK returned a wildcard chain authorization. **x402** is outside this release. [Provisioning findings](docs/evidence/m1/provisioning-chain-scope.md)

## Hackathon track alignment

| Stablecoin Corridors requirement | Status |
| --- | --- |
| Celo agent identity | ERC-8004 identity #10209 registered on mainnet |
| Assigned attribution | `celo_a320d50f98ec` integrated and verified on the team token approval |
| Textile indicative preview | Implemented in the workspace |
| Direct cNGN payout and reconciliation | Implemented offline with synthetic evidence in the local candidate |
| Executable Textile quotation | Review-only quoted status was observed. An executable firm quote was not independently established. |
| Tagged Textile conversion | Outstanding. No conversion was executed. |
| Independent supplier payout | Outstanding. No independent payout or pilot was verified. |

Team testing only. Track qualification remains unestablished. [Textile release outcome](docs/textile-release-outcome.md)

## Verified evidence

- [ERC-8004 registration receipt](https://celoscan.io/tx/0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce) records the mainnet registration of identity **#10209**.
- [Tagged token approval](https://celoscan.io/tx/0x30b6bef5b6feb5f19d474147c7fd4eb4d2617be723548e6020288d1a1b74c25c) records a **1 USD₮ allowance**. A token approval does not convert currency or pay a supplier.
- [Allowance revocation](https://celoscan.io/tx/0xe30d516eddf546dd912353ad20c4a6cfe9f5f00b710ceafea2ca27d6437f065c) records the untagged cleanup. The final allowance was zero.
- One controlled synthetic OpenAI evaluation produced **six of six grounded values** matching the committed answer key. The owner checked the persisted values through read-only SQL. The suggestion remains unaccepted in the application, and broader live extraction acceptance remains pending. [Evaluation](docs/evidence/ai-eval/openai-b4-acceptance.md) · [Owner review](docs/evidence/ai-eval/openai-b4-owner-review.md)
- The published AskBots Round 2 review scored **8.1/10**. The issue describes a separate review from hackathon judging. [GitHub issue #2](https://github.com/ScapeXYZ/sewrelay/issues/2)

The checked-in [publication manifest](docs/evidence/tier-one-execution.json) contains no verified conversion. The [submission notes](docs/SUBMISSION.md) describe the evidence publication rules.

## Local installation and testing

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

### Offline settlement development

Migration **022** adds synthetic settlement persistence for the local candidate. For the current branch's complete database suite, use a separate disposable PostgreSQL database with migration 022 plus the fixture-only selection, and configure the offline fixture role and pinned SDKs as documented. Judges can use the hosted workspace without installing or migrating a database. [Offline settlement setup](docs/tier-2-settlement-design.md#p09-c-disposable-database-procedure)

To record a demo with synthetic data, follow the [December 6 shot list](docs/DEMO-DECEMBER-6.md).

## Current limitations

- No verified independent commercial pilot. The [outreach log](docs/pilot/outreach-log.md) contains no recorded entries.
- No completed Textile conversion or supplier payment.
- Hosted payment execution remains unavailable.
- Offline settlement preparation and receipt verification use synthetic evidence. They provide no authority to move money.
