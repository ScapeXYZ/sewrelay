# GPT-6 Luna synthetic extraction evaluation

Started 2026-12-01T23:36:37.318Z. Commit a82e88aed98fc21786547e4207727a8bb37de595. Model gpt-6-luna. Contract quotation_text_v1.

Grounded fields: 0/66. Schema valid: 0/2 measured and 0/2 dispatched. Schema unavailable: 0. Missing usage: 0.

Status: Controlled retest failed. Keep live processing stopped and report to Claude.. Latest project dashboard spend (owner reported): $0.000000.

Usage columns are provider-reported input/completion tokens. Ledger costs include conservative pricing. Dashboard values are cumulative project spend reported by the owner. Pending cases are not live results.

| Case | Mode | Status | Local run | Fallback | Attempt evidence | Grounded fields | Dashboard spend |
|---|---|---|---|---|---|---:|---:|
| synthetic-nigerian-english | order_scope | pending | — | — | — | — | — |
| synthetic-pidgin-order | order_scope | pending | — | — | — | — | — |
| synthetic-usd-order | order_scope | pending | — | — | — | — | — |
| synthetic-naira-symbol | order_scope | pending | — | — | — | — | — |
| synthetic-nigerian-quote | quotation | manual_fallback | 49c04b42-b1ee-47b2-a9ae-21962a5d993b | schema_invalid | HTTP 200, schema invalid, schema_invalid, labor/schema_invalid_shape, tokens 231/59 (cache-write 0), ledger $ 0.000058; HTTP 200, schema invalid, schema_invalid, labor/schema_invalid_shape, tokens 231/59 (cache-write 0), ledger $ 0.000058 | 0/6 | — |
| synthetic-usd-quote | quotation | pending | — | — | — | 0/6 | — |
| synthetic-pidgin-stock | quotation | pending | — | — | — | 0/6 | — |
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
