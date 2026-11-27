# Textile cNGN to NGN provider discovery

**Textile Celo-to-NGN redemption — UNVERIFIED.** Textile returned HTTP 200 and curl exited 0 at 2026-11-27T15:38:18.8482933Z. The exact credential-free GET requested fiat NGN, token CNGN, Celo mainnet chain ID 42220 and side sell. The original response was `{"providers":[]}`. Textile returned no provider explicitly supporting this route at the time of the check.

- [Exact request URL, HTTP status, curl exit code and UTC time](providers.request.json)
- [Original response](providers.response.json)

The result applies to the filtered Celo mainnet request. Published examples and provider support on Base or BNB Smart Chain do not establish Celo redemption. The earlier Textile RFQ preview concerns an onchain token conversion and does not establish a fiat payout route.

**Independent supplier consent — PENDING.** Direct cNGN usability for our supplier remains **UNVERIFIED**. Steps 8 and 9 are **OPEN** and Phase 7B is **LOCKED**. See [Claude’s Step 9 qualification paths](../../../DECISIONS.md#phase-7a-supplier-validation). No customer record, KYC, bank lookup, proof, signature or transfer was created.

[Textile Ramp overview](https://fx-docs.textilecredit.com/api/v2/ramp/) · [Provider discovery and transfers](https://fx-docs.textilecredit.com/api/v2/ramp/transfers.html#providers) · [Customers and verification](https://fx-docs.textilecredit.com/api/v2/ramp/customers.html) · [Authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html)
