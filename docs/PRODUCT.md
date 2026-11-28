# SewRelay product proposal

SewRelay is the provisional name of a **human-approved made-to-order production operations agent**. Keep the name provisional through Phase 7C review. The first pilot may be any genuine independent small production or procurement job. Fashion, printing, footwear and leather remain examples. This document describes intended behavior.

## Target user and problem

Independent maker-owners turn customer requirements into orders for materials and production work. They must compare supplier quotes and deadlines, protect margin, approve expenses and match delivery to payment. Information spread across messages and receipts makes this coordination slow and exposes owners to avoidable pricing and payment errors.

## Proposed workflow

1. Capture actual customer-order requirements and confirm unclear specifications.
2. Identify required materials and production work.
3. Obtain genuine supplier quotations.
4. Compare cost, availability and deadline.
5. Calculate estimated margin from expected revenue and fully itemized costs, including known fees, delivery and FX.
6. Enforce the deterministic margin and spending policy. Missing or unverifiable inputs block approval.
7. Obtain explicit owner approval for the proposed terms and maximum spend.
8. Request and validate a Textile firm quote once the required approvals and Phase 7B gates pass.
9. Present material firm-quote terms for human confirmation and execute approved settlement through the validated Altana architecture.
10. Reconcile financial evidence, including principal, fees, allowance and recipient outcome.
11. Obtain proof of supplier delivery and explicit owner acceptance.

## User stories and acceptance criteria

| User story | Acceptance criterion |
| --- | --- |
| As a maker-owner, I want a usable order specification. | Required materials, tolerances, quantities and deadline are linked to confirmed order requirements. Unclear fields are surfaced for owner review. |
| As a maker-owner, I want to choose among supplier offers. | Genuine quotes identify coverage, price, availability and expiration. Missing facts and incomparability are explicit. |
| As a maker-owner, I want to protect margin and authorize spending. | The policy engine uses versioned inputs and thresholds. Out-of-policy drafts are blocked. Every financial action binds to exact human-approved terms. |
| As a supplier, I want payment on terms I can use. | Participation, ownership of the receiving wallet and an approved Step 9 path are verified privately. Payment is reconciled against the approved asset, amount and recipient. |
| As a maker-owner, I want to close the supplier leg. | Settlement evidence and actual delivery evidence are distinct. Owner acceptance records any discrepancy. Final customer fulfillment has its own status and evidence. |

## Measurement

Measure active coordination minutes and elapsed time from validated intake to sourcing decision and supplier acceptance. Count manual coordination steps and record expected versus actual cost, fees and realized margin variance. Track quote completeness, policy denial reasons, reconciliation rate, duplicate payments and supplier on-time delivery and acceptance. Establish the manual baseline first, record denominators and mark missing observations. Required pilot success includes a genuine job, full approval coverage, zero duplicate or unauthorized payments, reconciled spend, and actual supplier delivery accepted by the owner. Broader performance targets require pilot data.

## Scope and dependencies

The pilot ends at supplier delivery and owner acceptance. Listing the final customer order status preserves the distinction between supplier acceptance and completed customer fulfillment. Automated customer delivery, autonomous spending, open-ended custody, broad supplier marketplaces, and production expansion are outside the proposed scope.

Dependencies include real independent participants, verified supplier cNGN usability, approved margin and spend thresholds, safe ownership and wallet architecture, T00 quote compatibility, tested settlement and allowance handling, ERC-8004 ownership, attribution and organizer eligibility. Execution requires Claude and user authorization. [Pilot protocol](PILOT.md) · [Architecture proposal](ARCHITECTURE.md) · [Gated feasibility plan](PHASE-7B-PLAN.md)
