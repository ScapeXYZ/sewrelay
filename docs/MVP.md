# SewRelay reduced MVP

**Proposed scope. Phase 7B execution remains LOCKED.** SewRelay is the provisional name for a human-approved made-to-order production operations agent. The first pilot may be any genuine independent small production or procurement job. [Product proposal](PRODUCT.md) · [Pilot protocol](PILOT.md)

## Owner and supplier quotation workflow

1. The owner supplies confirmed customer requirements and forwards genuine WhatsApp quote text or screenshots. The owner controls which private details are shared for processing.
2. The agent extracts and normalizes requirements and supplier terms into structured records with source references. It flags unavailable, ambiguous or conflicting prices, quantities, availability and deadlines. The owner resolves uncertainties before making a choice.
3. The agent compares comparable quotes by price, availability and deadline, then drafts questions or messages. The owner reviews and sends every supplier message.
4. The owner reviews the sourcing proposal and estimated margin, including materials, labor, FX and fees. Deterministic policy checks the margin, spend amount and exact approved recipient. Recipient binding is application-level.
5. The owner explicitly approves each financial action and the exact quote-bound terms before settlement. Only the privileged executor can submit a typed, approved operation. The agent has no key access or unrestricted calldata capability.
6. Reconcile the actual settlement. Close the supplier leg only on delivery evidence and explicit owner acceptance. Record final customer fulfillment separately.

## States

The current owner interface presents the internal review as **Sourcing confirmation** with “This does not move money.” The stored workflow state is `awaiting_approval`. Every displayed recipient carries “Wallet control not verified.” Financial approval and settlement below remain proposed.

`Intake → Sourcing → Proposed plan → Awaiting approval → Settlement pending → Settlement confirmed → Supplier acceptance`

| State | Exit condition |
| --- | --- |
| Intake | Owner confirms a usable specification for the real job. |
| Sourcing | Genuine forwarded quotations and unresolved fields have been reviewed. |
| Proposed plan | Owner has a comparable sourcing recommendation and the deterministic margin and spend checks pass. |
| Awaiting approval | Prepare and validate any authorized quote within this state. Record the exact quote-bound approval before dispatch, including recipient, amounts, fee bounds and deadline. Material changes require a new approval. Introduce a distinct quote-preparation state only if T00 demonstrates that the workflow requires it and Claude approves it. |
| Settlement pending | Reserve a unique intent before submission. Advance only on reconciled confirmation from the expected chain and inner intent. Ambiguous outcomes enter manual Reconciliation. |
| Settlement confirmed | Verify the payment and allowance evidence. Await actual delivery and owner review. |
| Supplier acceptance | Record accepted delivery or a discrepancy against the agreed terms. Customer fulfillment keeps its own status. |
| Failed | Record a definitive refusal, invalid approval, irrecoverable policy failure or confirmed failed operation. Escalate any unsettled financial exposure to manual Reconciliation. |
| Manual Reconciliation | Freeze further sends. The owner and authorized operator compare chain, relay and provider evidence and resolve approvals or residual allowance. A confirmed outcome can advance. A definitive failure can close. Any new financial action needs a fresh approval. |

## Explicit exclusions

Supplier portal, autonomous supplier contact, automatic bank off-ramp, autonomous spending, broad supplier marketplace, full customer fulfillment automation, additional sponsor integrations without approval, and unnecessary dashboards or complex workflow states.

## Provisional stack

TypeScript, Next.js, Postgres, a server-side worker, a Claude model for extraction and planning, and strict structured JSON schemas. Treat model output and forwarded content as untrusted. The model has no secrets, signer access or unrestricted execution. Final stack approval occurs in Phase 7C. Hosting remains undecided until Textile caller binding is established for the supported local signing and RFQ path. [Architecture proposal](ARCHITECTURE.md) · [T00 runbook](runbooks/7B-T00.md)

## ERC-8004 architecture

**Superseded on November 28, 2026.** Claude withdrew the dedicated builder-controlled registry wallet default below. The Loops-entered agent wallet must be the ERC-8004 registrant. The actual wallet and its relationship to the Altana owner and session signer remain unresolved. The table and ABI notes below preserve the earlier proposal and source evidence. A later wallet binding does not establish Loops eligibility. [Current decision](DECISIONS.md#step-4-rules-verification-november-28-2026)

| Role | Proposed boundary |
| --- | --- |
| Registry owner | Dedicated builder-controlled wallet to hold the ERC-8004 identity and approve any registry wallet change. |
| Pilot wallet owner | Separate owner-controlled Altana wallet for the genuine pilot and its settlement approvals. |
| Session signer | Separate restricted signer in the privileged executor. Its policy uses explicit contract and selector scope, bounded caps and expiry. USD₮ approval remains owner-only. |

The official Identity Registry ABI at commit `b9e466c250744a7e06b13dff9d3c2844ed64f825` matches the ERC-8004 specification for both functions.

| Verified ABI | Meaning |
| --- | --- |
| `setAgentWallet(uint256 agentId, address newWallet, uint256 deadline, bytes signature)` | Nonpayable write with no ABI return value. The matching implementation gates callers to the owner or approved operator and verifies control of the new wallet with EOA or ERC-1271 signature handling. This changes the recorded receiving wallet. Registry ownership remains a separate field. |
| `getAgentWallet(uint256 agentId) view returns (address)` | Reads the existing recorded agent wallet. A transfer of registry identity clears the wallet field under the specification. |

Registration initially associates the registrant with both registry ownership and the agent wallet. Moving the receiving role to the pilot wallet would need separate approvals and actual-wallet proof verification. The Loops event directs entrants to register from their agent wallet. The builder-owned registration proposal above is superseded. Organizer credit for nested attribution and independent-user classification remain unverified. Keep eligibility and organizer credit unverified until that is resolved. No wallet binding or registration is authorized here. [ERC-8004 specification](https://ercs.ethereum.org/ERCS/erc-8004) · [Pinned official ABI](https://github.com/erc-8004/erc-8004-contracts/blob/b9e466c250744a7e06b13dff9d3c2844ed64f825/abis/IdentityRegistry.json) · [Pinned Solidity implementation](https://github.com/erc-8004/erc-8004-contracts/blob/b9e466c250744a7e06b13dff9d3c2844ed64f825/contracts/IdentityRegistryUpgradeable.sol#L126) · [Loops event instructions](https://www.loops.house/agents-open-for-business)
