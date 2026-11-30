# M1 final read-only pre-grant

Baseline `48bdb6e5df7ea185a5ca77a4f6557d3ab856768e`. November 30, 2026. This plan authorizes no execution.

| Gate | Result |
| --- | --- |
| Grant shape and atomic units | **PASS** against pinned source and offline encoding. |
| Public repository and card URI | **PASS** at verification time. Preserve slug and public access through December 11, 2026. |
| Intended wallet, available balances and existing registrations | **BLOCKED** pending the owner-confirmed public `wallet.address` and read-only verification. |
| Registration comparison using actual sender | **BLOCKED** pending the same public address. Both unsigned variants are prepared. |
| Complete funding and protected revocation reserve | **BLOCKED** pending wallet state and current quotes. |
| Attribution verification procedure | **PASS** for procedure and offline calldata only. **BLOCKED** for mined verification and Loops credit. |
| R0 fallback | **BLOCKED** on the historical estimate and missing actual-sender result. |
| Grant or other financial execution | **BLOCKED** pending the above gates and individual approval. |

## Exact proposed grant inputs

Use Altana **1.2.0** at `dd711278a72bc233ae3590c215224c769d960349`. Choose **0.15 USD₮**, the low end of the approved range. The example is a parameter record for review, with no SDK invocation and no key material.

```ts
const usdt = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e";
const grantParameters = {
  wallet,                       // existing confirmed wallet, wallet.address on Celo
  signer: adminSigner,           // available only in the owner-controlled executor
  sessionSigner,                 // distinct restricted signer, supplied locally
  chainId: 42220,
  expiry: approvedGrantEpochSeconds + 86_400,
  register: true,
  agentIdentity: false,
  feeToken: usdt,
  permissions: {
    calls: [{ to: usdt, signature: "transfer(address,uint256)" }],
    spend: [{ token: usdt, limit: 150_000n, period: "day" }],
  },
};
```

