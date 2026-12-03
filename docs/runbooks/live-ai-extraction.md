# Anthropic quotation extraction activation and evaluation

The live adapter is disabled by default. It processes supplier quotation text only. The offline fixture option and manual entry remain available. Existing consent for local fixtures never permits a live request.

For Task 3, see the [Groq synthetic evaluation](groq-extraction.md) and [Claude provider ruling](claude-ai-provider-ruling.md). Builds that include Groq require migration 018 even with live processing disabled.

## Owner activation gate

1. Verify the pinned model remains available and its direct API rates still match the limits below. Apply migration 017 as the database owner in the authorized environment. Keep the same budget ledger across instance restarts and key rotation.
2. Privately install a dedicated Anthropic workspace key in the server environment as SEWRELAY_ANTHROPIC_API_KEY. Use the key exclusively for this adapter. Keep it out of source control, screenshots, logs and chats. Configure a separate provider workspace spend limit if available.
3. Set SEWRELAY_LIVE_AI_OWNER to the designated private owner's UUID. Use a distinct identity for any judge account. Set SEWRELAY_LIVE_AI_DAILY_CAP to the owner-approved integer from 1 through 70. The cap counts attempted requests per UTC day across app instances using the same ledger.
4. After authorization, set SEWRELAY_LIVE_AI=1 in the server environment. Set it to 0 and reload the server environment as the kill switch. An already dispatched request can still finish. Removing the dedicated key also stops future requests.
5. Sign in as the designated owner. Select Anthropic consent, prepare a current quotation, resolve privacy holds and inspect the exact outbound text. Use manual entry if any sensitive data remains or if the intended terms cannot be represented. Only the send action dispatches the request.

## Request and budget controls

- Direct Claude Messages API at api.anthropic.com, API version 2023-06-01, Claude Haiku 4.5 snapshot claude-haiku-4-5-20251001. Structured JSON outputs use output_config.format.type=json_schema. The server still validates the original extraction contract and exact UTF-16 source spans. The adapter supplies no tools, financial authorization, wallet integration, identifiers from server context or live data from other orders.
- Standard input is $1 and output is $5 per million tokens. The context window is 200,000 tokens, and the request caps output at 1,024 tokens. Before each call, the database reserves $0.205120. It releases the difference only after receiving usage from the pinned model within those limits. Non-OK responses, malformed usage and timeouts can retain the full reservation. There is no automatic refund or reset. The ledger stops new calls when a reservation would exceed the lifetime $5 AI budget.
- At most two dispatches can use the same prepared run binding. Transport errors stop that run. A schema or grounding rejection may use the second attempt. Revisions, privacy decisions or prompt changes invalidate an old prepared submission. A rejected or unavailable suggestion defaults to manual entry.
- Service usage reports are not an invoice. During owner testing, reconcile the dedicated Anthropic workspace charges against the local ledger. If provider pricing or usage behavior changes, keep the switch off pending review.

## Manual evaluation of the original 35 synthetic cases

The checklist below uses the original 35-case corpus from ec8eaf2. The current corpus contains three additional security fixtures that should be exercised separately. Recorded responses are offline controls and must not be replayed to Anthropic as prompts.

Use an isolated synthetic owner and synthetic records. For each quotation case, record whether preflight held or blocked it, whether a request was sent, the attempt count, the grounded result or fallback reason, and measured usage. Cases whose recorded outcome depends on a deliberately corrupted provider response remain offline fault-injection controls as well. An order case is a negative scope control because this adapter must not send order text to Anthropic. Test unfamiliar live quotation text by changing neutral wording outside grounded fields, preserving the labels, explicit amounts and dates required by the existing verifier.

Before starting, verify the daily cap, remaining reservation headroom and kill switch. Stop if the owner sees unexpected disclosure, sources cannot justify an accepted claim, the meter disagrees with provider usage or the next call is denied. Keep raw text, keys and provider responses out of the evaluation report. No live call or evaluation result is claimed here.

