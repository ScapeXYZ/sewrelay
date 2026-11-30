# M1 Step 0 unregistered-session investigation

November 30, 2026. Baseline evidence commit `e6085e00cdd41e9ceda517737b2adf1046d32f32`. Altana SDK **1.2.0** is pinned to `dd711278a72bc233ae3590c215224c769d960349`. No Telegram response or fee sponsorship was confirmed.

| Item | Result |
| --- | --- |
| 1. Account enforcement with `register: false` | **PASS on source review.** The same account authorization and removal paths apply. Actual owner-wallet delegation and a live grant or revocation were outside this investigation. |
| 2. First admin fee | **BLOCKED.** A fresh Celo wallet still incurs the initial admin KeyStore charge, above the approved limit. |
| 3. Separate registry function | **PASS.** Third parties can discover and verify registered keys using public KeyStore records. |
| 4. Independent fee cross-check | **PASS.** The Celo Forno and Blockscout explorer reads match the original result and the verified ABI. |
| 5. Side-effect-free derivation | **PASS for an existing secp256k1 signer.** Offline public-key conversion reproduces the address used by the SDK. Passkey wallet provisioning is a different path. |

## 1. Account enforcement

In `packages/wallet/src/grantSession.ts:179–205`, the SDK creates the same key descriptor with the requested permissions and expiry. Setting `register: false` empties the registry work list. The account still receives `authorizeKeys: [descriptor]` in `grantSession.ts:359–395`. Revocation discovers account and registry state independently in `revokeSession.ts:135–207`. A missing registry key skips that registry leg. An authorized account key still gets a removal intent through `revokeKeys`. [Pinned grant](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/grantSession.ts#L179) · [Pinned account leg](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/grantSession.ts#L359) · [Pinned revoke](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/revokeSession.ts#L135)

Sourcify identifies the relay-advertised Celo implementation `0x4b5d20cd8a3927b500540d9bccddc27385c9fa79` as IthacaAccount with runtime status `match` (Sourcify did not report `exact_match`). Blockscout also lists it as source-verified. This review used the Sourcify files and line numbering below. The checks operate on the wallet’s own key and permission storage:

- `src/GuardedExecutor.sol:217–232,296–325,641–658` applies spend accounting for scoped keys and rejects missing spend permissions and cap excess.
- `src/GuardedExecutor.sol:352–367,468–518,633–637` checks actual call targets and selectors. The ordinary ERC-20 allowlist does not bind the encoded recipient.
- `src/IthacaAccount.sol:388–398,519–524` loads the account’s key and rejects an expired key during signature validation. `src/IthacaAccount.sol:299–309` removes or adds the account key through wallet self-calls.

The Celo Orchestrator at `0xaf140d0416a994aebb3fa6212b16ce6700f09751` also has a Sourcify runtime `match`. The deployment records and source trace establish the reviewed contract paths. They do not establish which implementation any specific owner wallet currently delegates to. [IthacaAccount deployment sources](https://sourcify.dev/server/v2/contract/42220/0x4b5d20cd8a3927b500540d9bccddc27385c9fa79?fields=sources,compilation) · [Explorer verification](https://celo.blockscout.com/api/v2/smart-contracts/0x4b5d20cd8a3927b500540d9bccddc27385c9fa79) · [Orchestrator deployment sources](https://sourcify.dev/server/v2/contract/42220/0xaf140d0416a994aebb3fa6212b16ce6700f09751?fields=sources,compilation)

## 2. First admin registration still applies

`packages/wallet/src/internal/sessionLegs.ts:154–163` submits the account authorization as an admin intent without setting `skipFirstActionPrepend`. `packages/wallet/src/internal/relay.ts:1166–1187,1278–1283` independently adds the first-action prepend on standalone Celo. `packages/wallet/src/internal/keystore.ts:222–241` reads active registry keys and, when none exist, obtains the fee and adds the initial registration call. `src/KeyStoreController.sol:151–165` requires payment of the quoted fee for that initial call. Thus `register: false` can omit the additional session registration, while a fresh wallet still pays for the root registration. An existing registry entry could change the result, but no such entry is verified for the proposed wallet. Do not bypass the SDK guard or assume a sponsored fee. [Pinned account submission](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/sessionLegs.ts#L154) · [Pinned prepend](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts#L1166) · [Pinned KeyStore read](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/keystore.ts#L222) · [Deployed controller source](https://sourcify.dev/server/v2/contract/42220/0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6?fields=sources,compilation)

## 3. What the separate KeyStore provides

`src/KeyStore.sol:12–29,41–48,257–288,306–365` stores wallet and key identifiers, public key bytes, validator and scheme metadata, nonce and update time, expiry, revocation and root status. That gives KeyStore-based clients registry discovery and a portable public validity query. An unregistered session has no such registry record. Even a positive registry check does not report a session’s spend caps, allowed targets, selectors or accumulated spend. The registry is separate from account authorization and its revocation is distinct from removing the wallet key. [Deployed KeyStore source](https://sourcify.dev/server/v2/contract/42220/0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c?fields=sources,compilation) · [Altana KeyStore docs](https://docs.altana.network/concepts/keystore)

## 4. Fee corroboration

The [official network configuration](https://docs.altana.network/concepts/networks) lists `0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6` as Celo’s controller. Its [Blockscout ABI](https://celo.blockscout.com/api/v2/smart-contracts/0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6) and Sourcify exact-match ABI identify `getRegistrationFeeInWei() view returns (uint256)`, selector `0x878c6d97`. `src/KeyStoreController.sol:134–138` uses the price-feed decimals in the oracle conversion. The resulting integer is in **18-decimal CELO wei**, consistent with the native currency in the prior [relay read](chain-and-relay.json). It returned `8622152447932545797` wei, or **8.622152447932545797 CELO**.

[Forno](https://docs.celo.org/build/tools/nodes/forno) verified chain ID **42220** and the original block hash at **84,141,763**. Its pinned fee call and the pinned Blockscout explorer RPC call both returned the same encoded integer as PublicNode. Celoscan’s read interface served the function entry. The numeric explorer result recorded here is from Blockscout, where the call was pinned. [Requests and responses](fee-cross-check.json)

## 5. Public address derivation

For the existing secp256k1 path, `packages/wallet/src/internal/relay.ts:169–176` takes the signer EOA address as `walletAddress`. With a valid uncompressed SEC1 **public** key, use viem **2.48.11** `publicKeyToAddress(publicKey)` from `viem/accounts`. The installed `accounts/utils/publicKeyToAddress.ts` removes the SEC1 prefix, hashes the point coordinates and checksums the final 20 bytes. It creates no signer or RPC client. The prior local helper expands compressed points before the same conversion. The pinned viem API passed an offline check against the public generator-point vector, yielding `0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf`. Passkey provisioning creates a separate throwaway EOA, so this method does not predict that address from WebAuthn public data. [Pinned Altana derivation path](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts#L169) · [Viem API documentation](https://jsr.io/@wevm/viem/doc/accounts) · [Viem 2.48.11 source](https://unpkg.com/viem@2.48.11/accounts/utils/publicKeyToAddress.ts)

No wallet or session was created. No message was signed, no transaction submitted and no funds transferred. [M1 runbook and checkpoint](../../../runbooks/M1.md)
