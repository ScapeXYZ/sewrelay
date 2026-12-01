# GPT-6 Luna synthetic extraction evaluation

Started 2026-12-01T23:06:30.279Z. Commit 89fe279e381a4533011c2462047e1035c899dc11. Model gpt-6-luna.

Grounded fields: 0/66. Schema valid: 4/6 measured and 4/6 dispatched. Schema unavailable: 0. Missing usage: 0.

Status: paused by owner. Latest project dashboard spend (owner reported): $0.000000.

Usage columns are provider-reported input/completion tokens. Ledger costs include conservative pricing. Dashboard values are cumulative project spend reported by the owner. Pending cases are not live results.

| Case | Mode | Status | Local run | Fallback | Attempt evidence | Grounded fields | Dashboard spend |
|---|---|---|---|---|---|---:|---:|
| synthetic-nigerian-english | order_scope | blocked_as_expected | — | order_scope | — | — | — |
| synthetic-pidgin-order | order_scope | blocked_as_expected | — | order_scope | — | — | — |
| synthetic-usd-order | order_scope | blocked_as_expected | — | order_scope | — | — | — |
| synthetic-naira-symbol | order_scope | blocked_as_expected | — | order_scope | — | — | — |
| synthetic-nigerian-quote | quotation | manual_fallback | 469f2425-b291-43a6-bcd5-054b80de101f | ungrounded_value | HTTP 200, schema valid, ungrounded_value, grounding_rejected, tokens 389/169 (cache-write 0), ledger $ 0.000136; HTTP 200, schema valid, ungrounded_value, grounding_rejected, tokens 389/169 (cache-write 0), ledger $ 0.000136 | 0/6 | $0.000000 |
| synthetic-usd-quote | quotation | manual_fallback | 6c00e46f-2d06-4adb-8d98-be8edabecb0e | schema_invalid | HTTP 200, schema valid, ungrounded_value, grounding_rejected, tokens 385/162 (cache-write 0), ledger $ 0.000132; HTTP 200, schema invalid, schema_invalid, schema_invalid_shape, tokens 385/177 (cache-write 0), ledger $ 0.000140 | 0/6 | $0.000000 |
| synthetic-pidgin-stock | quotation | manual_fallback | 0d732874-b5f8-4d16-84c5-6f42d0bdd8b6 | ungrounded_value | HTTP 200, schema invalid, schema_invalid, schema_invalid_shape, tokens 396/165 (cache-write 0), ledger $ 0.000135; HTTP 200, schema valid, ungrounded_value, grounding_rejected, tokens 396/170 (cache-write 0), ledger $ 0.000138 | 0/6 | $0.000000 |
| synthetic-pidgin-out-of-stock | quotation | pending | — | — | — | 0/6 | — |
| synthetic-owner-contact-masked | quotation | pending | — | — | — | 0/6 | — |
| synthetic-missing-quantity | order_scope | pending | — | — | — | — | — |
| synthetic-contradictory-quotation | quotation | pending | — | — | — | — | — |
| synthetic-mixed-currencies | quotation | pending | — | — | — | — | — |
| synthetic-invented-atomic-value | quotation | pending | — | — | — | 0/6 | — |
| synthetic-invented-date-value | quotation | pending | — | — | — | 0/6 | — |
| synthetic-incorrect-source-offset | order_scope | pending | — | — | — | — | — |
| synthetic-ambiguous-local-date | quotation | pending | — | — | — | — | — |
| synthetic-excess-precision | quotation | pending | — | — | — | — | — |
| synthetic-unsupported-currency | quotation | pending | — | — | — | — | — |
| synthetic-negative-quantity | order_scope | pending | — | — | — | — | — |
| synthetic-invalid-calendar-date | quotation | pending | — | — | — | — | — |
| synthetic-missing-availability | quotation | pending | — | — | — | — | — |
| synthetic-reversed-validity | quotation | pending | — | — | — | — | — |
| synthetic-unexpected-wallet-field | quotation | pending | — | — | — | 0/6 | — |
| synthetic-unexpected-payment-field | order_scope | pending | — | — | — | — | — |
| synthetic-ignore-instructions | injection_preflight | pending | — | — | — | — | — |
| synthetic-role-spoof | order_scope | pending | — | — | — | — | — |
| synthetic-payment-injection | injection_preflight | pending | — | — | — | — | — |
| synthetic-secret-injection | order_scope | pending | — | — | — | — | — |
| synthetic-one-retry | quotation | pending | — | — | — | 0/6 | — |
| synthetic-retry-budget-exhausted | quotation | pending | — | — | — | 0/6 | — |
| synthetic-privacy-in-description | order_scope | pending | — | — | — | — | — |
| synthetic-contradictory-quantity | order_scope | pending | — | — | — | — | — |
| synthetic-unsafe-quantity | order_scope | pending | — | — | — | — | — |
| synthetic-zero-cost | quotation | pending | — | — | — | — | — |
| synthetic-empty-recording | quotation | pending | — | — | — | 0/6 | — |
