# SewRelay submission review

A tailor buying fabric needs to know which supplier can deliver on time and stay within budget. SewRelay brings the order, quotations and spending rules into one workspace so the owner can compare offers and record a choice. Choosing a supplier does not move money.

The owner can record and revise orders, enter quotations manually or review matching recorded extraction suggestions, and confirm the selected supplier. Judges can explore three fictional examples in the [read-only judge workspace](https://sewrelay.185.7.81.139.sslip.io/judge/login), using credentials supplied separately through the approved submission channel.

The [hosted release](https://sewrelay.185.7.81.139.sslip.io/) is the recorded deployment at `4ce7e9c`. It remains distinct from the local candidate. Migration 022 is absent from the hosted release and payment execution is unavailable. Local milestones are `ca29367` for offline cNGN payout preparation and verification and `4287c28` for persistent settlement and order workspace integration. These milestones use synthetic evidence and do not authorize live activity. [Offline settlement design](tier-2-settlement-design.md)

Pilot stage. All demonstration orders and quotations are synthetic. No independent pilot was secured, and independent recipient wallet control remains unverified.

Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.

- **Textile.** The owner-local keyless helper passed offline verification and the final dual-RPC preflight. A tagged 1 USDT approval succeeded on Celo mainnet. The subsequent recovery reached quoted status in review-only mode, but no executable firm quote was independently established. No swap or supplier payment was executed. The allowance was subsequently revoked. Direct execution is closed for this release. The local candidate supports offline Tier 2 payout preparation and persistent fixture reconciliation. [Release outcome](textile-release-outcome.md) | [Publication manifest](evidence/tier-one-execution.json)
- **AI.** One controlled synthetic OpenAI evaluation passed with six of six grounded values matching the precommitted answer key. The owner reviewed the persisted values through read-only SQL, not the application review screen. The suggestion remains unaccepted in the application. This does not establish broader live acceptance. The hosted experience remains fixture-only with manual fallback. [Acceptance evidence](evidence/ai-eval/openai-b4-acceptance.md) | [Owner review](evidence/ai-eval/openai-b4-owner-review.md)
- **Altana.** The pinned SDK returned a wildcard EIP-7702 authorization with chain ID 0. That exceeds the approved scope, so provisioning is excluded. [Chain-scope evidence](evidence/m1/provisioning-chain-scope.md)
- **Outreach.** The [outreach log](pilot/outreach-log.md) contains no recorded entries. No independent pilot, independent transaction or verified commercial outcome was secured.

Test activity by the project team. No independent user. Not a Textile-track qualification. Loops crediting of the tag is unconfirmed.

## Team mainnet execution evidence

| Activity | Verified outcome | Public receipt |
| --- | --- | --- |
| G2 tagged token approval | 1 USDT approved; block 84513354; fee 0.010790653953 CELO | [Approval](https://celoscan.io/tx/0x30b6bef5b6feb5f19d474147c7fd4eb4d2617be723548e6020288d1a1b74c25c) |
| G3 recovery | Quoted status in review-only mode; no executable firm quote independently established | No onchain transaction |
| G4 conversion | Not executed | None |
| G5 supplier payment | Not executed | None |
| G6 allowance cleanup | Successful untagged revocation; block 84529809; final allowance zero | [Revocation](https://celoscan.io/tx/0xe30d516eddf546dd912353ad20c4a6cfe9f5f00b710ceafea2ca27d6437f065c) |

The G2 approval carried attribution code `celo_a320d50f98ec`. It was a token approval, not a stablecoin conversion. G6 was an untagged cleanup transaction.

No independent recipient payout, qualifying corridor conversion, commercial outcome or independent traction was established. Reservation release was not independently verified.


## Identity evidence

ERC-8004 identity **#10209** was minted on Celo mainnet, chain **42220**. The mined receipt succeeded at block **84309164** and emitted one matching mint from the registry to the project owner wallet. A read-only `ownerOf(10209)` check still returned that wallet during source review.

- Registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`
- Owner `0xfb156464412d4FB0b87802c9cfDb5833dd7C648d`
- Registration transaction `0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce` and paid fee **0.050089995 CELO**. [Transaction](https://celoscan.io/tx/0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce) · [Registry token](https://celoscan.io/token/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432?a=10209)

The registration is identity evidence. It does not establish sponsor execution or pilot traction. Reproduce the candidate from the [README](../README.md). Keep the hosted release, local candidate, and public commit distinct in review.

## Setup, testing and recording

Build with Node.js 24.14.1 and use PostgreSQL 16 with migrations 001–016 and 021 for the fixture-only review database. Follow the [README](../README.md) for restricted roles, account seeding, the offline suites and the production build. Use only clearly labeled synthetic data for the demo.

Open / for the landing page, /login for the owner workspace, /judge/login for read-only synthetic access, /agent for the ERC-8004 identity, and /evidence for the independent-pilot disclosure, registration receipt and separate team execution panel. Use the [December 6 recording script](DEMO-DECEMBER-6.md). Live extraction remains disabled in the hosted application. Show the Textile preview when available and the evidence supported by the release being recorded. Migration 022 is for isolated offline development only.

## External market context

- SMEDAN’s digital transformation blueprint cites the 2021 NBS and SMEDAN survey estimate of 39.7 million MSMEs and discusses uneven adoption of digital tools in operations. The estimate covers the broad national sector and cannot size demand for this workflow or establish that any business would adopt it. [SMEDAN blueprint, sections 1.1–1.2](https://conference.smedan.gov.ng/resources/msme-digital-transformation-blueprint-nigeria.pdf)
- The World Bank’s 2014–2015 Nigeria Enterprise Survey covered formal non-agricultural businesses and examined costs, inputs, labor and business constraints. Its sampling scope and age limit inference about today’s informal or micro makers and their procurement routines. [World Bank survey methodology](https://microdata.worldbank.org/catalog/2361/study-description)

### Evidence publication rule

The checked-in manifest is empty for Textile conversion in this release. In a future authorized release, the application can render transaction success only from the checked-in sanitized manifest. Before adding a record, compare the canonical Celo receipt and exact USD₮ debit and cNGN credit through the approved G4 reconciliation, verify the assigned tag exactly once, and have the sanitized projection approved. Do not copy the journal or RFQ payload. The allowed fields are the conversion kind, chain ID, transaction hash, matching successful receipt hash and block number, atomic USD₮ and cNGN amounts, and the decoded attribution code. Link the receipt through its public explorer address. Keep supplier-payment status disabled.
