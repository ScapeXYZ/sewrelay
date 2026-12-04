# Textile direct G1 source review

**Release status (December 4, 2026).** Direct execution is closed for this release. The procedures below are retained as implementation and review history. See the [release outcome](../textile-release-outcome.md) for the failed pre-execution RPC checks.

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

## D6 offline keyless G2/G3 wiring

The offline factory in scripts/textile-g1/helper.mjs calls keyless-g3.mjs only with explicitly supplied test adapters. It is absent from the browser and CLI routes. The separate keyless-offline journal cannot advance a live handoff. G2 compares the successful canonical approval transaction with the exact tagged approval and checks a fresh, chain-bound allowance. G3 binds ProofOfFunds v2 to the run and revision, locally recovers the signer, consumes the challenge once, and persists the request intent before calling its stub. Validation uses the pinned reactor, decoded order deadlines and reviewed preview bounds. A claim goes to the private storage adapter only. Rejections with unknown outcomes, unverifiable deadlines, or storage errors never replay automatically. One documented stale-proof recovery is available within the three-intent maximum.

The swap plan and read-only simulation use 0x-prefixed Keccak-256 over the tagged calldata bytes. The simulation adapter requires the expected digest and uses the same bytes for eth_call and eth_estimateGas. This change does not wire the G4 prompt.

G1 still requires independent source acceptance and evidence that the pinned deployed route accepts local suffix insertion on keyless calldata. The offline adapters provide no live dispatch, signature prompt, approval or reconciliation route. G2–G6 remain separately locked.

## D7 keyless verification

The read-only snapshot independently queries PublicNode and Forno. It accepts at most one block of head skew and requires the same canonical hash and timestamp at the common height, consistent balances and reactor allowance, and matching confirmed and pending nonces. These observations confer no dispatch permission.

The local RFQ adapter emits only the pinned keyless request and documented proof fields. It has no default transport from the owner browser. The private vault retains unresolved claims and deletes failed or expired claims after a further 24 hours on a subsequent validated status read. No background network or deletion job is started. The separate G4 offline review records one intent only after simulation binding, a fresh post-simulation expiry and allowance check, and owner fee review. The 0.05/0.25/0.05/0.05 CELO stage limits and 0.40 CELO total still apply.

Two historical successful direct reactor calls establish on-chain suffix compatibility. The SDK decode does not establish organizer credit or the historical callers' Textile authentication mode. See docs/evidence/textile-d7-reactor-attribution.md.

G1 remains open. The current browser is review-only. It has no production typed-data signing or transaction prompt and no production dispatch route. Unsigned firm requests remain blocked: Textile documents IP/session-bound proof grants, but this path has no venue-verified observation that proves the same caller context. A local run ID does not satisfy that boundary. G2–G6 remain separately locked.

## D8 owner-interface dry run

The owner page is enabled only when start receives the explicit ownerDryRun flag and a fixture coordinator in synthetic-fixture mode. It uses a stub wallet and local RFQ transport. Unactivated owner actions return HTTP 423. The browser mode supports the same sitting sequence with separate REVIEW G3 and REVIEW G4 run confirmations. It does not connect Rabby or activate live production routes.

Review proof displays the exact serialized EIP-712 fields and issuedAt in UTC. Sign passes the displayed JSON directly to eth_signTypedData_v4 after verifying the active owner account and Celo chain. The server checks the same typed-data digest and locally recovers the signer. Start the proof review immediately before signing, aim to dispatch within 30 seconds, and stop after 40 seconds. The dispatch also rechecks clock drift. A prompt consumes a durable slot before typed data is delivered. There are three prompt slots and three firm requests per run. A documented stale or required proof 401 allows one fresh-proof recovery. An invalid or replayed proof holds the run. There is no unsigned-first path.

