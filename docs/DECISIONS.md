# Decisions and validation status

## Naming

- SewRelay is a provisional name.
- The X account lookup returned “account does not exist.”
- The domain RDAP lookup returned no registration record.
- Trademark clearance has not been established.

## Repository and hackathon

- The project record reports that the public GitHub repository was created and hackathon enrollment was completed.
- The project record reports that attribution tag `celo_a320d50f98ec` was obtained.
- Repository association on Loops remains unverified.
- Agent wallet creation and ERC-8004 registration remain pending.
- Textile FX and Altana compatibility remains unverified.

## Pilot

- No real pilot business or supplier has been secured.
- The first pilot industry will depend on genuine user availability. Tailoring remains an initial candidate.

## Step 4 rules verification (November 28, 2026)

- A tagged Textile FX conversion in a listed corridor on Celo mainnet within the product flow and local stablecoins reaching an independent recipient satisfy the conversion and payout requirements. Bank redemption is not explicitly required. ERC-8004 and other event requirements still apply.
- The wallet entered in Loops must be the wallet from which the ERC-8004 identity is registered. Claude withdraws the earlier dedicated builder-controlled registry wallet default. The actual agent wallet and its relationship to the Altana owner and session signer remain unresolved.
- Independent users are outside the team and their wallets must not be funded by the team or main funder.
- Loops documents wallet-only Textile tagging on the returned swap calldata. Altana nested attribution and organizer credit remain unresolved. x402 seller tagging is outside scope.
- Draft submission and repository association remain unverified. Phase 7B remains **LOCKED**.

