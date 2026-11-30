# M1 Step 0 read-only verification

**STOP.** The live Celo KeyStore controller returned **8.622152447932545797 CELO** for one registration at block **84,141,763**. Claude’s per-registration stop threshold is **0.5 CELO**, and the total CELO ceiling is **2 CELO**. Even one registration exceeds both. No next step or funding action is authorized by this record.

Application baseline `cc0aa80494ce1a1b2089381abfaaa493964a732c`. Inspection on November 30, 2026. [Approved limits](../../../DECISIONS.md#m1-authorization-and-limits)

| Item | Result |
| --- | --- |
| A. Decision | PASS. The Step 0 authorization, budgets, thresholds and superseded plans are recorded. |
| B. SDK isolation and provenance | PASS. Published SDK version, artifact integrity, embedded clean-build commit and exact viem pin verified outside SewRelay. |
| C. Network verification | PASS for chain ID, documented registry addresses, token metadata, relay-advertised contracts and code presence. Deployed source equivalence and the owner’s actual delegation are unverified. |
| D. Wallet architecture | PASS for source analysis and the public-key-only derivation vector. BLOCKED for comparison of the owner’s three accounts and identification of the unused account. |
| E. Fees and balances | FAIL on the registration threshold. BLOCKED for owner balances, wallet-specific registration count, operation-level quotes and revocation reserve. |
| F. Attribution | PASS for exact app-code configuration and offline parsing. Mined nested-call placement, uniqueness and organizer credit are unverified. |
| G. Stop conditions | FAIL on the registration fee. M1 stopped at Step 0. |

## Package integrity

The isolated directory `C:\dev\sewrelay-altana-m1` has its own manifest and lockfile. Direct dependencies are exactly `@altananetwork/sdk@1.2.0` and `viem@2.48.11`. The latter matches the source revision’s `bun.lock` and satisfies the SDK’s published `^2.21.0` range. Installed transitive versions include Porto **0.2.37**, SDK-resolved ox **0.14.71**, viem-resolved ox **0.14.20** and Porto-resolved ox **0.9.17**. No wallet execution plugin or MCP server was installed.

The registry reports publication on **2026-11-23 16:30:07.192 UTC**. The separately downloaded tarball’s SHA-512 matched both the registry and npm lockfile: `sha512-0mtd0Wo+kb7SENaxEnnToCLVbacYJ2XJ/Tc0uKURhvX8sj0CqFiBF5UNM5hQaEcN3ZyzI+ZawJIiIxdvh1p58g==`. The installed `dist/buildStamp.js` records commit `dd711278a72bc233ae3590c215224c769d960349`, build time **2026-11-23 16:27:04.786 UTC** and `BUILD_DIRTY = false`. The pinned changelog lists the 1.2.0 attribution change but labels the section “Unreleased.” The npm publication and embedded stamp establish the published artifact and source revision independently of that label. [npm registry metadata](https://registry.npmjs.org/@altananetwork%2fsdk/1.2.0) · [Pinned changelog](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/CHANGELOG.md#L19) · [Setup](https://docs.altana.network/sdk/setup)

Commands that completed with exit 0 included `npm view @altananetwork/sdk … --json`, `npm install --ignore-scripts --registry=https://registry.npmjs.org --no-audit --no-fund`, `npm pack @altananetwork/sdk@1.2.0 --ignore-scripts --registry=https://registry.npmjs.org --json`, a local SHA-512 comparison, and `npm ls @altananetwork/sdk viem ox porto --all`.

## Network and contract evidence

The installed `CELO` configuration and the official Networks & Addresses page agree on chain ID **42220**, RPC `https://celo-rpc.publicnode.com`, relay `https://relay.altana.network` and a standalone Celo KeyStore. PublicNode returned `0xa4ec`. Reads were pinned to block `0x503e6c3` at **2026-11-30 12:42:01 UTC**, hash `0xe3d5bc3ff79080fef3ebe5c86149e9a94bd953d4252e4a714d895e10b199bcf0`. [Official networks](https://docs.altana.network/concepts/networks) · [Pinned configuration](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/config.ts#L285) · [RPC and relay evidence](chain-and-relay.json)

| Contract | Celo address | Runtime bytes |
| --- | --- | ---: |
| KeyStore | `0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c` | 8,756 |
| KeyStoreController | `0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6` | 3,609 |
| USD₮ | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | 2,227 |
| Relay Orchestrator 0.5.5 | `0xaf140d0416a994aebb3fa6212b16ce6700f09751` | 9,035 |
| Relay account implementation 0.5.10 | `0x4b5d20cd8a3927b500540d9bccddc27385c9fa79` | 23,384 |
| Relay account proxy | `0xc0f16888f4198f53892c53af859f673e23f26fa3` | 496 |

The evidence also records hashes and sizes for the relay simulator, funder and escrow. The contract versions are relay-advertised. The actual RPC runtime bytecode was read and hashed. Code presence does not establish a wallet’s delegation or equivalence to a specific Solidity source build. The official Altana USD₮ address matches the relay’s token metadata. A pinned `eth_call` to `decimals()` returned **6**.

For the Celo-only grant, payment and revoke path, the installed configuration puts registry writes and fees on Celo. The relay advertises CELO and Celo stablecoins. The separate `CELO.provisionAlso` setting also provisions Ethereum at the relay during `createWallet`. The inspected provisioning method signs and registers relay state on those networks without an onchain broadcast from that method. The reviewed Celo-only operations show no separate Ethereum funding requirement. No owner-specific quote verified that. [Pinned provisioning logic](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/createWallet.ts#L65)

## Wallet derivation and custody

For the SDK’s private-key signer mode, the wallet address is the signer’s existing secp256k1 EOA address. The passkey implementation instead uses a throwaway EOA for provisioning, so the public-key helper does not predict a passkey wallet address. `signerFromPrivateKey` derives account metadata and returns a signer with a signing callback and a non-enumerable private-key property. It is distinct from `createWallet`: the latter prepares the account upgrade, signs the returned digests and calls the relay’s upgrade method. Omitting a signer also generates a new key. None of these SDK signer or provisioning functions was called. [Wallet docs](https://docs.altana.network/sdk/create-wallet) · [Signer](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/signer.ts#L69) · [Relay provisioning](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts#L169)

The isolated `derive-public-address.mjs` accepts only a compressed or uncompressed SEC1 secp256k1 **public** point. It validates and expands the curve point through `ECDH.convertKey`, hashes the 64-byte coordinates with Keccak-256 and checksums the last 20 bytes. It contains no signing, secret input or networking path. The public generator-point vector derived the expected address. The owner-specific comparison and both CELO and USD₮ balance reads were not performed. No wallet addresses or claimed CELO amount were available for verification when the stop condition was observed.

## Fees and reserve

- At the pinned block, the controller’s `getRegistrationFeeInWei()` returned `8622152447932545797` wei, or **8.622152447932545797 CELO**. The fee is oracle-driven. A fresh wallet’s first normal Celo grant can require **two** registrations, one initial admin and one session key. At the observed rate this is **17.244304895865091594 CELO**, before any relay fee. The SDK’s 10% native-value headroom would require **18.968735385451600752 CELO** available if both charges use the observed rate. The headroom is distinct from the final fee. An existing registered admin normally leaves a new session registration only. The exact wallet count requires registry state and current key status. [Controller ABI and fee logic](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/keystore.ts#L143) · [Grant documentation](https://docs.altana.network/sdk/grant-session)
- The relay capability read advertised CELO and USD₮ as fee currencies and reported a 30-second quote TTL. It did not price an operation. The SDK documents `quoteGrantSession`, `quoteExecute` and `quoteRevokeSession`. They use prepare-only relay requests and direct estimation where applicable, without the execution-stage signing or sending calls. The pinned SDK quote preparation nevertheless expects supported local signer/session objects and uses signer data to construct Porto key/account descriptors. No wallet-specific quote was attempted. If any later quote path requires signing or submitting an intent, treat it as blocked under read-only authorization. The Celo gas price sampled immediately after the pinned reads was **200,001,000,000 wei/gas**, which is not a relay quote. [Quote implementation](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/quoteSession.ts#L1) · [Payment quote docs](https://docs.altana.network/sdk/execute) · [Revocation quote docs](https://docs.altana.network/sdk/revoke-session)
- If the payment and relay fee both count toward the USD₮ cap, **0.10 − 0.01 = 0.09 USD₮** is the arithmetic fee headroom. The project fee stop threshold is stricter at **0.05 USD₮**. At that limit the payment and fee total **0.06 USD₮**. Actual fee, prior cap usage and deployed cap accounting were unverified. No safe numeric revocation reserve can be certified. It would need to cover the complete owner-authorized revocation quote in each quoted asset, including every account and registry leg and headroom for quote changes, before any preceding operation draws down those balances. The observed registration cost already precludes a safe reserve within the approved CELO ceiling.

## Attribution and required decisions

The documented configuration is `appCode: "celo_a320d50f98ec"` on the Celo client. The resulting expected code list is `["altana", "celo_a320d50f98ec"]`. The pinned implementation builds the suffix from deduplicated client codes and appends it to a selected nested call. The low-level suffix encoder does not deduplicate its input. `parseAttribution` reads the last marker found in the byte string, including inside padded outer input. It does not establish which decoded intent contained the tag, whether that intent succeeded, or whether other markers exist. The SDK can retry preparation without its appended tag. [Attribution docs](https://docs.altana.network/sdk/attribution) · [Pinned parser and tag placement](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/attribution.ts#L49) · [Prepare fallback](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts#L1126)

The isolated offline test first exited 1 because its assumption that the low-level encoder removed duplicate codes was wrong. The corrected test exited 0 and verified client-level deduplication, direct and ABI-wrapped synthetic inputs, absent suffix handling, and the parser’s inability to detect two markers as two distinct results. Neither the fixture nor the parser result proves organizer credit.

Claude’s ruling is required before further M1 work. If the blocked read-only account checks are reopened, the owner can supply the three **public** addresses, the expected mapping and the claimed CELO balance and observation time. A public secp256k1 key or an independently derived public address is sufficient for the address comparison. The owner need not disclose any private signer material. Keep the account mapping in private review unless the owner approves publication.

The application dependency guard checked 170 lockfile entries and the installed tree. It also ran the origin coverage guard over 21 production mutation checks. No application files or dependencies were changed. No signing, wallet creation, registration, funding, broadcast, Textile activity or deployment occurred.