The quote claim and RFQ ID are DPAPI-encrypted by run and attempt before chain observations or quote validation. Status recovery uses the private association without returning the ID or token. Pending RFQs with no persisted response count toward the cap, record a minimum five-minute hold, and never auto-resend. A stored G4 hash supports status reads only. The quote calldata is not restored for a new swap prompt after restart.

G4 requires a fresh dual-RPC-capable snapshot through the fixture adapter, exact simulation and a post-simulation recheck before returning the stub wallet transaction. The fee review is a manual attestation subject to the approved stage and aggregate ceilings. A real Rabby prompt and finalized swap settlement still require separately approved live wiring and verification.

## D9 live-owner mode

Only the owner launches live-owner mode from their own terminal. Codex and ChatGPT never launch it. Use Node 24 and the existing pinned tooling. After independent acceptance, the owner may create a private state directory outside the checkout and start:

```powershell
Set-Location -LiteralPath 'C:\dev\sewrelay'
$state = Join-Path $env:LOCALAPPDATA 'SewRelay\textile-live-owner'
New-Item -ItemType Directory -Path $state -Force | Out-Null
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\textile-g1\invoke-alchemy-read-only.ps1 -LiveOwner -StateDirectory $state
```

Use the same state directory on restart. Open the printed loopback URL. Read status to obtain the current run ID, then type REVIEW G2, G3 or G4 followed by that run ID in the page. Review the exact transaction or typed proof. Type its displayed AUTHORIZE command in the terminal, then type the fresh CONFIRM challenge. Authorization expires after 120 seconds and is consumed once. For G3, aim to dispatch within 30 seconds of the displayed issuedAt and stop after 40 seconds. Approve only the actual Rabby prompt, for the expected account on Celo mainnet. Compare its final fee with the applicable ceiling and reject any discrepancy before signing.

Threat model: The terminal interlock protects against accidental automation. It does not prove human presence against malicious same-user processes. The actual Rabby approval remains the owner confirmation control. The HTTP endpoints cannot create an authorization. Only argv enables the live owner server. Outbound HTTPS is limited to the fixed Textile API and the two pinned Celo RPC origins, with redirects refused. This does not confer permission to operate the wallet.

Verify G2 with Read status before G3. After G4, Read status verifies canonical receipt, exact calldata, the single assigned suffix, exact USDt and cNGN Transfer amounts, and Textile filled status. If Textile status is unavailable, the receipt remains separately verified and Textile status requires a later manual check. Never resend a recorded hash or a transaction whose outcome is unknown. The journal records gas limit, maxFeePerGas and stage ceiling, and reports a deviation without advancing. The fee ceiling is an owner review control, and the post-broadcast check may detect a wallet change only after the fact.

The stub suite uses the actual --live-owner startup path with test adapters. It does not prove live Rabby behavior or enable the later payment and cleanup gates. Press Ctrl+C or enter EXIT to stop this helper.

### D9 durable G4 completion

The journal writes G4 intent before wallet handoff and the transaction hash immediately after the wallet reports it. Only after canonical success, exact Transfers and assigned attribution have been verified does the helper publish a terminal G4 completion. The record includes the run, hash, block, amounts, actual gas fields, attribution code, Textile status and UTC verification time. If the Textile status is unavailable the record says not read. Review Textile settlement separately in that case. A mismatching filled status remains held.

The completion is staged and fsynced, then published without replacing any existing journal revision. Use a local NTFS state directory. A crash before publication leaves the hash available for reconciliation and any staged record is ignored. After publication, status reads the completion from the journal without relying on new RPC or Textile observations. G3 and G4 cannot execute again for that run.

For the separate owner-only observe check, start the helper with `node .\scripts\textile-g1\helper.mjs --read-only`. Open its printed loopback URL and click **Check chain and preview**. Expect live-read-only mode, a confirmed nonce, clock spread, indicative preview amount, and live locked. A stale clock, divergent RPC state, or unavailable preview must fail closed. This path only reads the paired RPC observations and public indicative preview. It never opens a wallet prompt or sends a firm RFQ or transaction.

