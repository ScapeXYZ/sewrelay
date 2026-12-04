# SewRelay submission review

Pilot stage. No independent pilot was secured.

SewRelay is a procurement workspace for small makers. The owner can record an order, enter supplier quotes, compare eligible offers, and record a sourcing confirmation against exact reviewed terms. Recorded extraction fixtures can suggest fields after consent and human review. Manual quotation entry works for other input. A separate rate-limited judge login shows read-only synthetic examples.

Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.

All demonstration orders and quotations are synthetic. A sourcing confirmation records a decision without authorizing money movement. Supplier payments are unavailable, and recipient wallet control remains unverified.

- **Textile.** The owner-local keyless helper passed G1 and offline verification. Both three-sample pre-execution RPC diagnostics failed the one-block agreement guard. Direct execution is closed for this release. No conversion or supplier payment was executed. Tier 2 settlement remains roadmap only. [Release outcome](textile-release-outcome.md) · [Publication manifest](evidence/tier-one-execution.json)
- **AI.** The deployed experience is fixture-only with manual fallback. The live adapters and exact-source workflow are implemented and offline-tested. Live acceptance remains pending after failed trials. [Evaluation evidence](evidence/ai-eval)
- **Altana.** The pinned SDK returned a wildcard EIP-7702 authorization with chain ID 0. That exceeds the approved scope, so provisioning is excluded. [Chain-scope evidence](evidence/m1/provisioning-chain-scope.md)
- **Outreach.** The [outreach log](pilot/outreach-log.md) contains no recorded entries. No independent pilot, independent transaction or verified commercial outcome was secured.

Test activity by the project team. No independent user. Not a Textile-track qualification. Loops crediting of the tag is unconfirmed.

## Identity evidence

ERC-8004 identity **#10209** was minted on Celo mainnet, chain **42220**. The mined receipt succeeded at block **84309164** and emitted one matching mint from the registry to the project owner wallet. A read-only `ownerOf(10209)` check still returned that wallet during source review.

- Registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`
- Owner `0xfb156464412d4FB0b87802c9cfDb5833dd7C648d`
- Registration transaction `0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce` and paid fee **0.050089995 CELO**. [Transaction](https://celoscan.io/tx/0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce) · [Registry token](https://celoscan.io/token/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432?a=10209)

The registration is identity evidence. It does not establish sponsor execution or pilot traction. Reproduce the candidate from the [README](../README.md). Keep the hosted release, local candidate, and public commit distinct in review.

## Setup, testing and recording

Build with Node.js 24.14.1 and use PostgreSQL 16 with migrations 001–016 and 021 for the fixture-only review database. Follow the [README](../README.md) for restricted roles, account seeding, the offline suites and the production build. Use only clearly labeled synthetic data for the demo.

Open / for the landing page, /login for the owner workspace, /judge/login for read-only synthetic access, /agent for the ERC-8004 identity, and /evidence for the independent-pilot disclosure, registration receipt and separate team execution panel. Use the [December 6 recording script](DEMO-DECEMBER-6.md). Keep live extraction conditional on acceptance. Show the Textile preview and the empty conversion evidence panel.

## External market context

- SMEDAN’s digital transformation blueprint cites the 2021 NBS and SMEDAN survey estimate of 39.7 million MSMEs and discusses uneven adoption of digital tools in operations. The estimate covers the broad national sector and cannot size demand for this workflow or establish that any business would adopt it. [SMEDAN blueprint, sections 1.1–1.2](https://conference.smedan.gov.ng/resources/msme-digital-transformation-blueprint-nigeria.pdf)
- The World Bank’s 2014–2015 Nigeria Enterprise Survey covered formal non-agricultural businesses and examined costs, inputs, labor and business constraints. Its sampling scope and age limit inference about today’s informal or micro makers and their procurement routines. [World Bank survey methodology](https://microdata.worldbank.org/catalog/2361/study-description)

### Evidence publication rule

The checked-in manifest is empty for Textile conversion in this release. In a future authorized release, the application can render transaction success only from the checked-in sanitized manifest. Before adding a record, compare the canonical Celo receipt and exact USD₮ debit and cNGN credit through the approved G4 reconciliation, verify the assigned tag exactly once, and have the sanitized projection approved. Do not copy the journal or RFQ payload. The allowed fields are the conversion kind, chain ID, transaction hash, matching successful receipt hash and block number, atomic USD₮ and cNGN amounts, and the decoded attribution code. Link the receipt through its public explorer address. Keep supplier-payment status disabled.