# M1 provisioning chain scope

Verified December 2, 2026 WAT, before the 12:00 WAT checkpoint. **Options B and A do not qualify. Retain Option C as the conditional R0 fallback. Provisioning remains blocked.**

## Actual unsigned authorizations

The existing tooling under `C:/dev/sewrelay-altana-m1` pins Altana SDK **1.2.0**, clean build `dd711278a72bc233ae3590c215224c769d960349`, Porto **0.2.37**, and viem **2.48.11**. The installed preflight self-test passed. The SDK tarball SHA-256 was `0cc8ee7fda6f85e080994842b1511b4869877808a94abfbf1e835d35de3d003d`.

I called Porto's unsigned `prepareUpgradeAccount` once per chain against `https://relay.altana.network`, using the already-public authority `0xfb156464412d4FB0b87802c9cfDb5833dd7C648d`. The admin key was represented solely by that address via `Key.fromSecp256k1({ address, role: "admin" })`. Porto serializes the same padded address and empty admin permission list as the existing secp256k1 provisioning path. The transport allowed only capabilities, unsigned preparation, and public block, chain, nonce and code reads. [Altana wallet API](https://docs.altana.network/sdk/create-wallet) · [Pinned SDK provisioning implementation](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts#L169) · [Porto 0.2.37 package](https://registry.npmjs.org/porto/-/porto-0.2.37.tgz)

Both relay capability entries advertised account proxy `0xc0f16888f4198f53892c53af859f673e23f26fa3`. Porto selected that address as the request delegation target. The relay returned the following explicit fields in `context.authorization`:

| Preparation leg | Request, response and context chain | Raw authorization `chainId` | Delegation address | Raw authorization nonce | Public account nonce |
| --- | ---: | --- | --- | --- | ---: |
| Celo | 42220 | `0x0` | `0xc0f16888f4198f53892c53af859f673e23f26fa3` | `0x2` | 2 |
| Ethereum | 1 | `0x0` | `0xc0f16888f4198f53892c53af859f673e23f26fa3` | `0x0` | 0 |