### D10 read-only wallet discovery before G2

Start with `node .\scripts\textile-g1\helper.mjs --read-only` and open the printed loopback page. Select a wallet explicitly even if only one is listed. Rabby documents rdns io.rabby. Announced name, rdns and per-session UUID are self-reported. Confirm the intended extension yourself. If there are no EIP-6963 announcements, select window.ethereum only if you recognize it as your intended wallet. The page labels this legacy discovery, less certain.

Verify the displayed account is 0xfb156464412d4FB0b87802c9cfDb5833dd7C648d on Celo mainnet 42220. If the address is not shared, Connect requests permission for this helper to see your address. It never switches or adds a chain. If Connect changes the exposed accounts, or the provider changes accounts, chain, or disconnects, select the wallet again. Reloading clears the selection. Live mode uses the same explicit selection and rechecks the selected account and chain immediately before each authorized wallet prompt.

### Owner-local Alchemy RPC diagnostic

Separate read-only diagnostic branch, December 4, 2026. Alchemy documents a free-account Celo mainnet endpoint and bearer-header authentication. Use a dedicated Free app for Celo Mainnet from the Alchemy dashboard. The helper uses exactly https://celo-mainnet.g.alchemy.com/v2 with the credential in the Authorization header. The other destinations are PublicNode and Textile's existing public indicative preview. The key stays in this process and is never placed in the URL, environment, browser or evidence. [Alchemy Celo](https://www.alchemy.com/rpc/celo) · [Header-based authentication](https://www.alchemy.com/docs/how-to-use-api-keys-in-http-headers)

Run from an interactive owner terminal after checking out the approved diagnostic branch:

```powershell
Set-Location -LiteralPath 'C:\dev\sewrelay'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\textile-g1\invoke-alchemy-read-only.ps1
```

Paste only the API key into the native PowerShell hidden prompt and press Enter. The launcher sends the exact key to Node over its private stdin pipe. Three paired snapshots start approximately ten seconds apart. Each uses the existing one-block, common-height, chain, state and clock guards. Any failure stops the run with a fixed error category and exit 1. Only three clean samples permit a fresh snapshot and one public indicative Textile preview. Save only the emitted JSON outside Git. This command does not launch the owner wallet flow or unlock execution.

### Step 3B owner-local RPC transport

[The accepted read-only observations](../textile-alchemy-rpc-acceptance.md) compared PublicNode with Alchemy. The same pair now serves the owner-local live coordinator. The Alchemy key stays in the exact RPC bearer header. Textile preview, firm RFQ and status use the separate Textile transport. Existing one-block, canonical block, nonce, fee, simulation, receipt and attribution checks still apply.

Use the secure Windows launcher from a physical or attached interactive PowerShell console. For live-owner mode, leave stdin and stdout attached to that console. The launcher pipes the key privately into Node and the helper reopens the Windows console input for existing TTY authorizations. Do not pipe or redirect live-owner output. Opening the helper does not authorize a gate. Stop if console binding, RPC checks, wallet selection, the expected nonce or allowance, or a displayed wallet request cannot be verified. No execution is authorized by Step 3B implementation or the read-only acceptance.

### G2 preliminary fee screening and Rabby confirmation

Select the expected owner account on Celo and use **Review approval**. The helper displays the exact tagged approval and the higher execution-fee estimate from the two configured RPCs. The estimate excludes any additional network fee components, and it does not represent Rabby's final fee. An unavailable estimate or an estimate above 0.05 CELO blocks G2. The helper repeats the chain checks and fee screening before it records the approval intent.

