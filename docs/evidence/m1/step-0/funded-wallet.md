# Funded owner wallet read-only verification

November 30, 2026. Baseline `4349b96249b41c20feb3e9a010e2a98e9b1a605c`. The owner supplied the public Celo address `0xfb156464412d4FB0b87802c9cfDb5833dd7C648d`.

| Gate | Result |
| --- | --- |
| Celo and balances | **PASS.** Chain 42220. Both balances match the owner's supplied observations exactly. |
| Account delegation, KeyStore and current identity ownership | **PASS for public reads.** Explicitly undelegated at the block, with zero listed KeyStore keys and zero ERC-8004 identity tokens held. |
| Existing-signer address | **PASS for public address derivation.** Historical ECDSA sender recovery matches the funded EOA. The pinned existing-signer path would use that same address. The owner must locally confirm that their intended admin signer displays it before an operation. |
| Actual-address unsigned registration simulations | **PASS.** Both returned hypothetical ID 10190 with the pinned card URI. No ID was issued. |
| KeyStore fee and arithmetic headroom | **PASS.** Fee below the 10 CELO stop. **BLOCKED** for complete funding fit and revocation reserve. |
| Wallet-specific grant, payment and revoke quotes | **BLOCKED.** The SDK cannot produce these complete quotes using the supplied public address alone. No signing or relay preparation was attempted. |
| Attribution and session policy | **PASS for preserving the plan.** Use the issued code, 0.15 USD₮ daily cap, approximately 24 hours, and an independent lifetime check. **BLOCKED** for mined verification and Loops credit. |
| Next financial action | **BLOCKED.** No provisioning, grant, registration or transfer can proceed on these results alone. |

## Public state and unsigned simulations

PublicNode verified **Celo mainnet 42220** at block **84,156,161** (`0x5041f01`), hash `0x17531bf488adba8e15994eedc7791a15d1ed1b21e98de8fe684400b2da042278`, block timestamp **2026-11-30 16:41:59 UTC**. The first Forno attempt returned HTTP 400 and JSON-RPC code `-32019` for several concurrent reads against the newly reported block. The PublicNode retry used the same block number, verified the hash, and completed all reads. [Public RPC requests, results and first-attempt errors](funded-wallet-rpc.json)

- `eth_getBalance` returned **19.8889324762746 CELO**. USD₮ `balanceOf` returned **1.014927 USD₮** with six onchain decimals. Planned use is still limited to **1 USD₮**, regardless of the excess balance.
- Owner code was `0x`, with no EIP-7702 delegation designation. The account nonce was **2**. KeyStore `getKeys(address)` returned an empty array. ERC-8004 `balanceOf(address)` returned **0**. These are current-state observations at the pinned block. They do not establish any historical ownership claim. [Pinned KeyStore read](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/keystore.ts#L158) · [Pinned identity read](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/erc8004.ts#L392)
- Blockscout located an already-public outbound transaction before the pinned block. Viem **2.48.11** hashed the serialized public transaction to the same hash and recovered the exact funded address from that existing signature. No key or signature was created, and the evidence omits the serialized transaction and signature bytes. The Altana existing-secp256k1 path makes the signer EOA its `walletAddress`; this is a conditional address match for that same signer, not proof of local custody or delegation. [Public recovery summary](funded-wallet-address-check.json) · [Pinned signer-to-wallet mapping](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts#L169)

Both direct calls used the actual public address in `from`, zero value, nonempty registry code and the same [immutable GitHub card URI](https://raw.githubusercontent.com/ScapeXYZ/sewrelay/48bdb6e5df7ea185a5ca77a4f6557d3ab856768e/docs/evidence/m1/step-0/agent-card.draft.json). The tagged version used one occurrence of the issued app code and the Altana platform marker in a single suffix.

| Variant | `eth_call` | `eth_estimateGas` | Illustrative cost at sampled 200,001,000,000 wei/gas |
| --- | ---: | ---: | ---: |
| Untagged | 10190, hypothetical | 253,058 | 0.050611853058 CELO |
| Altana-tagged | 10190, hypothetical | 253,734 | 0.050747053734 CELO |

These actual-address estimates use a shorter public URI than the former synthetic data-URI test. Both are numerically below R0’s **0.1 CELO** limit, which remains unchanged. The direct simulation does not price relay overhead, verify fee inclusion, establish that an admin intent would execute or issue an identity. R0 execution remains conditional and separately gated. For M1, the registry caller must be `wallet.address` through admin authorization.

## Funding and quote limits

The controller returned **8.631619070768227907 CELO** per KeyStore registration at the pinned block. The owner’s empty KeyStore implies the registered-session plan budgets both initial admin and session entries. At the SDK’s 10% funding headroom, one requires **9.494780977845050697 CELO** and two together require **18.989561955690101394 CELO**. This conservative combined envelope leaves **0.899370520584498606 CELO** against the actual balance, before identity, relays and the protected reserve. The refundable portion is funding headroom, not final spend.

The USD₮ spend ceiling leaves **0.94 USD₮** for other USD₮ charges after setting aside the **0.01 USD₮** payment and a maximum **0.05 USD₮** payment relay fee. Neither that balance nor the CELO remainder proves sufficient reserve. Require a current acquisition cost record against the **$5** all-in limit and an itemized wallet-specific quote for each relevant leg. Count amounts already included in a quote once.

`client.quoteGrantSession` passes wallet, admin signer, session signer options and fee token to the same planner with quote dependencies. Omitting the session signer can generate one internally, so omission was not used. `client.quoteRevokeSession` needs the wallet, admin signer and session or public-key-backed session context. An uncreated session with no account key or KeyStore entry cannot establish its later revocation price. The private-key signer branch in `prepareIntent` reads the local raw key to build its Porto and viem account objects even though the quote path is intended to avoid signing or sending. A public address alone cannot safely invoke either supported method for this wallet. A direct registry gas estimate is not a replacement for any of these quotes. [Client quote entry points](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/client.ts#L554) · [Quote planner](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/quoteSession.ts#L117) · [Signer resolution](https://github.com/altananetwork/altana-sdk/blob/dd711278a72bc233ae3590c215224c769d960349/packages/wallet/src/internal/relay.ts#L1191)

## Exact next approval

The next proposed owner-approved action is an **owner-local, quote-only preflight**. The owner first confirms that their intended existing admin signer displays the funded public address. With an owner-controlled signer and a separately identified session signer, request the complete registered-session grant and identity costs and establish a defensible pre-grant revocation reserve. Accept only a path that runs without signing or writing relay state. If the relay requires prior provisioning, a signature or a session that does not yet exist, stop and refer the blocked quote and reserve to Claude. Any `createWallet` provisioning would require a separate explicit approval.

The grant plan remains **0.15 USD₮** per UTC day, approximately **24 hours** from the approved grant time, and **one 0.01 USD₮ transfer**. A session may cross a UTC cap reset. Enforce the one approved recipient and payment and a cumulative lifetime ceiling outside the account daily counter. Preserve **`celo_a320d50f98ec`** and verify both `verifyIntents` and `verifyTx` after any separately approved mined operation. Organizer credit remains unconfirmed. [Exact grant and attribution plan](pre-grant.md)

No signer secrets were accessed. No signing, wallet creation, grants, registration, funding, transfers or purchases occurred. T00, T01 and M2 remain locked.
