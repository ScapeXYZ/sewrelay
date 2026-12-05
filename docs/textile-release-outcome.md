# Textile release outcome

Direct Textile execution was closed for this release on December 5, 2026. The owner application continues to display Textile's public indicative rate on Celo mainnet.

## Execution outcome

| Gate | Recorded outcome |
| --- | --- |
| G1 | Offline helper acceptance passed |
| RPC preflight | PublicNode and Alchemy passed the required head and canonical-hash checks |
| G2 | Tagged USD stablecoin approval confirmed on Celo mainnet |
| G3 | Original run stopped; separate S1 recovery reached quoted status in review-only mode |
| G4 | Swap not executed |
| G5 | Supplier payment not executed |
| G6 | Untagged allowance revocation confirmed |

## Mainnet evidence

Network: Celo mainnet, chain ID 42220.

### G2 - tagged approval

- Transaction: https://celoscan.io/tx/0x30b6bef5b6feb5f19d474147c7fd4eb4d2617be723548e6020288d1a1b74c25c
- Block: 84513354
- Receipt: successful
- Approved amount: 1 USDT
- Attribution: celo_a320d50f98ec
- Verified transaction fee: 0.010790653953 CELO

This was a token approval, not a stablecoin conversion or supplier payment.

### G3 - S1 recovery

The original journal was preserved. A separate S1 run referenced the verified G2 approval.

The owner confirmed signing the proof of funds in Rabby. The helper subsequently reported quoted status with reviewOnly=true.

The interface displayed "Action stopped. Review run status before doing anything else." The exact reason was not recorded in the inspected journal fields.

No executable firm quote was independently established. No swap was submitted. Reservation release was not independently verified.

### G6 - allowance cleanup

- Transaction: https://celoscan.io/tx/0xe30d516eddf546dd912353ad20c4a6cfe9f5f00b710ceafea2ca27d6437f065c
- Block: 84529809
- Receipt: successful
- Attribution: none; cleanup transaction only
- Final USDT allowance: zero
- Final USDT balance: 1.014927
- Final cNGN balance: zero
- Final CELO balance: approximately 19.8217591958586
- Confirmed and pending nonce: 5

The final allowance and balances were checked through read-only mainnet queries. Complete pre-broadcast wallet fee-review evidence was not retained.

## Historical RPC diagnostics

| Diagnostic | RPC pair | Head gap by sample | Result |
| --- | --- | --- | --- |
| F2 | PublicNode and Forno | 2, 2, 2 blocks | Held |
| F3 | PublicNode and dRPC | 3, 2, 2 blocks | Held |
| Alchemy | PublicNode and Alchemy | 0, 0, 0 blocks | Passed |

The one-block head-gap guard was preserved. The F2 and F3 samples stopped before the remaining state checks and did not reach the indicative preview request.

[Historical sanitized RPC observations](textile-rpc-diagnostics.json)

[Alchemy preflight evidence](textile-alchemy-rpc-acceptance.md)

## Offline verification

The earlier D9 acceptance recorded 99 Textile tests and 6 settlement-envelope tests passing. The F3 affected suites recorded 33 overlapping checks.

Final helper integration recorded 137 Node tests and two PowerShell security checks passing, with zero failures or skipped Node tests. These suites overlap earlier checks and are not additive.

Credential redaction, bounded authorization, receipt reconciliation, replay protection and separate S1 journal behavior were covered using offline fixtures and stubs.

## Release limitations

- No stablecoin conversion was completed.
- No supplier payment or independent recipient payout was completed.
- No qualifying independent commercial job or traction was established.
- The tagged approval is not a qualifying Textile corridor conversion.
- Celo ERC-8004 registration remains separate identity evidence.
- Private journals and credentials remain excluded from the repository.
- The original journal and its backup matched at final verification; an earlier historical manifest hash was not reproduced.

The application remains a procurement and sourcing workspace with financial execution disabled. Tier 2 settlement persistence remains roadmap only.

[Tier 2 design](tier-2-settlement-design.md)
