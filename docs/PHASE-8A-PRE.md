# Phase 8A-pre core library

This private Node.js library contains schema validation, deterministic spending evaluation and an approval digest. Phase 7B remains locked. All fixtures are synthetic and carry zero pilot or traction credit.

## Phase 8A.1 acceptance correction

The launch contract below is historical. The corrected order, quote and policy configuration require explicit integer `decimals` (0–255). Atomic amounts remain bounded canonical integer strings and arithmetic uses BigInt. A conversion rate now requires `fromDecimals` and `toDecimals`. Its rational expresses destination **whole units per source whole unit**, so the atomic conversion is `amount × numerator × 10^toDecimals / (denominator × 10^fromDecimals)`. Policy converts outgoing supplier cost upward. The standalone `convertAtomic` requires an explicit direction and rounds incoming proceeds downward. Policy revenue already arrives denominated in order currency. The caller supplies time and validated data, including authoritative conversion provenance.

`buildApprovalDigest(input, configuration)` now requires matching configured chain ID and a validated asset allowlist. It binds the chain, full payment and fee asset tuples, canonical recipient address, atomic principal and maximum fee, order/revision, quotation, policy version, unique approval nonce, approval expiry and existing execution constraints including quote expiry. Canonical bytes come from a fixed-order JSON array and SHA-256. The domain marker is `sewrelay:supplier-payment-approval:v2`. Re-approval is required for v1 records. No digest is reinterpreted. Nonce uniqueness and quote, recipient and human-approval authenticity are responsibilities of the calling system.

## Data and policy contract

- `parseOrder` and `parseSupplierQuote` accept plain data objects, validate their exact shapes and return projected snapshots. They throw `ValidationError` for malformed or unsupported data. Required fields cannot be inherited or provided by accessors. Unexpected fields, proxies and sparse lists are rejected. Descriptions and evidence references remain untrusted data. Parse at the structured data boundary and keep the original forwarded material separate.
- Currency codes are `USD`, `NGN`, `USDT` and `CNGN`. Use canonical unsigned base-10 strings for monetary values in the named currency's smallest units. Use cents or kobo for USD and NGN and six-decimal atomic units for USDT and cNGN. Revenue, aggregate supplier cost and approved payment must be positive. Zero-valued cost components, fees and caps are allowed. Quantities and revisions are positive safe integers. Times are integer Unix milliseconds. Recipient, asset, evidence and other references are exact, case-sensitive opaque identifiers. They cannot establish wallet ownership or evidence authenticity.
- `evaluateSpending` accepts `order`, `quote`, `configuration`, `additionalProductionCosts`, `fees`, `now` and `conversion`. The caller supplies the authoritative clock, independently verified data and owner-approved policy configuration. Any unresolved fields, unavailable quote, mismatched order revision or recipient, or expired quote denies approval. Freshness is `validFrom <= now < expiresAt`. Delivery must be in the future and fit the order deadline.
- Revenue, additional costs, fees, caps and profit are measured in the order currency. A same-currency comparison requires `conversion: null`. For a different quote currency, provide `{from, to, numerator, denominator}`. The positive rational represents target minor units per source minor unit. Apply it to aggregate supplier cost and round upward once. The caller owns rate provenance, timeliness and approval. The library does not fetch or authenticate rates.
- Configuration requires `version`, `currency`, `minimumMarginBps`, `maximumExpenditure`, `approvedSpendingCap`, `maximumFee` and `approvedRecipient`. No commercial thresholds are defaulted. The evaluation uses BigInt. It reports exact profit and expenditure, and floors displayed margin basis points. Comparison against the minimum uses cross multiplication before rounding. Both expenditure ceilings cover supplier cost, additional cost and fees. The fee ceiling applies separately. A pass is a policy result and requires separate human approval before any financial action.

## Approval canonicalization

`buildApprovalDigest` validates one approval payload. It encodes the following fixed-position JSON array in UTF-8 and hashes those bytes with SHA-256 using Node's built-in crypto. JSON object insertion order has no effect.

```text
[
  "sewrelay:supplier-payment-approval:v1",
  orderId, orderRevision, supplierQuoteId, recipient, currency, assetReference,
  approvedPaymentAmount, maximumFee, policyVersion, expiresAt,
  [networkReference, targetReference, quoteExpiresAt]
]
```

Amounts are canonical decimal strings and times and revisions are safe integers. The expiry cannot exceed quote expiry. The digest is lowercase hex and provides application-level integrity only. Maintain immutable order revisions and quote IDs externally, compare the digest against an independently stored approval and revalidate policy and freshness before any future operation. The library does not store approvals, resolve assets or recipients, verify quote provenance, execute instructions or sign.

## Reproduction and verification

Observed Node.js `v24.14.1` and npm `11.18.0`. The lockfile pins all three development packages. Direct npm registry metadata matched the lockfile's resolved tarballs and SHA-512 entries. No runtime npm dependencies.

| Package | Version and provenance |
| --- | --- |
| TypeScript | `5.9.3` direct development dependency. [npm metadata](https://registry.npmjs.org/typescript/5.9.3) · [Compiler docs](https://www.typescriptlang.org/docs/handbook/tsconfig-json.html) |
| Node declarations | `@types/node@24.10.0` direct development dependency. [npm metadata](https://registry.npmjs.org/@types%2fnode/24.10.0) · [DefinitelyTyped](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node) |
| Undici declarations | `undici-types@7.16.0` transitive development dependency pinned by the lockfile. |

| Command | Observed result |
| --- | --- |
| `npm.cmd install --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org` | Exit 0. `added 3 packages in 3s`. |
| `npm.cmd ls --all` | Exit 0. Direct packages and the transitive declaration package resolved to the versions above. |
| `npm.cmd run typecheck` | Exit 0. `tsc --noEmit` completed without diagnostics. |
| `npm.cmd test` | Exit 0. `tests 32`, `pass 32`, `fail 0`, `skipped 0`. Built first and ran the offline Node test suite. |
| `npm.cmd run build` | Exit 0. `tsc` emitted the library and declarations to ignored `dist/`. |
| `npm.cmd audit --json --registry=https://registry.npmjs.org` | Exit 0. `"vulnerabilities": {}`, `"total": 0` across severity levels. Three development dependencies reported. |

For a fresh reproducible environment use `npm ci --ignore-scripts --no-audit --no-fund` with the committed lockfile. Audit results reflect npm's known advisories at check time. They do not establish absence of vulnerabilities or authenticate the publisher. No automatic fixes were applied. [Node crypto](https://nodejs.org/api/crypto.html)