After separate G2 authorization, acknowledge the G2 fee instruction and open the approval. In Rabby, verify the exact 1.000000 USDt approval, reactor, Celo account and network, and maximum total fee. Reject an unclear maximum, a maximum above 0.05 CELO, or changed transaction details. This is a manual owner control. Capture a redacted screenshot while the actual Rabby prompt is open and before confirming, then keep it privately. The screenshot fields apply to the existing swap flow only. Never submit a second request after cancellation, a timeout or an uncertain wallet response. Read status and preserve the journal. A recorded hash is reconciled without replay. Missing all-in fee evidence or fee deviation holds G2 and blocks G3.

### G3 unsigned review and legacy recovery

Reviewing or refreshing the live proof displays a new challenge without spending a signature opportunity. The displayed digest binds the typed data, wallet, chain, random nonce and issuedAt. The terminal grant also binds the run and revision. The helper fsyncs a signature-attempt record before releasing the Rabby prompt, so a cancellation, crash or stale signature after permit still uses that opportunity. The 40-second window applies through dispatch. Review the fresh typed data, authorize its displayed digest and sign promptly. Do not reuse an old terminal grant or signature.

The one-time legacy recovery applies only when G2 is confirmed, exactly three historical proof-prompt records exist, no new signature attempt exists, and no firm request was sent. The existing records continue to count conservatively. Under separate owner approval, type REVIEW G3-RECOVERY followed by the current run ID. Click Review one-time G3 recovery, then enter the displayed AUTHORIZE G3-RECOVERY command and terminal CONFIRM challenge. Click Record authorized G3 recovery once. This records a durable exception allowing one additional signature opportunity and at most one firm RFQ. It does not offer a wallet prompt or send a request. A recovered attempt that is rejected, expires after permit, or returns a venue error cannot be repeated on that run.

Only with separate G3 execution approval, change the review phrase to REVIEW G3 and the same run ID, click Review proof, check the displayed proof, and authorize its fresh G3 digest in the terminal. Click Sign the displayed proof once. If Rabby rejects the request, the proof expires, a limit is reached, or the response is unknown, stop and preserve the journal. Reopening the helper restores durable counts and recovery authorization, but never a pending proof or an automatic resend.
### S1 owner mode

S1 requires the separate explicit `-LiveOwner -S1` launcher flags. Reuse the original state root. The helper imports the confirmed approval by reference into the separate keyless-s1 journal after verifying the canonical receipt, exact Approval event, tagged calldata and current allowance. The source journal stays read-only. G2 cannot execute in S1.

For G3, select the configured Rabby account on Celo 42220, read the new run ID, and enter REVIEW G3 followed by that ID. Review proof runs preliminary checks and displays CONFIRM followed by the short, one-use terminal code. Enter that exact line in the helper terminal. Then select Sign the displayed proof. The helper re-observes the chain and indicative preview, requires at most five seconds of clock spread, mints the fresh typed proof, records the signing opportunity and opens the wallet review. Verify the exact typed payload in Rabby. Each signature uses one of two durable opportunities even if rejected or interrupted. Dispatch checks signer, clocks and proof age. The limit is 50 seconds from issuance. No more than three firm dispatches are permitted. Existing waits still apply and restart never resends.

G4 requires separate approval, a fresh single-order quote, exact tagged simulation and at least 20 seconds remaining before opening Rabby. Review the prepared gas limit, max fee per gas and native CELO worst case (gas limit multiplied by max fee per gas under Celo's zero L1 and operator fees). The prepared ceiling is 0.25 CELO. Acknowledge the S1 fee instruction. Reject the actual Rabby prompt if its maximum is unclear or exceeds 0.20 CELO. Keep the redacted screenshot privately from the real prompt. S1 does not use the legacy screenshot fields to open the wallet. Reconcile the recorded hash only and stop on missing actual fee evidence, a parameter deviation, or a failed receipt or transfer check.

Relevant specifications are [Textile Proof of Funds](https://docs.textilecredit.com/api/v2/authentication.html), [Textile RFQ](https://docs.textilecredit.com/api/v2/rfq.html), and [Celo transaction fees](https://docs.celo.org/operate/specification/transaction-fees). S1 requires independent review and separate execution authorization.