[Official Loops event rules and FAQ](https://www.loops.house/agents-open-for-business)

## Pilot and timeline

Claude widened the pilot to any genuine independent small production or procurement job. The final user-validation gate is **November 29, 2026 at noon WAT**. Steps 8 and 9 remain **OPEN**.

| Official event milestone | Time |
| --- | --- |
| Build opens and kickoff | November 20, 14:00 GMT |
| Self livestream and AskBots round 1 | November 24, livestream at 14:00 GMT |
| Altana livestream | November 25, 14:00 GMT |
| Stablecoin Corridors livestream | December 1, 14:00 GMT |
| AskBots round 2 | December 4 |
| Submissions close | December 7, 09:00 GMT / 10:00 WAT |
| Winners announcement | December 11 |

The internal submission target is **December 6**. The user proposes **80% MVP readiness before December 4** as an internal target. It is not an organizer requirement and does not override approval gates. [Official event timeline](https://www.loops.house/agents-open-for-business)

## Phase 7A supplier validation

- **Step 8 — OPEN.** Independent business owner and supplier commitments are unverified. Independent supplier consent is **PENDING**.
- **Step 9 — OPEN.** General cNGN holding and transfer capabilities are documented. Direct usability for our supplier and Textile Celo-to-NGN redemption are both **UNVERIFIED**. The [Textile discovery evidence](evidence/phase-7a/offramp/README.md) preserves the empty provider response.
- **Phase 7B — LOCKED.**

Claude approved two qualification paths for Step 9.

1. **Option A — Direct cNGN use.** An independent supplier confirms ownership of the receiving wallet on Celo mainnet, acceptance of cNGN for a genuine job, intended use of the funds, and acceptance of the risk of holding cNGN.
2. **Option B — Redemption.** An official source documents a redemption route for the cNGN the supplier would receive, including eligibility requirements, and an independent supplier confirms they would actually use it.

Neither option has passed.

## M1 authorization and limits

- Claude accepted the Altana eligibility prerequisite for this decision. M1 Step 0 is read-only. Each subsequent step requires individual approval.
- The total ceilings are **2 CELO** and **0.20 USD₮**. Use official faucets first. Additional purchases require explicit approval. Reserve sufficient funds for revocation before committing to any action.
- **STOP** if the KeyStore registration fee exceeds **0.5 CELO** or the payment relay fee exceeds **0.05 USD₮**.
- AI and hosting budgets are separate.
- This ruling supersedes the previous T00 budget and the R0 fallback. T00, T01 and M2 remain **LOCKED**.
- Step 0 stopped on November 30, 2026. The Celo KeyStore controller returned **8.622152447932545797 CELO per registration** at block **84,141,763**. This exceeds both the fee threshold and total CELO ceiling. [Step 0 evidence](evidence/m1/step-0/README.md)
- Claude subsequently restored **R0 as a conditional registration fallback at the December 2, 2026, 12:00 WAT checkpoint**. If M1 remains blocked, refer R0 to Claude for a separate ruling and individual approval before any action. The T00 budget remains superseded. T00, T01 and M2 remain **LOCKED**.
- The unregistered-session option preserves the account permission path but leaves the first-admin registration charge in place on a fresh Celo wallet. The proposed path remains **BLOCKED**. No sponsor response or fee sponsorship has been confirmed. [Alternative-path findings](evidence/m1/step-0/unregistered-session.md) · [M1 runbook](runbooks/M1.md)

### Revised M1 budget and R0 preparation

- On November 30, 2026, the owner approved Claude’s revised ceilings of **20 CELO** and **1 USD₮**, with **$5 total for acquisition and testing costs**. These limits supersede 2 CELO and 0.20 USD₮. The prior 0.5 CELO stop is superseded by **STOP above 10 CELO per registration**. The **0.05 USD₮ payment relay fee stop** and the requirement to reserve sufficient funds for revocation still apply.
- The owner reports ChatGPT verified approximately **$0.0584 per CELO** on November 30. This is a planning input. Actual acquisition, fees and spend must fit all three ceilings. Official faucets remain first and additional purchases still require explicit approval. [CoinGecko](https://www.coingecko.com/en/coins/celo) · [CoinMarketCap](https://coinmarketcap.com/currencies/celo/)
- The historical 8.622152447932545797 CELO fee is below the revised per-registration threshold. A fresh quote and a verified reserve remain necessary before any execution approval.
- R0 preparation is authorized for a draft agent card and unsigned registration simulation. The December 2, 12:00 WAT checkpoint remains conditional. No signing, `createWallet`, registration, funding or other financial action is approved here. T00, T01 and M2 remain **LOCKED**.

## December 1 execution ruling

- Render is the approved primary host. The friend's VPS is parked. Never stop, replace, upgrade, delete, restart or interfere with any existing service on that VPS.
- Preserve deployment isolation. SewRelay uses its own service runtime, database, credentials and configuration. Keep application and database-owner roles separate. Keep signing material owner-local and outside hosted application environments.
- Claude approved the public landing page as the first production frontend increment. Stop after local verification for independent review before the authenticated workspace increment. Deployment, financial execution and backend authorization changes are outside this approval.
- Acquisition and testing ceilings are 20 CELO, 1 USDT and US$5 total. Use official faucets first. Stop above 10 CELO per registration or 0.05 USDT for a payment relay fee. The conditional R0 cap is 0.1 CELO and requires a separate ruling.
- Owner-local provisioning is blocked pending an enforceable quote and a decision on the extra chain authorization. Its fee cap is 0.10 USDT. Keep at least 0.50 CELO after any grant and protect at least 0.30 USDT until revocation. The revocation fee cap is 0.25 USDT. The registered-session cap is 0.20 USDT with expiry at most 24 hours. Each real action needs individual owner approval. T00, T01 and M2 remain locked.

## December 2 owner-authorized quotation extraction correction

- Claude was temporarily unavailable. The owner authorized a narrowly scoped technical exception for later Claude review. GPT-6 Luna remains the active evaluation model. The versioned live `quotation_text_v1` contract asks for verbatim text for six named quotation fields. The application derives unique, exact UTF-16 source spans and canonical values, then applies the unchanged internal schema and grounding verifier. Missing, duplicated, ambiguous, masked, mismatched and unsupported inputs still require manual entry. Audits may retain an allowlisted field ID and fixed rejection category.
- Preserve the original fixtures and all ten failed attempts. Four Groq attempts and six original-contract OpenAI attempts remain historical. The OpenAI report and local resume journal for the earlier contract are preserved separately from the new retest. Keep consent, masking, isolation, judge restrictions, retries, daily caps, the kill switch, the persistent USD 2.00 ceiling and USD 0.49 evaluation ceiling. No ledger reset, financial authorization or wallet changes are part of this exception.
- Live execution remains owner-run. Retest the original Nigerian, USD and Pidgin stock quotations first. Require six correct grounded fields on each case and no injection effects. If a case fails, preserve the result and stop live processing for Claude. After three passes, the owner may continue the original 35-case evaluation with explicit case authorization. The implementation and result are recorded here for Claude's subsequent review. [Terminal runbook](runbooks/openai-terminal-evaluation.md)

## December 2 live extraction closeout

- Live extraction did not meet acceptance criteria. The `quotation_text_v1` controlled retest stopped on `synthetic-nigerian-quote`, run `49c04b42-b1ee-47b2-a9ae-21962a5d993b`. Both HTTP 200 attempts failed the local wire schema at `labor` with `schema_invalid_shape`, before grounding. Manual fallback returned zero of six expected fields. The trace records no injection flag. The rejected value and exact shape predicate cannot be reconstructed from the sanitized category. The USD and Pidgin retests and the remainder of the 35-case evaluation were not dispatched.
- Keep Anthropic, Groq and OpenAI disabled with `SEWRELAY_LIVE_AI=0`. Keep manual quotation entry and clearly labeled local recorded-fixture processing available. No more live attempts, provider changes or extraction corrections are authorized by this closeout. No process was listening on the local evaluation port 3018 at verification. Ledger and historical runs were left intact. Send the evidence to Claude for review before any further live work.
- The controlled retest recorded 231 input and 59 completion tokens per attempt and USD 0.000116 combined in conservative ledger charges. The last dashboard amount entered by the owner was USD 0.00 before this run and is not a reconciled invoice. Preserve the four earlier Groq failures, six earlier OpenAI failures, and both retest failures. [Groq trial](evidence/ai-eval/groq-2026-12-01.md) · [Earlier OpenAI trial](evidence/ai-eval/openai-luna-local.md) · [Complete controlled retest report](evidence/ai-eval/openai-luna-text-v1.md) · [Sanitized attempt journal](evidence/ai-eval/openai-luna-text-v1.json)
