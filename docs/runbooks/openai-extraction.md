# OpenAI synthetic quotation evaluation

## Model, limits and evidence

The selected snapshot is gpt-5-nano-2025-08-07 for the December synthetic evaluation. OpenAI lists it as deprecated and available until December 11, 2026. Project access is unverified offline. Use only the named snapshot and stop at shutdown. A successor requires a separate review.

The adapter uses POST /v1/chat/completions with standard service_tier default, store:false, reasoning_effort:minimal, max_completion_tokens:4096 and response_format json_schema strict:true. The output cap includes reasoning. The JSON Schema shares the core field names and claim types, closes every object, and requires every named field. The wire schema omits the local offset bounds, negative zero check, UTF-16 string length and Unicode control-character constraints. Local shape validation and mandatory source grounding still reject invalid offsets, masked claims, unsupported or contradictory dates, wrong amounts and currency, unknown claims and injected output.

The consent screen identifies OpenAI as the third party receiving prepared masked text. API inputs and outputs are not used for training by default. Abuse monitoring content may be retained for up to 30 days, subject to exceptions. Zero Data Retention requires approval. The store setting does not remove abuse monitoring retention.

The listed standard price per million tokens is USD 0.05 input, USD 0.005 cached input and USD 0.40 output. For the 20 dispatch-eligible cases and 40 attempts, budgeting 4,096 input tokens per short fixture request and the full 4,096-token completion cap gives USD 0.073728 before rounding. This is an estimate, not a token count from OpenAI. At the model context limit, the per-attempt reservation is a conservative USD 0.021639. The synthetic evaluation build enforces a stricter USD 0.49 cumulative OpenAI reservation-and-settlement ceiling beneath the USD 0.50 review gate and the USD 2.00 persistent OpenAI ceiling. Shared daily call and legacy budget limits remain. Failed calls with unknown usage keep their full reservation and may stop the evaluation early. Keep the ledger and report any interruption.

Confirm the dedicated project has existing credit, auto-recharge is off, and available spending controls are configured. Use the dashboard to reconcile actual spending. Pause and escalate if forecast cost exceeds USD 0.50 or actual spending approaches USD 1.00. Do not buy credit. This is an owner action and should be recorded before activation.

## Prepare the existing local evaluation database

Stop the local app before switching. Open a private PowerShell session in the AI worktree. Using a database-owner password at psql's prompt, apply the new migration once to the isolated database. Existing Groq attempts, source text, and ledger entries are retained.

```powershell
psql -X -W -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55496 -U sewrelay_eval_owner -d sewrelay_groq_evaluation -f db/migrations/019_openai_extraction.sql
```

Use migrations 001 through 019 in order for a fresh evaluation database. The existing disposable database has an optional local migration receipt table, public.eval_migrations. To update it, compute the SHA256 of migration 019 and append its filename and hash after a successful migration. Do not recreate the database or replay migrations 001–018.

Privately configure the restricted database login URL as SEWRELAY_DATABASE_URL and the dedicated project key as SEWRELAY_OPENAI_API_KEY. From the same session:

```powershell
$env:SEWRELAY_LIVE_AI = '0'
$env:SEWRELAY_LIVE_AI_PROVIDER = 'openai'
$env:SEWRELAY_LIVE_AI_OWNER = 'ccc194a1-86da-4c77-b761-675ff2d1ef22'
$env:SEWRELAY_LIVE_AI_DAILY_CAP = '40'
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'SewRelay build failed' }
$env:SEWRELAY_LIVE_AI = '1'
npm.cmd start -- --port 3018
```

Sign in at http://localhost:3018/login as groq-evaluation@example.invalid, the existing synthetic owner. In Consent settings select **Allow OpenAI processing**. Open the original 35-case checklist and prepare the unchanged synthetic quotations again for OpenAI. Different provider bindings keep Groq and OpenAI evidence distinct. The 13 order cases and two preflight injection cases should make zero calls. The separate judge account remains ineligible. Inspect the prepared text and explicitly send only after owner approval. Record scope, HTTP, schema and grounding diagnostics, grounded-field accuracy, fallback and cost. The kill switch is SEWRELAY_LIVE_AI=0 followed by a server restart.

## Offline verification

The first node --test test/openai.test.mjs invocation failed with AssertionError: OpenAI adapter is available (expected function, received undefined). The standard service-tier assertion also failed before the explicit default was added. Tests use synthetic transport spies. No live OpenAI request was sent.

Verification completed on the AI worktree. npm.cmd test passed 135 checks. npm.cmd run test:db passed 179 checks after applying migrations 001–019 to fresh PostgreSQL 16.16 under the restricted app role. npm.cmd run test:presentation passed seven checks. Production build, typecheck, lint and git diff --check passed. The total is 321 checks, comprising the original 314, two subsequent Groq diagnostics and five OpenAI checks.
