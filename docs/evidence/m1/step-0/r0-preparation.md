# Revised M1 offline checks and R0 preparation

November 30, 2026. The owner approved **20 CELO**, **1 USD₮** and **$5 total acquisition and testing costs**. Stop above **10 CELO per registration** or **0.05 USD₮ payment relay fee**. Reserve revocation funds separately before execution. [Decision](../../../DECISIONS.md#revised-m1-budget-and-r0-preparation)

| Check | Result |
| --- | --- |
| Step 0 public-key derivation | **PASS offline.** The existing public secp256k1 point fixture produced the expected checksummed address. The three owner accounts, balances and expected roles are still **BLOCKED** without their public details. |
| Step 0 attribution | **PASS offline.** SDK 1.2.0 at `dd711278a72bc233ae3590c215224c769d960349` passed canonical suffix, nested input, missing and duplicate-marker limitation checks. Mined placement and organizer recognition remain unverified. |
| Step 0 fee and cap arithmetic | **PASS for arithmetic.** The refreshed registration fee fits the revised individual threshold. **BLOCKED for actual budget and reserve verification** until the wallet, applicable registrations and operation-level quotes are known. |
| R0 metadata | **PASS for a draft.** The [agent card](agent-card.draft.json) lists the real repository, existing brand asset, inactive status and no registrations. It advertises no x402, trust mechanism or deployed agent-service endpoint. |
| R0 simulation | **PASS for the tested synthetic sender and URI.** The registry returned a simulated ID and a gas estimate. Owner-specific execution readiness remains **BLOCKED**. |

## Step 0 fee and cap checks

- Celo Forno returned **8.595253632182279887 CELO** per KeyStore registration at block **84,143,365**. One registration with SDK headroom requires **9.454778995400507875 CELO**. Two require **18.909557990801015750 CELO**, leaving **1.090442009198984250 CELO** under the 20 CELO ceiling before other costs. This headroom is an available-balance requirement rather than the final fee. With an unregistered session, a fresh wallet still needs the initial admin entry. [SDK fee logic](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/keystore.ts#L222) · [Previous fee and path verification](unregistered-session.md)
- At the owner-reported November 30 reference price of **$0.0584/CELO**, 20 CELO is approximately **$1.168**. Adding 1 USD₮ at nominal parity gives approximately **$2.168** before acquisition premiums, spreads and other costs. This is illustrative and does not establish the $5 all-in limit will hold. Avoid counting the same acquired tokens again when they are later used. [CoinGecko](https://www.coingecko.com/en/coins/celo) · [CoinMarketCap](https://coinmarketcap.com/currencies/celo/)
- The **0.01 USD₮** payment and **0.05 USD₮** maximum permitted payment relay fee total **0.06 USD₮** and leave **0.04 USD₮** in a **0.10 USD₮** session cap, assuming both count and there is no prior usage. Live relay pricing and deployed fee accounting remain unverified.
- An exact revocation reserve cannot be determined from public capability information. Obtain complete fee and asset requirements for the actual owner-controlled revocation path. Hold the reserve before committing to any preceding financial action. The arithmetic headroom above is not a confirmed reserve.

## R0 unsigned simulation

The Celo registry address is `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`. The isolated viem **2.48.11** installation encoded the ERC-8004 `register(string agentURI)` overload with the exact draft-card bytes as a base64 JSON data URI. Its SHA-256 is `3a88ccc609e3b7dcb6acf109ce5953351a753b76bf003e870f764099250031f3`. The data URI was used for the simulation. The owner-approved final URI and registering account remain pending. [ERC-8004 specification](https://ercs.ethereum.org/ERCS/erc-8004) · [Celo guide](https://docs.celo.org/build/agents/8004) · [Altana network addresses](https://docs.altana.network/concepts/networks)

[Forno](https://docs.celo.org/build/tools/nodes/forno) returned chain ID **42220** and nonempty registry runtime code. Reads used block `0x503ed05` (**84,143,365**), hash `0xc67e9235a4af75ee973b70ed479c72c17fd172a1d96be5509487078d0774c18d`. Both calls used the public synthetic sender `0x000000000000000000000000000000000000dEaD` and zero value:

| RPC | Observed result |
| --- | --- |
| `eth_call` | HTTP 200, returned hypothetical next ID **10187**. This ID was not assigned to SewRelay. |
| `eth_estimateGas` | HTTP 200, **820,511 gas**. |
| `eth_gasPrice` | HTTP 200, **202,564,175,000 wei/gas** sampled separately at read time. Multiplying by the estimate gives **0.166206133793425 CELO** as an illustrative gas cost, subject to actual transaction conditions and any additional fees. |

[Requests and responses](r0-simulation.json) contain the synthetic sender and public draft metadata. The simulation did not persist state or prove future ownership, Altana execution, organizer recognition, or the real sender’s fee. Keep the **December 2, 12:00 WAT** checkpoint conditional. Actual registration would require the confirmed Loops entry wallet and final metadata URI, a refreshed estimate and individual authorization.

The public-key and attribution helpers exited 0. The RPC script exited 0. The application dependency and origin guards passed. No signing, `createWallet`, registration, transfers, acquisition or financial execution occurred. T00, T01 and M2 remain locked.
