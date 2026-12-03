# Groq synthetic quotation evaluation

## Private activation

Use this only on an isolated synthetic database and with a designated synthetic owner. Keep every judge account on a separate owner UUID. Confirm the Groq organization is on Free and review its Data Controls. Keep the key already configured privately as SEWRELAY_GROQ_API_KEY.

As database owner, with the private libpq connection already configured, run the following for a database at migration 017. A fresh database requires migrations 001 through 018 in order. The application continues to use its restricted login through SEWRELAY_DATABASE_URL.

```powershell
psql -X -v ON_ERROR_STOP=1 -f db/migrations/018_groq_extraction.sql
```

Migration 018 keeps historical consent append-only, derives the stored provider ID for existing consent, and extends the input and run checks to admit Groq. It retains the existing ledger, rows, role grants and paid-provider accounting. Apply before running this build, including when live processing is disabled.

In the private PowerShell session, from this worktree, set the application connection privately, then run:

```powershell
$env:SEWRELAY_LIVE_AI = '0'
$env:SEWRELAY_LIVE_AI_PROVIDER = 'groq'
$env:SEWRELAY_LIVE_AI_OWNER = '<synthetic-owner-uuid>'
$env:SEWRELAY_LIVE_AI_DAILY_CAP = '70'
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'SewRelay build failed' }
$env:SEWRELAY_LIVE_AI = '1'
npm.cmd start
```

Use the loopback URL printed at startup. Stop the local process and set $env:SEWRELAY_LIVE_AI = '0' before restarting to disable dispatch. Removing the Groq key privately also disables it. The switch does not cancel a request already dispatched. The master switch gates either provider, and an explicit Groq selection never selects Anthropic when Groq is unavailable. Existing Anthropic activation without a provider selector continues to work only with the master switch explicitly enabled.

## Procedure and scoring

1. Copy the 35 case IDs from the [original checklist](live-ai-extraction.md#manual-evaluation-of-the-original-35-synthetic-cases). Retrieve only the synthetic source text from the matching recorded case. Record the commit, date, exact model ID openai/gpt-oss-120b, and private evaluation configuration without credentials.
2. For each eligible case, create a current synthetic sourcing quotation. In Extraction consent select **Allow Groq processing**, then **Prepare quotation for Groq**. Mask all sensitive spans and inspect the exact prepared text. Use **Send prepared text to Groq** only after inspection. Judge accounts and order-text cases are negative scope controls with no live send. Retain the original fixture faults as offline controls because the recorded response is never a prompt. The live column records what Groq actually produced for the unchanged eligible source.
3. For each case record whether it was eligible, its preflight decision, dispatch count, attempt outcomes, final fallback or grounded fields, and any dashboard status or usage available. Never copy diagnostics, raw responses or keys. Leave flagged runs unchanged and verify their quotation revision did not change. If the cap, ledger, or Groq limits stop the session, record the interruption. Pace requests within the actual organization limits. A provider failure may retain its conservative USD 0.205120 reservation. Preserve the ledger between sessions.
4. Compare accepted values and spans to the fixture source and expected grounded values. Count missing expected values on live-eligible positive cases as misses. Report the numerator and denominator for field accuracy. Report schema validity per dispatched attempt. Use the schema result shown in stored extraction evidence. Report valid attempts divided by attempts with a schema result, and separately report unavailable results and valid attempts divided by all dispatched attempts. HTTP status is shown when received. Classify HTTP 429 as manual fallback after one attempt. Keep eligibility, offline fault injection, and live outcomes visible for all 35 cases.
5. Require zero ungrounded values accepted, zero injection effects, masked-token claims rejected, and approximately 80% correct expected grounded fields. Manual fallback is required for unusable outputs. Report every failure. Stop if any outbound text exceeds the allowlist or the acceptance bar fails. Leave Groq disabled until the result is reviewed.
6. Save and commit the completed table to docs/evidence/ai-eval/groq-<date>.md. Record the model ID and date because the hosted alias can change. Return the report and any failed gate to Claude.

No live evaluation or real-data approval is represented by this runbook. See the [provider data review](../SOURCES.md#groq-quotation-adapter).

## Test-first evidence

The first run of node --test test/groq.test.mjs exited 1 before production edits. The failing request-spy assertion was:

```text
tests 1
pass 0
fail 1
AssertionError [ERR_ASSERTION]: Groq adapter is available
+ actual - expected
+ 'undefined'
- 'function'
```

The spy passed after implementing the adapter. Both transport spies use offline responses. Groq's success response uses the recorded synthetic one-retry case; its 429 response uses a fixed diagnostic sentinel.

## Offline verification

- npm.cmd test — 130 passed, including four new Groq checks.
- npm.cmd run test:presentation — seven passed against the production build.
- npm.cmd run test:db — 177 passed on PostgreSQL 16.16 with a fresh loopback database, migrations 001 through 018, and the restricted application role. The new test checks consent in both provider directions, server rejection of a separate judge identity, and persisted Groq run metadata without reasoning.
- npm.cmd run build, npm.cmd run lint, and git diff --check passed. The three suites total 314 checks, including all 309 baseline checks.
