# Textile release outcome

Claude closed direct Textile execution for this release on December 4, 2026. The owner application continues to show its public indicative rate.

Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.

The owner-local flow was prepared and passed G1 offline acceptance. The recorded D9 final runs reported **99 Textile tests and 6 settlement-envelope tests passed**, with zero failures or skips. The 105 checks were offline. They covered staged authorization and reconciliation using stubs or synthetic evidence. The separate F3 affected suites passed 33 checks. Those checks overlap the existing suites and are not included in the 105 count.

The pre-execution guard requires two independently operated Celo mainnet RPC endpoints to report heads within one block and agree on the canonical hash at the common lower height. Neither endpoint pair satisfied the head guard. The one-block limit was preserved.

| Diagnostic | RPC pair | Head gap by sample | Result |
| --- | --- | --- | --- |
| F2 | PublicNode and Forno | 2, 2, 2 blocks | All three held |
| F3 | PublicNode and dRPC | 3, 2, 2 blocks | All three held |

Both endpoints in each pair returned chain ID 42220. The common-height hashes matched and observed clock spreads were below 20 seconds. Each sample stopped at the head guard, before the remaining state checks. Neither diagnostic reached the indicative preview request. The separate F3 endpoint change is preserved locally and excluded from this release. [Sanitized RPC observations](textile-rpc-diagnostics.json)

No conversion or supplier payment was executed. The Celo ERC-8004 registration is separate identity evidence. Tier 2 settlement persistence remains roadmap only. The offline envelope stays non-executable. [Tier 2 design](tier-2-settlement-design.md)