Use the default registered-session path for costing. Any change to `register: false` needs separate authorization and an eligibility ruling. The named fee token also applies to the proposed grant quote. Because USD₮ already has an explicit cap, the SDK preserves that cap instead of adding a default. Omit x402 options. Keep the client’s automatic agent identity option disabled as well, so the grant cannot trigger a registration. Do not grant `approve`, `transferFrom`, a wildcard target, native sends or access to the registry. [Pinned client options](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/client.ts#L159) · [Types and expiry](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/sessions.ts#L279) · [Fee-cap handling](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/grantSession.ts#L591)

The token has six decimals. The payment is **10,000 atomic units** using selector `0xa9059cbb`, and the maximum accepted payment relay fee is **50,000 atomic units**. Together they use at most **60,000 atomic units**, leaving **90,000** in an unused daily cap if the deployed account accounts for both. The SDK day is aligned to UTC, so a roughly 24-hour session can cross a reset. Enforce one approved payment and a cumulative lifetime ceiling independently in the executor. Target and selector restrictions do not constrain the recipient argument. Bind the exact recipient and amount in the separate approval. [Cap periods and call permissions](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/sessions.ts#L17)

## Funding requirements

Price the plan per asset and payer. Normal first-use grant can need a root and session KeyStore entry. A root already registered leaves at most the new session entry in the normal workflow. A confirmed identity registration may alter the root timing if it is the first admin intent. Count each KeyStore entry once irrespective of ordering.

| Component | Requirement |
| --- | --- |
| KeyStore, native CELO | At the last checked rate of **8.595253632182279887 CELO** per entry, one entry needs **9.454778995400507875 CELO** with SDK 10% funding headroom. Two entries have a conservative combined funding requirement of **18.909557990801015750 CELO**, leaving **1.090442009198984250 CELO** under the 20 CELO ceiling before other costs. Unused headroom may be refunded. Recheck at the intended block and stop above **10 CELO per entry**. |
| Grant relay | Require all-in leg quotes for the selected wallet and grants. The proposed fee asset is USD₮. Confirm the actual chain, asset, required amounts and any already-included controller value. |
| ERC-8004 identity | Reserve the actual admin-intent registry call cost and relay fee in the quoted assets. The synthetic direct R0 estimate is an illustration. A direct estimate cannot price the Altana admin intent. |
| Payment | **0.01 USD₮** principal plus the actual USD₮ relay fee. Stop above **0.05 USD₮**. Reserve up to **0.06 USD₮** here. |
| Protected revocation | Ring-fence the full admin revocation quote, covering account and applicable KeyStore legs, with approved headroom for changes. Never allocate this reserve to other steps. If an exact pre-grant quote is unavailable for an uncreated session, the reserve remains unverified. |
| Acquisition and other costs | Include spread, acquisition, withdrawal and any separately approved operation charges under **$5 total**, without counting acquired tokens again when spent. Apply **20 CELO** and **1 USD₮** ceilings independently. |

For each asset, fund KeyStore value/headroom where applicable, plus grant relay, identity execution, payment principal and relay, protected revocation, and other in-asset fees. When the quote already includes a component, count it once. Under the conservative two-entry case at the observed fee, all remaining CELO-denominated requirements must fit within **1.090442009198984250 CELO**. After reserving **0.06 USD₮** for the payment and its relay fee, all remaining USD₮-denominated requirements must fit within **0.94 USD₮**. At the per-registration threshold itself, two entries with 10% headroom would require **22 CELO** under that model, so passing the individual fee threshold is insufficient. Abort on missing fees, an insufficient reserve or a requirement for another chain’s funds. [Pinned grant/revoke quote implementation](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/quoteSession.ts#L1) · [Historical fee and gas observations](r0-preparation.md)

## Intended card and registration simulation

Use this immutable [public GitHub agent card URI](https://raw.githubusercontent.com/ScapeXYZ/sewrelay/48bdb6e5df7ea185a5ca77a4f6557d3ab856768e/docs/evidence/m1/step-0/agent-card.draft.json). The filename and pre-registration fields retain draft status. The public GitHub repo API and unauthenticated raw card both returned HTTP **200** at **2026-11-30 13:20:15 UTC**. GitHub reported the exact slug and `private: false`. Raw GitHub served `text/plain; charset=utf-8`, with valid JSON bytes matching SHA-256 `3a88ccc609e3b7dcb6acf109ce5953351a753b76bf003e870f764099250031f3`. Verify consumer handling of the content type if required. Preserve the slug and public accessibility through **December 11, 2026**.

The separately approved future registration must call `register(string)` from `wallet.address` through admin authorization on Celo. The session key must not perform it. Use the pinned GitHub URI in the call and confirm the successful registry event owner matches the wallet entered in Loops. The SDK convenience identity method encodes its own metadata URI, so do not assume it uses the pinned GitHub URI. [Pinned SDK identity method](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/agentIdentity.ts#L185) · [ERC-8004](https://ercs.ethereum.org/ERCS/erc-8004)

[Prepared call variants](registration-variants.json) use the same URI, selector `0xf2c298be` and calldata arguments. Offline viem **2.48.11** decoded the same args from the **228-byte** untagged and **270-byte** tagged inputs. The tagged variant contains the SDK’s Altana platform code plus the single supplied app code. The plain variant has no suffix. Once the owner supplies the public sender, verify chain ID, one pinned block and registry runtime code. Set both `from` fields to that address, perform `eth_call` and `eth_estimateGas` with zero value at the same block, and retain original results and timestamps. These direct unsigned reads test registry behavior, sender and calldata acceptance. They cannot prove the actual relay intent, an assigned identity, or the final fee.

The prior synthetic R0 simulation priced **0.166206133793425 CELO** at its sampled gas price, exceeding the previous **0.1 CELO** R0 limit by about **0.066206 CELO**. The earlier simulation used a different URI and sender. A new direct estimate and the actual applicable execution quote are required before any decision. Claude must rule on any excess. This plan does not raise the limit.

## Attribution acceptance

For a future approved mined Altana operation, require both `verifyIntents({ client, hash })` and `verifyTx({ client, hash })` against Celo. Require both to identify the expected successful intent and `wallet.address`, with a successful receipt and matching `IntentExecuted` event on the known Orchestrator. The verifier source reviewed in Phase 7B is pinned at `90f7028e6030e5cbbc3a9c6ecb5d764044247542`. Confirm deployment support before relying on it. [Pinned `verifyTx`](https://github.com/celo-org/attribution-tags/blob/90f7028e6030e5cbbc3a9c6ecb5d764044247542/sdk/src/index.ts#L254) · [Pinned `verifyIntents`](https://github.com/celo-org/attribution-tags/blob/90f7028e6030e5cbbc3a9c6ecb5d764044247542/sdk/src/index.ts#L789) · [Celo builder guide](https://github.com/celo-org/attribution-tags/blob/main/BUILDERS.md)

Decode the outer calldata and inspect each nested call independently. Require exactly one occurrence of **`celo_a320d50f98ec`** as the only app code, on the intended successful call, with no second suffix or app code anywhere in the transaction. Altana’s own platform code is expected in the same suffix. Do not manually append to already SDK-tagged calldata. A null, mismatch, unexpected sender, duplicate, unknown Orchestrator or untagged retry blocks technical acceptance. Offline fixtures cannot run mined-receipt verifiers.

The documented SHA-256 repository derivation yields `celo_a9d770956611` for `ScapeXYZ/sewrelay`. It differs from the supplied Loops code. Preserve the issued code and do not substitute the derived one. Ask the organizer to confirm the assignment and repository association before any counted claim. **Loops credit is unconfirmed.**

No signing, provisioning, grant, registration, transfer or other financial execution occurred. T00, T01 and M2 remain locked.
