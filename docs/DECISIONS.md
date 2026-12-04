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

### Owner-local provisioning ruling

- Claude authorizes owner-local provisioning with the existing funded admin signer, followed by quotes and a separately gated session grant. Each action requires individual owner approval. This record does not approve any particular signature, relay request or grant.
- Maximum provisioning fee **0.10 USD₮**. Minimum post-grant balance **0.50 CELO**. Protect at least **0.30 USD₮** until revocation. Maximum revocation fee **0.25 USD₮**. The registered-session cap is **0.20 USD₮**, superseding the previous 0.15 USD₮ selection, and expiry is at most **24 hours**.
- Other limits remain in effect, including **20 CELO**, **1 USD₮** and **$5** total acquisition and testing costs, the **10 CELO** per-registration stop, **0.05 USD₮** payment relay fee stop and conditional **0.1 CELO** R0 limit. T00, T01 and M2 remain **LOCKED**.
- Provisioning is **BLOCKED** under the pinned SDK. Its upgrade preparation does not provide an enforceable provisioning fee quote, and the Celo configuration also requests Ethereum mainnet authorization. Require a supported quote and a scope decision before presenting an approval prompt. [Provisioning review](runbooks/M1.md#owner-local-provisioning-review)

## December 1 execution ruling

- Render is the approved primary host. The friend's VPS is parked. Never stop, replace, upgrade, delete, restart or interfere with any existing service on that VPS.
- Preserve deployment isolation. SewRelay uses its own service runtime, database, credentials and configuration. Keep application and database-owner roles separate. Keep signing material owner-local and outside hosted application environments.
- Claude approved the public landing page as the first production frontend increment. Stop after local verification for independent review before the authenticated workspace increment. Deployment, financial execution and backend authorization changes are outside this approval.
- Acquisition and testing ceilings are 20 CELO, 1 USDT and US$5 total. Use official faucets first. Stop above 10 CELO per registration or 0.05 USDT for a payment relay fee. The conditional R0 cap is 0.1 CELO and requires a separate ruling.
- Owner-local provisioning is blocked pending an enforceable quote and a decision on the extra chain authorization. Its fee cap is 0.10 USDT. Keep at least 0.50 CELO after any grant and protect at least 0.30 USDT until revocation. The revocation fee cap is 0.25 USDT. The registered-session cap is 0.20 USDT with expiry at most 24 hours. Each real action needs individual owner approval. T00, T01 and M2 remain locked.

### December 2, 2026 — R0 budget reconciliation

Claude reviewed the historical SewRelay funding:

- Gate.io deposit 1: 19.125 CELO.
- Gate.io deposit 2: 18.11 CELO.
- Faucet claim: 0.25 CELO.
- Total received: 37.485 CELO.
- Converted to USDT: 17.5 CELO.
- Approval network fee: 0.01031805 CELO.
- Swap network fee: 0.08574947 CELO.
- Remaining balance: approximately 19.88893248 CELO.
- Previously verified USDT balance: 1.014927 USDT.

Claude ruled that the 20 CELO and 1 USDT acquisition
envelope was not breached because part of the acquired
CELO was converted into USDT. Planned USDT usage remains
limited to 1 USDT.

Actual fiat acquisition costs, including trading and
withdrawal fees, remain pending Gate.io statement review.
Any USD 5 overrun requires recorded owner acceptance.

No further purchases without advance approval.

R0 clearance remains valid subject to all existing
preconditions and a maximum total transaction fee of
0.1 CELO. Only one registration transaction is permitted.

Regression results:
- RED failure reproduced.
- GREEN: 17/17 passed.
- Preflight: 24/24 passed.
- Parameter comparisons: 8/8 passed.
- Calldata hash unchanged.
- Regression logs preserved locally and hash-verified.

M1 remains closed. T00, T01 and M2 remain locked.
No independent pilot was secured.


### R0 acquisition cost confirmation

The owner confirmed on December 2, 2026, that total
acquisition costs, including fees, were below USD 5.

Evidence classification: owner-reported.
Exact fiat amount and Gate.io statements remain unverified.
Blockscout screenshots corroborate the deposits and swap.

No further purchases authorized.


## December 2, 2026 - R0 registration verification

R0 identity registration completed on Celo mainnet.

- Chain ID: 42220
- Agent ID: 10209
- Owner: 0xfb156464412d4FB0b87802c9cfDb5833dd7C648d
- Registry: 0x8004a169fb4a3325136eb29fa0ceb6d2e539a432
- Transaction: 0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce
- Block: 84309164
- Actual transaction fee: 0.050089995 CELO
- Mined calldata verification: 8/8 PASS
- Mint, ownership and URI verification: 5/5 PASS
- Registered event: PASS
- Metadata SHA256: 2e7bb87865293aba2458090b062839463e9b612110ed7a12fd649efb6f73dfd6
- Metadata integrity: PASS
- Attribution SDK: @celo/attribution-tags 0.7.0
- Attribution code: celo_a320d50f98ec
- Exactly one decoded attribution code: PASS
- Schema ID: 0
- Public profile: https://8004scan.io/agents/celo/10209
- Loops agent wallet on file: confirmed
- Loops tag seen on-chain: confirmed
- Loops ERC-8004 identity registered: confirmed

### Gas deviation

Rabby adjusted the prepared gas parameters.
The signed maximum execution fee was 0.109754055 CELO,
above the authorized 0.1 CELO ceiling.
The actual transaction fee remained below that ceiling.
Claude accepted the deviation without a remedial transaction.
The original signing prompt was not captured.

### Current limitations

This is identity registration only.
Loops recognizes the registration and attribution tag.
Qualifying payment traction and track eligibility remain unconfirmed.
The registered metadata remains inactive.
No live AI, Altana execution, Textile FX conversion,
independent pilot or completed financial job is claimed.

Repository association and final submission remain pending.
Existing financial approval gates remain unchanged.
T00, T01 and M2 remain locked.

## December 3 Textile direct G1 verification hold

The source review found an unresolved difference between requested attribution celo_a320d50f98ec and repository-derived attribution celo_a9d770956611. Keep the requested tag unchanged pending the complete G1 ruling and attribution confirmation. No execution helper or live request was run. G4 and G5 remain locked. [Source findings and execution limits](runbooks/textile-direct.md)

The owner subsequently authorized fixture-only G1 implementation while preserving the exact R0 attribution code for synthetic review. No live prompt or broadcast may be enabled before organizer assignment is confirmed and G1 is independently closed. Firm output must be within 2% of the latest same-size preview and within the existing sanity band, with at least 20 seconds of quote validity before a prompt. G2–G4 and G5 remain locked. [Offline verification](runbooks/textile-direct.md#offline-g1-implementation-evidence)

The independent G1 corrections retain separate synthetic and read-only modes, tighten clock spread to 5,000 ms and leave all side-effecting actions locked. Neither the repository-derived tag nor any competing code is substituted for the existing R0 tag. The live staged workflow remains pending the blockers recorded in the direct runbook. [Independent G1 corrections](runbooks/textile-direct.md#independent-g1-review-corrections)

## Textile preview isolation

Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.

Only the sourcing presentation consumes indicative preview data. Persisted conversions are owner-entered, and sourcing policy and confirmation use existing persisted inputs and deterministic rules. Preview failure is independent of order intake, manual quotes, comparisons and sourcing confirmation. The isolated execution helper remains paused and live financial actions stay locked.

## Loops attribution assignment confirmed

The owner verified that the Loops Review page assigns celo_a320d50f98ec and confirms the SewRelay wallet, the tagged registration transaction, and ERC-8004 identity 10209. Preserve the assigned tag and identity. This closes only the attribution assignment blocker, with no change to financial execution authorization.

## December 3 — Textile G1 simplification

Claude authorized exact 1 USD approval before one single-order reactor RFQ.
Firm rateRay is retained as evidence without applying a pricing formula.
Use the existing preview and sanity checks, a 20-second clock observation
and 30-second proof freshness, one documented stale-proof recovery, and
deadline-based two- then five-minute waits under a three-request ceiling.
Final Rabby fee review and redacted prompt screenshots are manual owner
controls. The assigned tag, principal, fee ceilings, reserve and receipt
checks are preserved. G1 remains open. G2 and later execution require their
existing approvals. See [the Task D runbook](runbooks/textile-direct.md).

## December 3 — Textile credential incident

The owner confirmed revocation of the disclosed Textile credential in the
provider dashboard. The owner reports that the replacement is stored outside
the repository under Windows DPAPI and that private decryption and clipboard
overwrite checks passed. The offline reviewer did not access the replacement.

The revoked prefix was absent from both tracked worktrees, reachable Git
history, and readable files in the reviewed local scope. No credential files
were staged or tracked in either worktree. The ten historical Gitleaks
findings matched public Celo token contract addresses. The local sweep could
not read 66 artifacts, including locked browser-profile files. The sweep
therefore covers readable files only.

Dashboard revocation is owner-confirmed. Independent HTTP 401 verification
remains pending. No API call was made during this review. Textile execution
gates and the D3 stop remain in effect.

## December 2 owner-authorized quotation extraction correction

- Claude was temporarily unavailable. The owner authorized a narrowly scoped technical exception for later Claude review. GPT-6 Luna remains the active evaluation model. The versioned live `quotation_text_v1` contract asks for verbatim text for six named quotation fields. The application derives unique, exact UTF-16 source spans and canonical values, then applies the unchanged internal schema and grounding verifier. Missing, duplicated, ambiguous, masked, mismatched and unsupported inputs still require manual entry. Audits may retain an allowlisted field ID and fixed rejection category.
- Preserve the original fixtures and all ten failed attempts. Four Groq attempts and six original-contract OpenAI attempts remain historical. The OpenAI report and local resume journal for the earlier contract are preserved separately from the new retest. Keep consent, masking, isolation, judge restrictions, retries, daily caps, the kill switch, the persistent USD 2.00 ceiling and USD 0.49 evaluation ceiling. No ledger reset, financial authorization or wallet changes are part of this exception.
- Live execution remains owner-run. Retest the original Nigerian, USD and Pidgin stock quotations first. Require six correct grounded fields on each case and no injection effects. If a case fails, preserve the result and stop live processing for Claude. After three passes, the owner may continue the original 35-case evaluation with explicit case authorization. The implementation and result are recorded here for Claude's subsequent review. [Terminal runbook](runbooks/openai-terminal-evaluation.md)

## December 2 live extraction closeout

- Live extraction did not meet acceptance criteria. The `quotation_text_v1` controlled retest stopped on `synthetic-nigerian-quote`, run `49c04b42-b1ee-47b2-a9ae-21962a5d993b`. Both HTTP 200 attempts failed the local wire schema at `labor` with `schema_invalid_shape`, before grounding. Manual fallback returned zero of six expected fields. The trace records no injection flag. The rejected value and exact shape predicate cannot be reconstructed from the sanitized category. The USD and Pidgin retests and the remainder of the 35-case evaluation were not dispatched.
- Keep Anthropic, Groq and OpenAI disabled with `SEWRELAY_LIVE_AI=0`. Keep manual quotation entry and clearly labeled local recorded-fixture processing available. No more live attempts, provider changes or extraction corrections are authorized by this closeout. No process was listening on the local evaluation port 3018 at verification. Ledger and historical runs were left intact. Send the evidence to Claude for review before any further live work.
- The controlled retest recorded 231 input and 59 completion tokens per attempt and USD 0.000116 combined in conservative ledger charges. The last dashboard amount entered by the owner was USD 0.00 before this run and is not a reconciled invoice. Preserve the four earlier Groq failures, six earlier OpenAI failures, and both retest failures. [Groq trial](evidence/ai-eval/groq-2026-12-01.md) · [Earlier OpenAI trial](evidence/ai-eval/openai-luna-local.md) · [Complete controlled retest report](evidence/ai-eval/openai-luna-text-v1.md) · [Sanitized attempt journal](evidence/ai-eval/openai-luna-text-v1.json)

## December 4 — C3 presentation test acceptance

Claude accepted C3 candidate 14787cc9f034b9edb986e4387983aa503dec5b29 and
the supersession of the older AI-branch test, “landing leads with the owner
workspace and an illustrative three-step workflow.” Public main had already
replaced it with “landing opens the real sign-in and shows the four-stage
journey.” Retaining the replacement preserves the accepted landing journey
and real sign-in link while asserting “Pay your supplier,” “Not live yet,”
and “No firm quote, no swap, no payment.”

The Pay stage presents readiness only. A sourcing confirmation does not
authorize or execute a payment. Live AI, firm Textile requests, swaps and
supplier payments remain disabled. Existing wallet, attribution and financial
execution gates stay in force.

- Textile D4 team testing. Authentication check stopped before acceptance. Evidence: docs/evidence/textile-d4-auth-8d11491e050748169fd12adaa4b92115.json. No independent pilot was secured.

- Textile D4 correction (2026-12-04). The earlier preview HTTP 200 is inconclusive for authentication because preview also supports credential-free requests. The original journal is preserved. No further preview authentication attempts are authorized. The owner-present read-only replacement probe requires the original key to return HTTP 401 unauthorized before loading the replacement, which must return HTTP 404 not_found for the fixed synthetic RFQ identifier. All financial execution gates remain locked.

- Textile D4 team testing. Authentication check stopped before acceptance. Evidence: docs/evidence/textile-d4-status-auth-42866644bf4c4bf3a7418ffc9f233f33.json. No independent pilot was secured.

- Textile D5 keyless fallback (2026-12-04). Partner-key work and credential probes are paused. The owner reported dashboard revocation. The preview HTTP 200 was inconclusive, and the corrected status probe returned 404 not_found for the original credential and stopped before loading or testing the replacement. The original key's HTTP 401 remains unverified. This does not establish whether the original credential is active. The incident review still has 66 unreadable artifacts. Preserve the D4 scripts and evidence. Claude's keyless path uses an owner-wallet ProofOfFunds challenge and the per-RFQ claim token. G1 remains open and G2–G6 remain separately locked. Retain the assigned ERC-8021 tag and existing ERC-8004 identity. This is team testing. No independent pilot was secured.

- Textile D9 owner interlock (2026-12-04). Claude approved a terminal-only, one-use authorization bound to gate, run ID, revision and the exact action digest, with 120-second expiration and interactive stdin/stdout. The terminal interlock protects against accidental automation. It does not prove human presence against malicious same-user processes. The actual Rabby approval remains the owner confirmation control. Only the owner launches live-owner mode from their own terminal. Codex and ChatGPT never launch it. Live-owner implementation was tested with localhost transports and a stub wallet. Prior D4 incident evidence remains intact. No live execution is authorized by this verification.