Public Celo RPC `https://celo-rpc.publicnode.com` returned chain `42220` at block `0x505d431`, hash `0x83a79c31e0356e696a4d8e27330edde37a3280cdb8aa6c55d2d1a27169039303`. Ethereum public RPC `https://ethereum-rpc.publicnode.com` returned chain `1` at block `0x194f293`, hash `0x1dbb64b976a23fbacb283eadd944881242c8e13a4c4dbf8976345eae7ccab6e5`. At those blocks, the authority had empty code on both chains. The target had 496 bytes of runtime on each chain, with identical Keccak-256 `0x2f17b34a1c33b5fb9bd06422cec6782b367aa0e0bb09ee3c5263b14f4112a00f`. This identifies the observed proxy runtime and does not establish equivalent configuration, storage or permissions downstream. [Altana network endpoints](https://docs.altana.network/concepts/networks)

Viem recomputed both relay `digests.auth` values from the decoded tuples. Both matched. The chain IDs were read from the request and response fields, with no inference from a digest. The response also included a separate execution digest and unsigned pre-call context. Both returned typed-data domains were empty, so these observations did not independently establish an execution-digest chain binding. The confirmed EIP-7702 chain ID `0` allows the tuple to validate on any supported chain where the authority and nonce checks pass. A matching nonce on the intended chain and a different nonce elsewhere at the sampled block do not make a wildcard signature chain-specific. [EIP-7702 transaction and authorization rules](https://eips.ethereum.org/EIPS/eip-7702)

### Exact source trail

| Finding | Pinned source location |
| --- | --- |
| Celo uses a standalone KeyStore but names Ethereum for provisioning | Altana 1.2.0 `dist/config.js:167–177`, including `provisionAlso: [ETHEREUM]` at line 176. [Pinned SDK configuration](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/config.ts) |
| The default wallet path expands the network list and provisions each leg | Altana `dist/internal/cachedRegistry.js:60–80` and `dist/createWallet.js:33–50`. [Pinned network expansion](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/cachedRegistry.ts) · [Pinned wallet implementation](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/createWallet.ts) |
| The SDK signs relay-returned digests and then submits the context in its real provisioning path | Altana `dist/internal/relay.js:122–140`. This investigation stopped at unsigned preparation. [Pinned SDK relay](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts) |
| Porto selects the capability proxy and encodes a request chain separately from the returned tuple | Porto **0.2.37** `src/viem/RelayActions.ts:367–411`, `src/viem/internal/relayActions.ts:527–561`, and `src/core/internal/relay/schema/rpc.ts:15–25,674–740`. `src/viem/Key.ts:623–652` provides the public-address admin representation. These files were inspected in the installed package. [Versioned package](https://registry.npmjs.org/porto/-/porto-0.2.37.tgz) |
| EIP-7702 digest reconstruction | viem **2.48.11** `_esm/utils/authorization/hashAuthorization.js:9–22`. [Versioned package](https://registry.npmjs.org/viem/-/viem-2.48.11.tgz) |

## Option B. Celo-only provisioning

**Fails the chain-scope requirement.** The documented `createClient({ chains: [CELO] })` route expands to `[42220, 1]` under the pinned package. An offline check using a Celo config copy with an empty `provisionAlso` list produced `[42220]`. This only narrows the legs being prepared. The isolated Celo prepare request itself returned a wildcard authorization, and the pinned public provisioning API offers no authorization-chain selector. The single-chain `registerAccount` helper is internal, also uses the same prepare and signature path, and does not solve the wildcard. A supported Option B would need an Altana-documented single-chain path whose actual unsigned result has `context.authorization.chainId = 42220`, the approved proxy and current Celo nonce. No mutation of an unsigned relay context is proposed. [Altana chain setup](https://docs.altana.network/sdk/setup)

## Option A. Conditional Ethereum authorization

**Fails the restricted authorization requirement.** The separate Ethereum leg exists, targets the capability proxy on chain `1`, and uses nonce `0`, but its authorization chain is `0`. This is not a separately bounded Ethereum authorization. The Celo leg independently has the same wildcard problem. No amount of Ethereum funding or sponsorship can change either tuple's chain scope. Do not advance on the basis of request chain IDs, fee conditions, or proxy equality. Any later review needs an explicit Ethereum-only authorization on `1`, a Celo-only authorization on `42220`, reviewed targets and execution context, the existing enforceable quote requirements, and individual owner approval.

## Option C. Conditional R0 fallback

Keep R0 as the path to present to Claude at the **December 2, 12:00 WAT** checkpoint if M1 remains blocked. The existing actual-address direct Celo simulation already recorded **0.050611853058 CELO** untagged and **0.050747053734 CELO** tagged as illustrative costs. This investigation did not reprice them. The **0.1 CELO** cap and separate ruling still apply. Before any later execution, require the approved registry caller, immutable metadata URI, exact attribution once, current all-in cost within the applicable caps, and individual owner approval. A simulation does not issue an ERC-8004 identity or establish organizer credit. [Existing funded-wallet simulation](step-0/funded-wallet.md) · [R0 evidence](step-0/r0-preparation.md)

Keep the **20 CELO**, **1 USDT**, and **US$5 total** ceilings, official faucets first, **10 CELO per registration**, **0.05 USDT payment relay fee**, **0.10 USDT owner-local provisioning fee**, and **0.25 USDT revocation fee** caps. Protect at least **0.50 CELO** after any grant and **0.30 USDT** until revocation. The registered-session cap remains **0.20 USDT** with expiry at most **24 hours**. No wallet credentials were accessed and no signing, `createWallet`, provisioning, or financial transactions occurred. T00, T01 and M2 remain locked. [Existing decision record](../../DECISIONS.md#december-1-execution-ruling)
