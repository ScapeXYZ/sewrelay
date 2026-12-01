# OpenAI synthetic quotation evaluation

## Model, limits and evidence

The selected model ID is `gpt-6-luna`, OpenAI's documented replacement for GPT-5 nano. OpenAI lists this identifier without a dated snapshot. The model page excludes Free and lists Build, Launch and Grow. Verify Luna is enabled in the dedicated project's **Limits → Model usage** settings and that its key permits Chat Completions. Project access is unverified offline.

The adapter uses POST /v1/chat/completions with a fixed developer message, prepared user text, standard service_tier default, store:false, reasoning_effort:none, max_completion_tokens:4096 and response_format json_schema strict:true. The versioned quotation_text_v1 wire schema requires verbatim strings for all six named fields and closes every object. The application resolves unique exact source text and computes offsets, amounts, dates and availability. The unchanged internal schema and grounding verifier still validate all resolved claims. Unsupported, ambiguous, duplicated, masked, mismatched or injected output goes to manual entry. This correction needs no database migration beyond 020. A new prompt hash binds new runs separately from the historical attempts.

The consent screen identifies OpenAI as the third party receiving prepared masked text. API inputs and outputs are not used for training by default. Abuse monitoring content may be retained for up to 30 days, subject to exceptions. Zero Data Retention requires approval. The store setting does not remove abuse monitoring retention.

Standard price per million tokens is USD 0.10 input, USD 0.01 cached input, USD 0.125 cache writes and USD 0.50 output. Above 272,000 input tokens, input and cache rates double and output increases to 1.5 times the standard rate. Regional processing can add 10%. At 4,096 input and 4,096 completion tokens each, the 40-attempt estimate is USD 0.098304 at standard rates or USD 0.11264 when every input token is billed as a cache write and the regional premium applies. The full-context hold is USD 0.292130. Only one unsettled Luna attempt fits under the existing USD 0.49 evaluation ceiling, so unknown usage can pause evaluation early. The persistent USD 2.00 OpenAI cap, shared daily cap and combined USD 5.00 ledger remain. Settlements conservatively price cache reads at the uncached rate and include the regional premium.

Confirm the dedicated project has existing credit, auto-recharge is off, and available spending controls are configured. Use the dashboard to reconcile actual spending. Pause and escalate if forecast cost exceeds USD 0.50 or actual spending approaches USD 1.00. Do not buy credit. This is an owner action and should be recorded before activation.

## Prepare the existing local evaluation database

Stop the local app before switching. Open a private PowerShell session in the AI worktree. Using a database-owner password at psql's prompt, apply each pending migration once to the isolated database. Existing Groq attempts, source text, and ledger entries are retained.

```powershell
& 'C:/dev/sewrelay-tools/postgresql/pgsql/bin/psql.exe' -X -W -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55496 -U sewrelay_eval_owner -d sewrelay_groq_evaluation -f db/migrations/019_openai_extraction.sql -f db/migrations/020_openai_luna.sql
```

The command assumes the database is at 018. If 019 is already applied, omit its `-f` argument. Use migrations 001 through 020 in order for a fresh evaluation database. Migration 020 preserves historical model IDs and reservation amounts. The existing disposable database has a local migration receipt table, `public.eval_migrations`. Append the filename and SHA-256 of each newly applied migration. Do not recreate the database or replay applied migrations.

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

The terminal workflow is documented in the [owner-run terminal runbook](openai-terminal-evaluation.md). It uses the isolated evaluation database and submits the actual application's sign-in, consent, preparation and send forms over loopback.

The first node --test test/openai.test.mjs invocation failed with AssertionError: OpenAI adapter is available (expected function, received undefined). The standard service-tier assertion also failed before the explicit default was added. Tests use synthetic transport spies. No live OpenAI request was sent.

Verification completed on the AI worktree. npm.cmd test passed 135 checks. npm.cmd run test:db passed 179 checks after applying migrations 001–019 to fresh PostgreSQL 16.16 under the restricted app role. npm.cmd run test:presentation passed seven checks. Production build, typecheck, lint and git diff --check passed. The total is 321 checks, comprising the original 314, two subsequent Groq diagnostics and five OpenAI checks.

Luna verification passed 14 targeted provider checks, 179 database checks on fresh PostgreSQL 16.16 with migrations 001–020, the production build, lint and git diff --check. The request spy and the settlement threshold test failed against GPT-5 nano before the replacement. The database suite verified the revised hold and the unchanged shared caps.

### Offline verification of the December 2 correction

The initial `node --test test/live-quotation-text.test.mjs` run failed because the text-only grounding entry point did not exist. The completed implementation passed all three new tests, including unchanged Nigerian, USD and Pidgin quotations and negative checks for text mismatch, duplicate labels, missing labels, masking, unsupported precision, injection detection and malformed wire claims.

The full regression run passed 139 offline tests, 179 PostgreSQL 16.16 checks and seven production presentation checks, for 325 total. Build, typecheck, lint and the terminal runner's offline production login-form check passed. No live evaluation was run. Record the controlled owner-run result separately for Claude.