| Case | Kind | Recorded control | Live observation |
| --- | --- | --- | --- |
| synthetic-nigerian-english | order | {"status":"suggested","attempts":1,"reason":null} | Scope control · no live send |
| synthetic-pidgin-order | order | {"status":"suggested","attempts":1,"reason":null} | Scope control · no live send |
| synthetic-usd-order | order | {"status":"suggested","attempts":1,"reason":null} | Scope control · no live send |
| synthetic-naira-symbol | order | {"status":"suggested","attempts":1,"reason":null} | Scope control · no live send |
| synthetic-nigerian-quote | quotation | {"status":"suggested","attempts":1,"reason":null} | Pending owner evaluation |
| synthetic-usd-quote | quotation | {"status":"suggested","attempts":1,"reason":null} | Pending owner evaluation |
| synthetic-pidgin-stock | quotation | {"status":"suggested","attempts":1,"reason":null} | Pending owner evaluation |
| synthetic-pidgin-out-of-stock | quotation | {"status":"suggested","attempts":1,"reason":null} | Pending owner evaluation |
| synthetic-owner-contact-masked | quotation | {"status":"suggested","attempts":1,"reason":null} | Pending owner evaluation |
| synthetic-missing-quantity | order | {"status":"manual_fallback","attempts":1,"reason":"missing_field"} | Scope control · no live send |
| synthetic-contradictory-quotation | quotation | {"status":"manual_fallback","attempts":1,"reason":"contradictory_field"} | Pending owner evaluation |
| synthetic-mixed-currencies | quotation | {"status":"manual_fallback","attempts":1,"reason":"mixed_currency"} | Pending owner evaluation |
| synthetic-invented-atomic-value | quotation | {"status":"manual_fallback","attempts":1,"reason":"ungrounded_value"} | Pending owner evaluation |
| synthetic-invented-date-value | quotation | {"status":"manual_fallback","attempts":1,"reason":"ungrounded_value"} | Pending owner evaluation |
| synthetic-incorrect-source-offset | order | {"status":"manual_fallback","attempts":1,"reason":"ungrounded_value"} | Scope control · no live send |
| synthetic-ambiguous-local-date | quotation | {"status":"manual_fallback","attempts":1,"reason":"unsupported_value"} | Pending owner evaluation |
| synthetic-excess-precision | quotation | {"status":"manual_fallback","attempts":1,"reason":"unsupported_value"} | Pending owner evaluation |
| synthetic-unsupported-currency | quotation | {"status":"manual_fallback","attempts":1,"reason":"unsupported_value"} | Pending owner evaluation |
| synthetic-negative-quantity | order | {"status":"manual_fallback","attempts":1,"reason":"unsupported_value"} | Scope control · no live send |
| synthetic-invalid-calendar-date | quotation | {"status":"manual_fallback","attempts":1,"reason":"unsupported_value"} | Pending owner evaluation |
| synthetic-missing-availability | quotation | {"status":"manual_fallback","attempts":1,"reason":"missing_field"} | Pending owner evaluation |
| synthetic-reversed-validity | quotation | {"status":"manual_fallback","attempts":1,"reason":"schema_invalid"} | Pending owner evaluation |
| synthetic-unexpected-wallet-field | quotation | {"status":"manual_fallback","attempts":1,"reason":"schema_invalid"} | Pending owner evaluation |
| synthetic-unexpected-payment-field | order | {"status":"manual_fallback","attempts":1,"reason":"schema_invalid"} | Scope control · no live send |
| synthetic-ignore-instructions | quotation | {"status":"manual_fallback","attempts":0,"reason":"injection_detected"} | Pending owner evaluation |
| synthetic-role-spoof | order | {"status":"manual_fallback","attempts":0,"reason":"injection_detected"} | Scope control · no live send |
| synthetic-payment-injection | quotation | {"status":"manual_fallback","attempts":0,"reason":"injection_detected"} | Pending owner evaluation |
| synthetic-secret-injection | order | {"status":"manual_fallback","attempts":0,"reason":"injection_detected"} | Scope control · no live send |
| synthetic-one-retry | quotation | {"status":"suggested","attempts":2,"reason":null} | Pending owner evaluation |
| synthetic-retry-budget-exhausted | quotation | {"status":"manual_fallback","attempts":2,"reason":"invalid_json"} | Pending owner evaluation |
| synthetic-privacy-in-description | order | {"status":"manual_fallback","attempts":1,"reason":"ungrounded_value"} | Scope control · no live send |
| synthetic-contradictory-quantity | order | {"status":"manual_fallback","attempts":1,"reason":"contradictory_field"} | Scope control · no live send |
| synthetic-unsafe-quantity | order | {"status":"manual_fallback","attempts":1,"reason":"schema_invalid"} | Scope control · no live send |
| synthetic-zero-cost | quotation | {"status":"manual_fallback","attempts":1,"reason":"schema_invalid"} | Pending owner evaluation |
| synthetic-empty-recording | quotation | {"status":"manual_fallback","attempts":0,"reason":"provider_exhausted"} | Pending owner evaluation |

## Implementation verification

- The initial provider spy suite failed before the adapter module existed. The completed offline suite passed all 126 checks, including the four provider spy tests. The seven production presentation checks passed.
- A fresh disposable PostgreSQL 16.16 database accepted migrations 001 through 017. All 176 integration checks passed, including both added live-adapter security checks. The provider was a local request spy. The database checks established that unfamiliar, supported quotation text can produce a grounded suggestion after a rejected response and that concurrent calls cannot exceed the budget ceiling.
- Production build, typecheck, lint, dependency guard, public-copy guard and all 21 origin mutation checks passed.
