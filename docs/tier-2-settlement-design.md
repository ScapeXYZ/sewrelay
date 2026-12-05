# Tier 2 settlement persistence — design only

The current authorization boundary continues to deny payments. The offline
envelope demonstrates deterministic validation using synthetic observations.
This proposal creates no database objects and authorizes no execution.

## Proposed tables

All rows are owner-scoped. Composite foreign keys include owner_id and the
stable order ID to prevent cross-owner or cross-order attachment. Use existing
immutable order, quotation, recipient and approval revision keys at migration
review. Store native/token amounts as bounded numeric(78,0) atomic units and
fixed-format hashes as 32-byte values.

| Table | Proposed columns and constraints |
|---|---|
| settlement_obligations | id, owner_id, order_id, obligation_kind, created_at. Unique (owner_id, order_id, obligation_kind). Initial supported kind: supplier_principal. |
| settlement_authorizations | id, owner_id, obligation_id, order_revision, quotation_id and revision, verified_recipient_id and revision, owner_approval_id, authorization_digest, chain_id, token, amount_atomic, funding_wallet, delegate_session_ref, conversion_evidence_id, tx_envelope_hash, max_fee_atomic, expires_at, created_at. Chain 42220. Immutable. Unique owner-scoped authorization digest. |
| settlement_revocations | owner_id, authorization_id, revoked_at, owner_event_id. Append-only, one revocation per authorization. |
| settlement_attempts | id, owner_id, obligation_id, authorization_id, request_key, wallet, chain_id, nonce, tx_envelope_hash, state, transaction_hash, created_at. Unique owner/request key and chain/transaction hash when known. No arbitrary calldata or signing material. |
| settlement_evidence | id, owner_id, obligation_id, attempt_id when applicable, evidence_kind, mode, provider reference digest, chain_id, transaction_hash, block_number, block_hash, canonical_evidence_hash, observed_at, verified_at, verifier_version. Append-only with unique canonical evidence hash and unique consumption of each conversion output or transfer event. |
| settlement_attempt_events | owner_id, attempt_id, sequence, event_kind, evidence_id, created_at. Append-only audit records keyed by attempt and sequence. |

Stable obligation uniqueness is unconditional and has no revision, supplier,
nonce or transaction hash component. A changed quotation or recipient can
replace an unused authorization under the same obligation. It cannot bypass
the obligation index. Add a partial unique index on (owner_id, obligation_id)
for reserved, dispatch_intent, submitted, unknown and confirmed attempts,
and a partial uniqueness guard for (chain_id, wallet, nonce) while an
attempt can still succeed. Confirmed obligations remain permanently consumed.

## Atomic reservation and evidence

One restricted database function locks the obligation row, resolves current
revisions and revocation under the same transaction, verifies owner payment
approval and expiry, and rechecks the immutable envelope, verified recipient,
session restrictions and conversion output. Recompute affordability in atomic
units, reserve only the exact supplier amount, and leave conversion surplus
with the owner. Lock shared funding/session budget rows in a fixed order so
concurrent obligations cannot double-reserve. Insert the attempt and audit
event atomically. A repeat of the same request key returns the existing
attempt only when its binding matches. Sourcing approval is insufficient.

Import through an allowlisted, owner-scoped verifier. Independently reconcile
Celo transaction and canonical receipt, sender, destination, native value,
chain, token, calldata hash, nonce, transfer-log identity and exact amounts,
fee ceiling, confirmations and exactly one assigned attribution suffix.
For Textile conversion, also verify the owned RFQ settlement status and
reconcile the exact wallet debit and credit. A browser-supplied receipt,
fixture, estimate, status string, or missing event cannot authorize a payment.
Persist verified metadata and digests. Keep private claims, proofs, signed
bytes and upstream bodies outside imported evidence.

Commit dispatch intent before the owner can issue a wallet request. A known
hash leads to reconciliation only. A timeout, crash, missing receipt or nonce
ambiguity becomes unknown and retains the reservation. A reorg stays held.
Release only after authenticated cancellation before dispatch, or independent
canonical evidence establishing that the attempt cannot settle, with an
audited owner decision. A terminal revert releases value reservation after
fee reconciliation; it does not create a new authorization or auto-retry.

## Migration and test plan

After separate approval, review FK targets against supported fixture-only and
full-AI schemas. Use additive tables and grants, no inferred historical payments,
and no live dispatch enablement. Test fresh UTF-8 installs and upgrades from
both supported layouts, migration rollback without dropping existing evidence,
and role grants for owner isolation and judge denial. Rehearse duplicate
reservation under concurrent requests, revisions and attempts, concurrent
shared funding, idempotency mismatch, stale and revoked authorization, wrong
recipient/token/chain/digest, insufficient conversion, synthetic evidence
rejection, canonical receipt and transfer mismatch, duplicate attribution,
reorg, and process restart before and after hash persistence. Verify that only
an independently reconciled terminal result can release held principal.

## P09-B offline cNGN contract

The offline entry points are `prepareSyntheticCngnPayout` and
`authorizeSyntheticCngnPayout` in `scripts/settlement/envelope.mjs`.
They derive the unsigned Celo native-fee type-2 transaction from the
revision-bound six-decimal cNGN quotation and verified recipient fixture.
The pinned Celo corridor takes six-decimal USDt as conversion input. The
order and policy must use that input currency in this envelope. USD and
fiat NGN amounts are not silently treated as USDt or cNGN.
[Textile Celo address book](https://fx-docs.textilecredit.com/protocol/address-book#celo-chain-42220)

Pass a synthetic observation of the funding wallet and matching confirmed
and pending nonces. The gas plan and owner-reviewed digest bind the exact
nonce, recipient, call bytes and fee fields. The maximum native fee is
0.05 CELO. The supplier receives only the approved materials and labour
total. Surplus conversion proceeds remain with the owner.
`verifySyntheticReceipt` accepts an authorized envelope and exact finalized
transfer evidence, or returns an unknown outcome if observations are missing.

P09-C must source obligation IDs, revisions, verified recipients and
revocation from owner-scoped records. Reserve the stable obligation, wallet
nonce, and conversion output atomically, and compare repeated request keys
against the immutable digest. The caller-supplied history is an offline
duplicate check and provides no concurrency or restart guarantee. Bind
receipt verification to the stored attempt hash, keep unknown attempts held,
and persist only sanitized receipt and transfer identities and digests.
Keep synthetic evidence isolated and preserve the application payment denial.