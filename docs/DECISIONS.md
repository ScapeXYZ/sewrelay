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
