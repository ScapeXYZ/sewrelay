# Owner-run terminal evaluation for OpenAI

**Evaluation closed.** The controlled `quotation_text_v1` retest failed the `labor` schema check on both attempts. Keep the live providers disabled and do not use Serve or Run for another evaluation. For manual quotation entry and labeled local fixture processing, start the app with the restricted database connection and `SEWRELAY_LIVE_AI=0`. The steps below document the historical evaluation procedure. [Final decision](../DECISIONS.md#december-2-live-extraction-closeout)

Use the AI worktree and the original isolated database at 127.0.0.1:55496. Run on Windows as the same user that created the DPAPI files. The migration command uses db-owner.dpapi instead of an interactive database password, verifies the database, role and port, applies only pending migrations 019 and 020, and verifies the resulting schema. It does not recreate the database or reset the ledger.

In the owner terminal, stop the existing local application if it is running and execute:

```powershell
Set-Location -LiteralPath 'C:/Users/USER/.codex/worktrees/363e/sewrelay'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\openai-eval.ps1 -Mode Migrate
```

In the private server terminal, use the Windows account that saved `%LOCALAPPDATA%\SewRelay\openai-key.dpapi`. The launcher reads that file after the build and owner activation prompt, then supplies the credential to Next.js.

Credential-inheritance gap confirmed; not proven to have caused the historical 401. HTTP 401 stops the run after one dispatch, records manual fallback and leaves the reservation pending reconciliation. The owner-only attempt evidence can show a fixed provider error category and validated request ID.

For historical reference, the server command is:

```powershell
Set-Location -LiteralPath 'C:/Users/USER/.codex/worktrees/363e/sewrelay'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\openai-eval.ps1 -Mode Serve
```

Confirm Luna project access, existing credit, auto-recharge off and available dashboard spending controls. Type ENABLE SYNTHETIC OPENAI only when authorizing activation. The server listens on 127.0.0.1:3018 and uses the restricted application login.

In a second terminal, run:

```powershell
Set-Location -LiteralPath 'C:/Users/USER/.codex/worktrees/363e/sewrelay'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\openai-eval.ps1 -Mode Run
```

The runner signs in as the existing synthetic owner and judge through the production login form, verifies judge isolation, and records OpenAI consent only after CONSENT OPENAI. It verifies the original fixtures against the seeded records and checks the masked source digest and versioned prompt hash against the application's rendered preparation form. It prints only the synthetic masked preview. For each case, type SEND <case-id> exactly to approve the application's send action. That action allows up to two attempts. Enter pauses. Privacy holds are recorded as manual fallback. Quote fields are never approved or saved by the runner.

The first three cases are synthetic-nigerian-quote, synthetic-usd-quote and synthetic-pidgin-stock. Each must yield all six grounded fields with verified usage and no injection flag. Failure blocks the runner. Stop the server and refer the new evidence to Claude. After all three pass, type CONTINUE 35 to continue the original evaluation. The runner counts the three successful cases toward the 35 and requests separate authorization before each remaining eligible dispatch.

Check the dedicated project dashboard when prompted and provide the cumulative project spend in USD. The runner checks the persistent ledger before dispatch, stops for forecast spending above USD 0.50 or dashboard spending at USD 0.90, and keeps the existing USD 0.49 evaluation ceiling, USD 2.00 OpenAI ceiling and UTC daily cap. It pauses on HTTP 429, unknown usage or an exhausted reservation. Grounding or injection effects, and final grounded-field accuracy below 80%, stop the evaluation for Claude. The initial 40-attempt planning estimate with cache-write and regional premiums is USD 0.11264.

The report is docs/evidence/ai-eval/openai-luna-text-v1.md. The adjacent JSON file is a local resume journal. The earlier openai-luna-local report and journal retain the six original-contract attempts. Results include only approved synthetic case IDs, run IDs, fixed diagnostics, allowlisted field IDs, provider-reported token counts, conservative ledger charges, owner-reported project spend and field counts. Provider token counts are unavailable on failed or transport-ambiguous calls with no verified usage. The project dashboard can lag. Pending rows do not represent results. Run the same command to resume an ordinary pause. If dispatch was interrupted before the application returned a run ID, the journal blocks resubmission. Inspect the existing run and ledger before asking Claude how to continue. Keep the server on loopback and stop it with Ctrl+C when done. Serve mode sets the live kill switch back to 0 on exit.

Offline preparation check:

```powershell
node.exe scripts/openai-eval.mjs --check
```

## Proposed three-case retest — prepared offline, approval pending

The historical failure and journal remain closed. The new ControlledRetest mode runs only the original Nigerian quotation, USD quotation and Pidgin stock cases, preserves the lifetime ledger, and records a separate openai-luna-controlled-retest-2 journal and report. It cannot continue into the full corpus.

Provide a private JSON object mapping exactly synthetic-nigerian-quote, synthetic-usd-quote and synthetic-pidgin-stock to three distinct, fresh quotation UUIDs on their original synthetic orders. Each quotation must be revision 1, unprocessed, owned by the configured evaluation owner, and have byte-identical original quotation source. Reuse the existing isolated database and private DPAPI credential procedure. Do not replay migrations or reset the ledger.

After separate approval, use openai-eval.ps1 -Mode Serve in the private server terminal, and openai-eval.ps1 -Mode ControlledRetest -QuoteManifest <private JSON path> in the runner terminal. Follow the existing explicit enablement, consent, dashboard and per-case SEND prompts. Stop on the first failed case.

The original request and quotation_text_v1 prompt are retained. The wire schema permits an empty string, and the prompt requests one for unavailable facts, while local validation rejects empty, overlength and control-character strings. These are possible explanations for labor/schema_invalid_shape even after strict provider schema compliance. A non-string value would instead violate the wire schema. The historical raw response was deliberately not stored, so the precise cause is unknown.

Only exact matches to the three synthetic inputs can accumulate the additional finite schemaShape categories. The diagnostic records the allowlisted field and shape category only. It retains no raw provider content, values, customer data, API keys or reasoning.

The six-attempt planning estimate is USD 0.016896 (USD 0.002816 per attempt at 4096 input and 4096 completion tokens, pricing all input at the cache-write rate with a 10% premium). The existing lifetime evaluation ceiling remains USD 0.49 inclusive of previous spend. Each call must fit a USD 0.292130 reservation, so before any new call the OpenAI ledger must be at or below USD 0.197870, with additional independent daily and combined-budget checks. No project balance or model entitlement was inspected. [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) · [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
