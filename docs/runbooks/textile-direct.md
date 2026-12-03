# Textile direct G1 source review

Reviewed December 3, 2026 WAT. G1 remains open. This document records verified inputs and blockers before selecting execution policy or running a firm RFQ.

## Verified integration facts

- Celo chain 42220. USDT (6 decimals) is `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e`; cNGN (6 decimals) is `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f`. The listed LimitOrderReactor is `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3`, the fee controller is `0x356f4FBe18893997D2F893AE8860eD6060b4521d`, and canonical Permit2 is `0x000000000022D473030F116dDEE9F6B43aC78BA3`. The RFQ flow directs approval to the validated reactor. [Address book](https://fx-docs.textilecredit.com/protocol/address-book)
- EIP-712 Proof of Funds uses domain name Textile Proof of Funds, version 2, and the selected chain ID, with no verifying contract. Its ordered fields are purpose (string), wallet (address), chainId (uint256), nonce (bytes32), and issuedAt (uint256, Unix milliseconds). The purpose must use the exact documented literal. Keyless firm requests submit only nonce, issuedAt, and signature inside takerProof. The default proof window is ±60 seconds against Textile's clock. [Authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html)
- Exact-input sellAmount is the gross, fee-inclusive cap. takerPays is the exact debit and approval amount; feeAmount is already included. Bundled quotes use the supplied swap transaction and cannot safely be reconstructed from the first signed order alone. expiresAt is the accept cutoff and orderDeadline is the earliest signed-order deadline. latestOrderDeadline controls the remaining reservation horizon. The documented status response cannot recover quote calldata or a lost claim token. [RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html)
- HTTP 200 no_quote is an ordinary terminal RFQ result. Auth failures, fund shortfalls and rate limits have distinct documented handling. A firm-request timeout does not cancel venue-side work; the documented timeout is 75 seconds. A submitted swap is reconciled independently of the status-report request. Failed or expired statuses can be corrected by late indexing. [Errors](https://fx-docs.textilecredit.com/api/v2/errors.html) · [RFQ status](https://fx-docs.textilecredit.com/api/v2/rfq.html)
- Installed viem 2.48.11 and @celo/attribution-tags 0.7.0 were inspected locally. The package exports toDataSuffix, fromDataSuffix, codeFromRepo and verifyTx. toDataSuffix encodes the requested code, but codeFromRepo applied to ScapeXYZ/sewrelay returns celo_a9d770956611. The requested celo_a320d50f98ec is a different code. The builder guide calls for checking repository-derived codes and distinguishes valid custom tags from recognized attribution. [Celo guidance](https://github.com/celo-org/attribution-tags/blob/main/BUILDERS.md)

## Required decisions

Recover Claude's complete G1 ruling and obtain organizer evidence or a ruling on the exact tag assignment. Do not substitute codes. Confirm the approved price reference and acceptance threshold, and authority for any closing or recovery action. The endpoint docs describe an opaque executable swap payload and display values. Establish the deployed ABI and exact executable constraints before trusting any payload on the strength of the JSON display fields alone.

## Limits and evidence

Approval 0.05 CELO, swap 0.25 CELO, optional payment 0.05 CELO, cleanup 0.05 CELO, total 0.40 CELO, reserve 0.50 CELO, maximum principal 1 USDT and protocol fee at most 1%. G4 and G5 remain locked. Use an explicit owner decision at each authorized boundary. A timeout or unknown broadcast outcome requires reconciliation before another request or wallet submission.

Keep claim tokens and signatures out of public evidence, browser exports, and logs. Store claim tokens only in permissions-restricted owner-local storage outside the repository. Redacted evidence should contain verified public transaction information and allowlisted status categories only.

No helper launched. No fixtures run, no dependencies installed, and no proof, firm RFQ or transaction sent.


## Offline G1 implementation evidence

The helper lives in scripts/textile-g1/helper.mjs. Run from C:/dev/sewrelay with Node 24.14.1 and the existing pinned temporary SDK directory:

```powershell
node scripts/textile-g1/helper.mjs
node --test scripts/textile-g1/helper.test.mjs
```

Open the printed loopback URL. Check connected wallet reads chain and already-authorized accounts only. Review fixture then Reconcile fixture advance the synthetic state. Every route that could request a proof, firm RFQ, approval, swap, payment, cleanup or broadcast is locked. No browser or server route accepts claim tokens or signatures. The synthetic claim token is in-memory test data. Production claim-token storage, live clock and RPC adapters, and signing or broadcast orchestration are outside this artifact.

The state directory is outside Git under the local temporary directory. Intent and outcome records are exclusive, flushed, and append-only. Review and reconciliation are distinct, revision-checked requests. Restart using node scripts/textile-g1/helper.mjs --resume followed by the printed state-directory path. An interrupted attempt or a reviewed run whose in-memory plan was lost displays recovery hold. It never replays the request. Items persisted to the journal are phase, revision, named reason, and hashes where relevant. The only saved transaction hash is from the synthetic receipt.

The accepted contract shape is direct executeBatch with canonical ABI encoding. Sourcify reported a verified match and Blockscout reported a verified LimitOrderReactor at the Celo address. Both ABIs specify a payable executeBatch with one SignedOrder array of bytes order and bytes sig. Textile identifies the pinned UniswapX closure. The helper decodes each order, rejects unknown callbacks and destinations, checks paired tokens, maker recipients, deduplicated maker nonces and amount totals, and conservatively rejects unsupported layouts. The exact zero-value call is tagged once and bound to the synthetic simulation response. This validates fixture observations and makes no live RPC calls. [Sourcify verified ABI](https://sourcify.dev/server/v2/contract/42220/0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3?fields=abi) · [Blockscout ABI](https://celo.blockscout.com/api/v2/smart-contracts/0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3) · [Pinned UniswapX](https://github.com/Uniswap/UniswapX/tree/df1dbfe2439c3c648ab5e3089953780ab7fc40b7)

The fixture checks a 2% firm-versus-preview bound for the same 1 USDT cap, the existing ±25% band around 1,440 cNGN/USDT, at least 20 seconds of signing-window headroom, and a conservative 15-second maximum spread between fixture clocks. Nonzero standing allowance differing from the exact debit stops the run. The approval must reconcile before accepting the fixture swap evidence. Nonce disagreements and unsafe caps stop review. The 0.50 CELO reserve and 0.40 CELO aggregate ceiling are preserved.

The success scenario and all negative variants are synthetic and generated against the documented contracts. They are not recorded live firm quotes. The original preview suite and its recorded evidence were left untouched. Test-first run failed because the helper did not yet exist. The final targeted run passed 23 checks. It covers Host/Origin/session enforcement, live-route rejection, duplicate steps, interrupted intent recovery, sanitized output, quote and price failures, expiry, contract and calldata mismatches, funds, auth and rate limits, gas and nonce failures, duplicate attribution, allowance, simulation binding, unknown broadcast, and receipt/status disagreement.

The prior source-review hold still applies to live stages. Offline fixture implementation is complete for independent G1 review. This is not a G1 closeout, and no tag selection or live phase has been authorized.

## Independent G1 review corrections

The helper now limits clock spread to 5,000 ms and protects the state endpoint with the session token. It validates the original exact approval before adding one assigned-code suffix to approval and swap. The captured live preview is retained as the inverse-rate fixture. The v2 firm example shows the opposite arithmetic convention and does not define Celo firm orientation or rounding. The live firm parser fails closed. The separate read-only mode uses Textile HTTP Date as advisory clock evidence; it is not a documented proof-clock endpoint. [RFQ reference](https://fx-docs.textilecredit.com/api/v2/rfq.html) · [Proof of Funds](https://fx-docs.textilecredit.com/api/v2/authentication.html)

The deployed verified source for the Celo reactor decodes LimitOrder, calls the configured fee controller during prepare and transfers output tokens to the signed recipients. The verified fee controller uses immutable fee basis points and recipient and floors the fee over aggregated outputs per token. The helper accepts only the single-output shape per order. Before using simulation results the read-only adapter verifies chain, both token precisions, the reactor's fee controller, 2 bps, a nonzero recipient, nonce agreement, and exact on-chain allowance. The gas result is execution-only and explicitly cannot authorize action. [Deployed reactor](https://celo.blockscout.com/api/v2/smart-contracts/0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3) · [Deployed fee controller](https://celo.blockscout.com/api/v2/smart-contracts/0x356f4FBe18893997D2F893AE8860eD6060b4521d)

Windows claim storage uses a dedicated temp directory, a protected DACL with a single current-user FullControl rule, and user-scoped DPAPI. Both the directory and the token file must pass explicit ACL and reparse-point checks on read. The token uses an internal process pipe, stays out of process arguments, and is never part of evidence. A synthetic token passed the Windows round-trip test. [Windows DPAPI-backed SecureString](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/convertfrom-securestring?view=powershell-5.1)

Launch with node scripts/textile-g1/helper.mjs for synthetic mode, or pass --read-only for public chain checks and an indicative preview on explicit request. This review used mocks for the adapters, not a real venue session. Run node --test scripts/textile-g1/helper.test.mjs scripts/textile-g1/adapters.test.mjs. 37 targeted checks passed. The staged lifecycle and recovery model is exercised offline through quote cancellation, reservation handling, confirmed approval, fresh quote, simulation and separately authorized swap. It is separate from the current two-step fixture interface. Live firm, cancellation, wallet signing and broadcasts have no exposed or connected workflow.

Still required before live stage integration: independent G1 closure, an authoritative firm-rate convention and clock binding for the Celo corridor, a documented reservation-clear observation, an all-in Celo fee bound, and independent verification of live receipt and SDK attribution reconciliation. G4 requires its separate approval. G5 remains locked.

## Read-only recovery follow-up

December 3, 2026 WAT. Recorded-transaction recovery now checks the receipt's block number and hash against the canonical block returned at that height. A missing block or a different hash leaves recovery unresolved. An observed result does not certify finality or settlement and does not unlock or replay any stage. The orphaned-block test failed before the change and the affected G1 suite passed 38/38 after it. [JSON-RPC receipt and block methods](https://eips.ethereum.org/EIPS/eip-1474)

## Organizer attribution confirmation

The owner verified on the Loops Review page that SewRelay is assigned celo_a320d50f98ec, the wallet on file matches, the tagged registration transaction was detected, and Celo ERC-8004 identity 10209 is confirmed. This resolves the attribution assignment blocker. Keep the exact existing suffix. The repository-derived code is retained only as historical discrepancy evidence. This is owner-provided organizer evidence, not a new on-chain action or a claim of Textile execution or traction.

G1 remains open. Independent closure, live firm-rate orientation and rounding, proof-clock binding, conservative reservation handling, an enforceable pre-prompt all-in fee bound, and live settlement reconciliation remain required. Live financial execution and later approval gates remain locked. [Loops event](https://www.loops.house/agents-open-for-business)

## December 3 G1 blocker-only review

- **Firm rate and rounding remain unresolved.** The published chain-56 RFQ example uses buyAmount/takerPays at RAY scale (612000000/1000000000 gives 0.612). The recorded Celo USDT/cNGN indicative sample instead fits the inverse orientation within the existing tolerance. Textile documents exact debit, received amount and fee inclusion, and lists a 2 bps Celo protocol fee. Those facts do not specify the Celo firm rate orientation, decimal normalization, integer rounding direction or tolerance for bundled fills. The separate limit-order documentation illustrates different conventions and does not define this RFQ field. Live firm parsing remains fail-closed. [RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html) · [Fees](https://fx-docs.textilecredit.com/fees) · [Limit orders](https://fx-docs.textilecredit.com/api/v1/limit-orders.html)
- **Proof timestamp requirements are documented, but pre-prompt clock binding remains unresolved.** For the approved EIP-712 path, issuedAt is Unix milliseconds, the default acceptance window is within 60 seconds of the venue clock in either direction, and the nonce is challenge- and caller-bound. The helper separately requires a maximum 5,000 ms spread. HTTP Date is advisory and the documentation does not bind it to the proof verifier's clock. No hardware-wallet or custody extension was selected. [Authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html)
- **Cancellation semantics are documented, but verification of reservation clearance remains unresolved.** Cancellation in quoted state returns released and frees the maker's inventory claim. It does not invalidate the signed orders or immediately free the taker's slot. For bundles, the last signed-order deadline governs the remaining horizon. A 409 or passing latestOrderDeadline is not an observed clearance. Preview retry hints can indicate contention and cannot attest clearance of a specific RFQ. Keep reservationExpiry.clearanceVerified=false without verified evidence. [RFQ release and expiry](https://fx-docs.textilecredit.com/api/v2/rfq.html)
- **The all-in pre-prompt fee ceiling remains unresolved.** For native type-2 transactions, EIP-1559 signs the gas limit and max fee per gas, bounding execution gas only if the signer preserves those parameters. Celo distinguishes native type 2 from CIP-64 fee-currency transactions. Verify applicable L2 data and operator components rather than inferring a maximum from one receipt, and require a signer path that cannot increase the approved bound. The read-only adapter still reports executionEstimateWei and allInVerified=false. [Celo transaction types](https://docs.celo.org/operate/specification/transaction-types) · [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559) · [Jovian execution rules](https://github.com/ethereum-optimism/specs/blob/main/specs/protocol/jovian/exec-engine.md)

The available owner-provided Loops Review evidence confirms the attribution assignment and identity only. No additional organizer or Textile response answering these four technical points was available in the reviewed evidence. The tag and identity are unchanged. All existing G1-G5 gates remain in force. No implementation changes, completed test reruns, quote requests, signing prompts or transactions were made in this review.

## Integrated backend checkpoint — Celo fee evidence

At Celo mainnet block 84402250 (0xe99165f26bb8026e85659a0c94442bc4932d1e3933da032b68005ceed3470a77), read-only calls encoded with installed viem 2.48.11 returned zero for L1Block baseFeeScalar, blobBaseFeeScalar, operatorFeeScalar, and operatorFeeConstant. GasPriceOracle returned zero for getL1Fee on sample bytes and getOperatorFee on a sample gas amount. The block hash was rechecked. This independently corroborates the documented Celo configuration at that block. For native type 2 with these zero parameters verified, signed gasLimit times maxFeePerGas bounds the network charge. This is separate from Textile's sell-token fee. [Celo transaction fees](https://docs.celo.org/operate/specification/transaction-fees) · [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559)

The main remaining fee blocker is binding the complete unsigned envelope and fee ceiling to an owner-controlled signing path before a prompt, preserving those fields through signing, and retaining a fail-closed response if chain fees or fee currency differ. The R0 wallet adjustment is evidence against treating a UI proposal as an enforced cap. The existing helper still leaves allInVerified false. No quote, signing prompt, or transaction was requested.

## Task D — approved single-order G1 flow (2026-12-03)

This section supersedes the earlier two-quote, immutable-fee, firm-rate formula,
and 5-second clock gates. Historical entries above remain evidence of the earlier
design. G1 stays open and all live endpoints remain locked pending review.

1. Verify Celo 42220 and the official address-book bindings. Prepare exactly
   1.000000 USD₮ (1000000 atomic units) to reactor
   0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3 on USD₮
   0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e. The receive token is cNGN
   0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f. The documented fee controller is
   0x356f4FBe18893997D2F893AE8860eD6060b4521d (2 bps). Operator Vault and
   alternate-spender routes are unsupported. Confirm the approval and exact
   allowance before requesting a quote.
2. Generate the EIP-712 challenge and issuedAt immediately at signing. Compare
   local time with both the latest Celo block and Textile response Date within
   20 seconds. Date is an advisory safety observation. Send immediately.
   Regenerate if the proof is over 30 seconds old. Only one fresh proof is
   allowed after a documented 401 proof_of_control_stale.
3. Issue one owner-authorized firm request after approval. Accept one reactor
   order only. Keep rateRay as opaque evidence. Check buyAmount against the
   latest preview within 2% and the existing sanity band. Require takerPays
   within the 1000000 approved allowance, exact calldata and the existing
   protocol fee guard. On a spender mismatch, stop. Prepare approve(reactor,0)
   only against the original allowance, then seek separate cleanup approval.
4. If expired, wait until latestOrderDeadline plus two minutes. If the next
   request encounters a known committed-funds or outstanding-slot block, wait
   an additional five minutes. Only use a verified relevant deadline. Generic
   429s, ambiguous responses and unknown deadlines stop the run. The classifier
   uses a local category for the documented outstanding-cap 429, not an assumed
   API error code. No polling firm requests. At most three requests per run,
   including a stale-proof retry. Do not use clearanceVerified to gate retries.
5. Keep the single assigned suffix celo_a320d50f98ec, verify the calldata hash,
   simulate the final tagged swap after the approval receipt, and check nonces.
   At each final Rabby prompt the owner must review the complete transaction and
   the displayed maximum fee in native CELO. Decline any prompt that lacks a
   verifiable maximum, changes the approved transaction, or exceeds 0.05 for
   approval, 0.25 for swap, 0.05 for payment, 0.05 for cleanup, or 0.40 in total.
   Keep the 0.50 CELO reserve. Capture a redacted screenshot before approving,
   retain its SHA-256 in private evidence, and repeat review if the prompt
   changes. These are manual owner controls, not technical fee guarantees.
6. Require exact USD₮ debit, cNGN credit, canonical receipt, Textile filled
   status and one tag. Keep claim tokens in the owner-private vault and omit
   secrets, calldata, proofs and signatures from published evidence.

Official references reviewed 2026-12-03:
[Authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html),
[RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html),
[Errors and limits](https://fx-docs.textilecredit.com/api/v2/errors.html),
[Celo address book](https://fx-docs.textilecredit.com/protocol/address-book#celo-chain-42220),
[Celo fees](https://docs.celo.org/operate/specification/transaction-fees).

The simplified state transitions are fixture-only. The helper still has no
live proof, firm-request, or wallet mutation route. Independently review the
fixture and address-book evidence before G1 closure. Real prompt evidence and
live receipt/status reconciliation require their own execution approvals.

## D3 protocol-independent handoff review (2026-12-03 UTC)

Run node scripts/textile-g1/helper.mjs --handoff-review to create a local review
journal. Supply its printed state directory as the second argument to inspect
the same run after restart. The default /handoff route returns 423. The review
path requires the startup flag, loopback Host, exact Origin, the session token,
the current revision, and REVIEW followed by gate ID and run ID in the page.
This is explicit local input, not independent proof of human presence.
No activation dispatches an RFQ or opens a wallet signing or broadcast prompt.
The browser can call only the same-origin helper.

| Gate | Required review evidence |
|---|---|
| G2 | New run. Exact pinned-reactor approval remains subject to its tagged transaction and manual prompt checks. |
| G3 | Verified G2 receipt and full allowance. Retry requires a fresh owner-approved proof. |
| G4 | Bound quote, matching simulation hash, confirmed allowance, and at least 20 seconds on the conservative observed clock. Actual prompt creation remains locked. |
| G5 | Optional. Verified G4 settlement and independent payment authorization. Synthetic evidence does not authorize live payment. |
| G6 | Known positive remaining allowance after optional payment, abandonment, or reconciled failure. Unknown outcomes remain held. |

The journal writes an exclusive, flushed intent before any handoff. It stores
only structural state, bounded amounts, timestamps and hashes. Restart with
an intent but no hash holds the outcome. A recorded hash permits reconciliation
only. The offline fixture harness supplies verified receipt or quote observations;
the review page accepts no browser-supplied receipt, deadline, proof or caller
identity. Only G2 can be reviewed from a newly started page without those
server-side observations.

Verified quote evidence binds the RFQ identity and validated deadlines to the
calldata hash. The recovery path waits 120 seconds after the bound deadline or
prior request time, whichever is later, then 300 seconds for the second wait.
An unknown deadline denies the retry. Three G3 request intents is the maximum.
A documented proof-related 401 permits one fresh-proof recovery if the count
allows. No trusted venue caller observation exists for this keyless wiring,
so unsigned retries remain disabled. Local identifiers cannot satisfy the
11-hour continuity requirement. Expiry uses the observed chain offset and
requires fresh observations. The actual wallet prompt and final manual Rabby
fee review remain a future gated handoff. No stage has immutable fee enforcement.

D3 keeps the keyless attribution blocker open. The official Celo Address Book
lists LimitOrderReactor 0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3 on chain 42220,
matching the helper and preflight adapter. The RFQ docs identify quote.reactor
as the allowance target and transactions.swap as the transaction. Responses
must still match the pinned route; Operator Vault routes remain unsupported.
The docs do not establish local suffix insertion for keyless direct EOA swaps.
No partner-key mode was added.

The owner confirmed the revoked Textile key in the dashboard. Independent
HTTP 401 verification remains pending. The offline incident sweep had
66 unreadable artifacts. Credential material was not accessed during D3.

References previously fetched 2026-12-03 UTC:
https://fx-docs.textilecredit.com/protocol/address-book#celo-chain-42220
https://fx-docs.textilecredit.com/api/v2/authentication.html
https://fx-docs.textilecredit.com/api/v2/rfq.html
https://fx-docs.textilecredit.com/api/v2/errors.html
https://docs.celo.org/operate/specification/transaction-fees
