# SewRelay architecture proposal

**Phase 7B execution LOCKED.** Framework, database and AI provider remain undecided. The design follows [project governance](../CLAUDE.md) and the [Phase 7B plan](PHASE-7B-PLAN.md).

## Components and boundaries

| Component | Proposed responsibility and trust boundary |
| --- | --- |
| Owner interface | Intake review, sourcing comparison, cost and margin review, exact approvals and evidence status. Only the authenticated owner or explicitly delegated approver may authorize spend. |
| Intake and extraction | Preserve source references privately. Convert untrusted messages, attachments and quotes to typed fields. Missing or ambiguous specifications require owner confirmation. |
| AI planning | Suggest materials, work, suppliers and alternatives from reviewed inputs. Agent has no access to secrets, signing or raw execution. Treat all external text as data, including instructions found in supplier content. |
| Deterministic policy engine | Validate margin, spend, cumulative order caps, freshness, supplier route, recipient, data encoding and exact financial terms. Check the versioned policy and approval again before signing and submission. |
| Human approval boundary | Present digest-bound immutable intent and deadline, including recipient, chain, amount, allowance, quote, fee ceiling and operation. A revised parameter creates a new intent and requires fresh approval. Allow cancellation before submission. |
| Privileged executor | Restricted operation types with independently validated calldata derived from vetted inputs. Only owner-approved local signer access and the isolated session signer reach this boundary. Store signer references separately from metadata. Deny arbitrary calls and maintain a per-order submission lock. |
| Textile adapter | Separate preview and owner-proof firm requests. Validate taker, assets, contract, spender, quoted amounts, fee, expiry and calldata. Protect claim tokens. Reconcile status with Celo before retrying or closing. |
| Altana adapter | Use the approved pinned SDK operation shapes. Verify privileges, caps and expiry independently against the deployed account and record receipt and nested intent outcome. An owner may approve only the exact USD₮ allowance. The agent session never receives USD₮ approve permission. |
| ERC-8004 identity | Register from the wallet entered in Loops once authorized. Store the verified registry, chain, agent ID, owner and wallet binding. The actual wallet and its Altana roles remain unresolved. A synthetic observation establishes no SewRelay identity. |
| Attribution verifier | Validate expected app code and one suffix before authorizing a counted intent. Decode the mined transaction and successful nested intent. Record organizer credit separately and classify engineering as test-only. |
| Persistence and evidence | Restrict financial records by owner/workspace. Store immutable approvals and append-only events with scoped reads. Maintain a private evidence store and a separate sanitized publication view. |

The public and supplier content boundary ends before policy and execution. The application binds supplier recipient, spender, approved parameters, margin, budget and idempotency. Onchain token allowances and transfers are separately observable. Altana target and selector checks, spend accounting, expiry and revocation depend on the verified deployed account. Recipient selection remains application-level. Onchain registration and settlement receipts do not establish consent, delivery, or organizer credit.

## State machine

| State | Entry and allowed transitions |
| --- | --- |
| Intake | Accept a genuine order reference and candidate specification. Move to Sourcing after owner confirmation. Missing requirements stay in Intake. |
| Sourcing | Collect and validate quotations. Move to Proposed plan with usable offers or to Failed when sourcing is declined or no longer viable. |
| Proposed plan | Record materials, work, costs, margin and delivery. Move to Awaiting approval only on policy pass. Revisions return to Sourcing or Proposed plan. |
| Awaiting approval | Capture versioned approval for the requested action. Pre-quote authorization moves to Quote preparation. A validated firm quote returns here for exact financial approval. An expired or declined approval moves to Failed or a new proposal. |
| Quote preparation | Reserve inventory only under the approved owner-proof path. Validate and bind the firm quote. Move to Awaiting approval for final confirmation. On expiry or abandonment release when possible and invalidate the intent. Uncertain release goes to Reconciliation. |
| Settlement pending | Enter before submission using a durable unique intent. Record relay ID and hash when available. Confirm only with mined Celo evidence for the intended operation. Timeout or ambiguous outcome moves to Reconciliation. |
| Settlement confirmed | Verify expected nested execution, debits, credit, fee, allowance and attribution. Track delivery separately. Move to Supplier acceptance after receipt of delivery evidence. Discrepancies move to Reconciliation. |
| Supplier acceptance | Record owner acceptance, partial acceptance or dispute. Close the supplier leg only with actual accepted delivery. Track final customer fulfillment independently. |
| Failed | Record definitive stage and reason, invalidate pending authorization, and release unspent reservations where safely authorized. Enter Reconciliation when funds, allowance, request or delivery state needs resolution. |
| Reconciliation | Freeze resubmission. Compare chain, relay, provider and business state. Resume at Settlement confirmed only on verified success. Otherwise record definitive Failed or retain unresolved state. Any new payment requires a new human approval after definitive reconciliation. |

## Proposed records

| Record | Fields and invariants |
| --- | --- |
| Order | Internal ID, owner, confirmed specification version, revenue and currency, deadline, state, customer-fulfillment status and private source reference. |
| Supplier | Private participant ID, independent funding classification, consent state, private wallet mapping and verified Step 9 option. |
| Quotation | Supplier/order IDs, currency, unit amounts, availability, terms, expiry and private quote evidence reference. |
| Approval | Order and policy versions, explicit user and timestamp, intended action, immutable canonical parameter digest, allowed expiry and fee bounds, decision or revocation. |
| Policy | Version, margin formula/floor, allowed assets and chain, target/selector rules, per-order and cumulative limits, role limits and approval rules. |
| Session | Wallet, chain, key hash and registry key ID, permitted target/selector pairs, caps, expiry, grant/revoke evidence and isolated signer reference only. |
| Payment intent | Order-stage uniqueness key, quote ID and deadlines, expected wallet and recipient, allowances, asset/amount bounds, relay ID, transaction hash and reconciliation state. Claim token belongs in the separate secret boundary. |
| Evidence | Timestamp, provenance, authorization reference, chain receipt, intent/logs, balances, fees, allowance, attribution, delivery, acceptance and redaction/consent state. |

## Operational safety

Use a durable unique constraint for order and payment purpose, and independently reserve each external quote ID against a single intent. Serialize transitions around submission. Persist the immutable approval and an execution reservation before contacting the relay. A dispatch crash, timeout or missing response can leave an external operation pending. Recover by reconciling existing quote, order, nonce and relay ID against chain state. Repeat harmless reads and approved same-hash status reporting where appropriate. Never automatically resend an uncertain financial action. Keep the full stop rules in the [Phase 7B plan](PHASE-7B-PLAN.md#evidence-step-9-and-stop-rules).

Keep owner and executor access separate, least privileged and auditable. Private keys, seed phrases and recovery details stay with the user and outside repositories, logs and AI chats. Restrict quote secrets and participant mappings to the authorized boundary, with consent-based retention and publication. Do not rely on agent instructions, a relay result alone or unpublished sponsor assumptions for a safety decision.
