# Source register

The review date records when each URL was checked. A reviewed landing page supports only the claim in its row. SDK versions and SewRelay compatibility remain unverified unless explicitly recorded.

| URL | Review date (UTC) | Version | Supported claim | Status |
| --- | --- | --- | --- | --- |
| https://www.loops.house/agents-open-for-business | 2026-11-27 | — | Event rules, judging weights, submission deadline, Textile track requirements, independent-user definition and Celo token addresses. | Independently verified by ChatGPT on 2026-11-27 and rechecked during closeout. SewRelay repository association remains unverified. |
| https://github.com/celo-org/attribution-tags | 2026-11-27 | ERC-8021 | Celo publishes a builder-code attribution SDK. | Repository overview reviewed. SDK source and release not reviewed. |
| https://fx-docs.textilecredit.com/ | 2026-11-27 | API v2 (RFQ and Ramp) | Textile documents an onchain FX rail for stablecoins. | Overview reviewed. SewRelay compatibility unverified. |
| https://docs.altana.network/ | 2026-11-27 | — | Altana lists smart agentic wallet, session, ERC-8004 and attribution documentation. | Welcome page reviewed. See the pinned SDK source review below. SewRelay compatibility remains unverified. |
| https://github.com/altananetwork/altana-sdk | 2026-11-27 | SDK 1.2.0 at `dd711278a72bc233ae3590c215224c769d960349` | Source shows target/selector permissions, relay intents, standalone Celo configuration and nested attribution. | [Static source review](evidence/phase-7a/altana/source-review.md). Deployed execution equivalence, Loops credit and Textile interoperability unverified. |
| https://docs.altana.network/concepts/networks | 2026-11-27 | — | Celo mainnet uses a standalone Keystore, consistent with the exported SDK configuration. | Current network docs and SDK agree. The repository README still describes a cache. |
| https://docs.altana.network/sdk/grant-session | 2026-11-27 | — | Session key authorization and permissions. | Read with pinned source. Standard grant exposes no recipient or spender predicate. |
| https://docs.altana.network/sdk/execute | 2026-11-27 | — | Relay execution, call batches and result tracking. | Read with pinned source. Receipt and business reconciliation remain necessary. |
| https://docs.altana.network/sdk/revoke-session | 2026-11-27 | — | Admin revocation and per-chain outcomes. | Read with pinned source. No live revoke performed. |
| https://sourcify.dev/server/v2/contract/42220/0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c?fields=sources,compilation | 2026-11-27 | Exact creation/runtime match | Verified Celo KeyStore registry source includes registration, revocation and expiry checks. | Delegated account and Orchestrator deployment equivalence remains unverified. |
| https://docs.celo.org/ | 2026-11-27 | — | Celo publishes network and transaction documentation. | Landing page reviewed. |
| https://docs.celo.org/build/agents/8004 | 2026-11-27 | ERC-8004 | Documents identity registration, agent wallet ownership and Celo registry deployments. | Independently verified by ChatGPT on 2026-11-27 and rechecked during closeout. SewRelay registration remains unauthorized and untested. |
| https://fx-docs.textilecredit.com/api/v2/rfq.html | 2026-11-27 | API v2 | The exact-input preview accepts chain ID, token addresses and a gross sell amount in atomic units. It can return an indicative price, available sell depth or a no-quote reason. | Preview schema reviewed. Prices are indicative and inventory is unreserved. |
| https://fx-docs.textilecredit.com/api/v2/authentication.html | 2026-11-27 | API v2 | Preview requires neither proof of control nor an API key. Keyless firm requests have separate proof and funds checks. | Authentication documentation reviewed. Firm requests were outside this phase. |
| https://docs.celo.org/build/tools/nodes/forno | 2026-11-27 | — | Lists `https://forno.celo.org` as Celo mainnet's public HTTPS RPC. | Documentation reviewed. Live observations are recorded separately. |
| https://fx-docs.textilecredit.com/protocol/address-book | 2026-11-27 | — | Lists the same Celo mainnet USD₮ and cNGN addresses as Loops. | Both addresses cross-checked. Decimals require on-chain verification. |
| https://docs.agentvault.io/ | 2026-11-27 | — | — | Unread. URL could not be fetched. |
| https://docs.self.xyz/ | 2026-11-27 | — | Self publishes documentation for human and agent identity verification. | Landing page reviewed. |
| https://x402.celo.org/ | 2026-11-27 | — | — | Unread. The page returned no readable content. |
| https://usebuy.ai/ | 2026-11-27 | — | — | Unread. URL could not be fetched. |

## Steps 9 and 11 follow-up review

| URL | Verification date (UTC) | Version | Supported claim | Status and limitation |
| --- | --- | --- | --- | --- |
| https://docs.celo.org/build/agents/8004 | 2026-11-27 | ERC-8004 | Celo documents the identity and reputation deployments, identity ownership and agent wallet assignment. | Rechecked. SewRelay registration remains unauthorized and untested. |
| https://docs.altana.network/sdk/balances | 2026-11-27 | Live reference, version unspecified | Documents signer-free native and ERC-20 reads, chain selection, multicall and raw token amounts. | Docs reviewed. SewRelay did not invoke the SDK. Token reads can fail independently. |
| https://docs.altana.network/sdk/create-wallet | 2026-11-27 | Live reference, version unspecified | Documents counterfactual provisioning, configured chains, the first execution and signer handling. Omitting the signer can generate a key. | Docs reviewed. Wallet creation, key generation and registration remain outside authorization. |
| https://fx-docs.textilecredit.com/api/v2/errors.html | 2026-11-27 | API v2 | Documents stable error codes, request IDs and validation details. | Docs reviewed. Specific failure paths and retry behavior were not exercised. |
| https://fx-docs.textilecredit.com/protocol/address-book | 2026-11-27 | Live address book, version unspecified | Lists Celo token contracts and the cNGN/USDT RFQ corridor. | Rechecked. The RFQ listing does not establish a fiat redemption route. |
| https://github.com/celo-org/attribution-tags/blob/main/BUILDERS.md | 2026-11-27 | ERC-8021, SDK 0.5.0 in the reviewed repository manifest | Describes suffix layering and verification of successful nested intents from known Altana Orchestrators using `verifyTx` and `verifyIntents`. | Official verification path documented. SewRelay has no transaction or independent Loops credit confirmation. |
| https://github.com/celo-org/attribution-tags | 2026-11-27 | ERC-8021, SDK 0.5.0 in [sdk/package.json](https://raw.githubusercontent.com/celo-org/attribution-tags/main/sdk/package.json) | Celo publishes the attribution SDK for tag encoding and verification. | Overview, builder guide and manifest reviewed. npm release parity and Loops credit remain unverified. |
| https://fx-docs.textilecredit.com/api/v2/ramp/ | 2026-11-27 | Ramp API v2 | Providers perform banking and compliance. The API exposes public provider discovery separately from customer and payout actions. | Docs reviewed. No provider advertised the filtered Celo sell route during discovery. |
| https://fx-docs.textilecredit.com/api/v2/ramp/transfers.html | 2026-11-27 | Ramp API v2 | Discovery filters include fiat, token, chain and side. Transfer creation books the transfer and returns payment instructions. | [Discovery evidence](evidence/phase-7a/offramp/README.md). Query returned an empty list. No transfer tested. |
| https://fx-docs.textilecredit.com/api/v2/ramp/customers.html | 2026-11-27 | Ramp API v2 | Documents provider customer records and verification, with different requirements for buy and sell. | Docs reviewed. No customer profile or KYC submitted. Supplier acceptance remains unverified. |
| https://fx-docs.textilecredit.com/api/v2/authentication.html | 2026-11-27 | API v2 | Wallet-bound Ramp writes require proof of control even with a partner API key. | Ramp authentication rechecked. Only credential-free discovery was called. |
| https://registry.npmjs.org/loopshouse/0.7.1 | 2026-11-27 | 0.7.1 | Registry metadata and published tarball integrity support identification of the inspected artifact. | [Static package review](evidence/phase-7a/loops/package-review.md). Runtime behavior, upstream source provenance and transitive dependencies unverified. |
| https://docs.npmjs.com/cli/v11/commands/npm-pack/ | 2026-11-27 | npm CLI v11 | Documents tarball retrieval and the scripts-disabled option. | Reviewed the versioned command page after the supplied short URL returned no readable text. |

## Step 9 supplier usability review

| URL | Verification date (UTC) | Supported claim | Limitation |
| --- | --- | --- | --- |
| https://cngn.co/blog/cngn-for-merchant-settlement-and-treasury-how-local-stablecoins-change-everyday-commerce | 2026-11-27 | The issuer documents receiving, holding and transferring cNGN on supported networks and describes merchant and supplier settlement as potential uses. | General capabilities are documented. Direct usability for our supplier is unverified. |
| https://cngn.co/terms-and-condition | 2026-11-27 | The issuer’s terms cover holding and use, describe general eligibility conditions, and reserve issuer burn-to-naira redemption for verified users with KYC-compliant accounts. Network or processing fees may apply. | The terms do not establish a supplier-usable redemption route for cNGN received on Celo or eligibility for our supplier. Textile Celo-to-NGN redemption remains unverified. |
| https://www.loops.house/agents-open-for-business | 2026-11-27 | The Textile track requires a tagged conversion in the product flow on Celo mainnet, local stablecoin payment reaching an outside-team recipient, and ERC-8004 identity. The listed requirements do not specify a bank off-ramp. The event’s independence definition excludes wallets funded by the team or its main funder. | SewRelay supplier consent is pending. Claude’s internal qualification paths are recorded in [DECISIONS.md](DECISIONS.md#phase-7a-supplier-validation). |

## Phase 7A closeout and Phase 7B planning

| URL | Review date (UTC) | Version or scope | Supported claim and limitation |
| --- | --- | --- | --- |
| https://docs.celo.org/build/agents/8004 | 2026-11-27 | ERC-8004 on Celo mainnet | Lists the Identity Registry and the `register(string agentURI)` overload and `Registered` event. The actual SewRelay ownership and wallet path remain undecided and untested. |
| https://ercs.ethereum.org/ERCS/erc-8004 | 2026-11-27 | ERC-8004 specification | Defines registration overloads, ERC-721 identity and the indexed agent ID and owner in `Registered`. A simulated return is not a minted ID. |
| https://github.com/erc-8004/erc-8004-contracts | 2026-11-27 | Curated upstream registry repository | Describes the upgradeable Identity Registry, initial wallet assignment and verified wallet changes. Upstream source does not establish deployed implementation equivalence. |
| https://docs.celo.org/build/tools/nodes/forno | 2026-11-27 | Public Celo HTTPS RPC | Documents the mainnet Forno endpoint used for [unsigned synthetic registry observations](evidence/phase-7a/erc8004/README.md). Estimates do not include the eventual Altana route. |
| https://fx-docs.textilecredit.com/api/v2/rfq.html | 2026-11-27 | API v2 | Documents firm request, status, submit report and release. Cancellation releases inventory while quoted and leaves the signed order valid until its deadline. No firm request was made. |
| https://fx-docs.textilecredit.com/api/v2/authentication.html | 2026-11-27 | API v2 | Documents wallet proof, sell-token funding and private claim-token handling. Textile acceptance of the actual Altana wallet and owner proof remains unverified. |
| https://www.loops.house/agents-open-for-business | 2026-11-27 | Event FAQ | Links Celo test faucets and describes per-claim amounts, intended uses and time window. Reading the FAQ cannot verify available balances or eligibility. |
| https://app.faucetdrops.io/faucet/celo-agentic-hackathons-celo-3585 | 2026-11-27 | CELO campaign | Official event link resolved to a named campaign loading shell. No remaining balance or verified contract mapping was available in the reviewed public response. |
| https://app.faucetdrops.io/faucet/celo-agentic-hackathons-usdt-c654 | 2026-11-27 | USD₮ campaign | Official event link resolved to a named campaign loading shell. No remaining balance or verified contract mapping was available in the reviewed public response. |
| https://www.faucetdrops.io/terms | 2026-11-27 | Terms updated 2025-08-15 | Describes permitted use, supported wallet/network requirements for wallet use, user responsibility and prohibitions on abuse. The campaign-linked app terms URL did not load in the source reader. No faucet was redeemed. |

## Step 4 verification

| URL | Review date (UTC) | Supported claim | Limitation |
| --- | --- | --- | --- |
| https://www.loops.house/agents-open-for-business | 2026-11-28 | Textile lists a tagged conversion in a supported Celo mainnet corridor and payout to an outside-team recipient in local stablecoins. Bank redemption is not explicit. Independent wallets cannot receive team or main-funder funding. | Supplier usability remains an internal gate. |
| https://www.loops.house/agents-open-for-business | 2026-11-28 | Entrants must register ERC-8004 from the agent wallet entered in Loops. The FAQ documents wallet-only Textile tagging on swap calldata. | The actual wallet, Altana nested attribution, organizer credit, draft submission and repository association remain unverified. x402 seller tagging is outside scope. |
| https://www.loops.house/agents-open-for-business | 2026-11-28 | AskBots reviews are November 24 and December 4. Submissions close December 7 at 09:00 GMT. Winners are announced December 11. | The [internal milestones](DECISIONS.md#pilot-and-timeline) are project targets. |

## Phase 8A.1b implementation references

| URL | Review date (UTC) | Version | Supported claim and limitation |
| --- | --- | --- | --- |
| https://nextjs.org/docs/app/guides/forms | 2026-11-28 | Next.js 16.4.6 | Server Actions receive form data. The server validates input, authenticates and authorizes each mutation, and returns validation feedback to the form. |
| https://nextjs.org/docs/app/guides/authentication | 2026-11-28 | Next.js 16.4.6 | Server-side session and data access checks protect reads and mutations. The existing local session implementation remains the project-specific trust boundary. |
| https://www.postgresql.org/docs/16/tutorial-transactions.html | 2026-11-28 | PostgreSQL 16 | Related database writes commit or roll back together. Integration tests on 16.16 verify intake state and event atomicity, and supplier rollback on rejected quotation insert. |
| https://nextjs.org/docs/app/guides/data-security | 2026-11-28 | Next.js 16.4.6 | Server Actions are server endpoints and require their own authentication and authorization. |
| https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions | 2026-11-28 | Next.js 16.4.6 | The framework compares the request Origin against the server host when Origin is present. SewRelay retains the default allowlist and tests the mismatch against a local production build. |

## Phase 8A.1c implementation references

| URL | Review date (UTC) | Version | Supported claim and limitation |
| --- | --- | --- | --- |
| https://nextjs.org/docs/app/guides/data-security | 2026-11-28 | Next.js 16.4.6 | Server Action endpoints require server-side authorization and input validation. The sourcing action uses the default Origin/Host policy. |
| https://nextjs.org/docs/app/guides/authentication | 2026-11-28 | Next.js 16.4.6 | The server checks the authenticated session for scoped reads and mutations. |
| https://www.postgresql.org/docs/16/tutorial-transactions.html | 2026-11-28 | PostgreSQL 16 | Workflow writes and their event commit together or roll back together. Local integration tests exercise this on PostgreSQL 16.16. |

## Design system references

| URL | Review date (UTC) | Version | Supported claim and limitation |
| --- | --- | --- | --- |
| https://nextjs.org/docs/app/getting-started/css | 2026-11-29 | Next.js 16.4.6 | CSS Modules provide locally scoped styles in App Router. The approved design is a specification. |
| https://nextjs.org/docs/app/getting-started/fonts | 2026-11-29 | Next.js 16.4.6 | The framework supports self-hosted fonts. Font selection and rollout belong to the UI foundation increment. |
| https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | 2026-11-29 | WCAG 2.2 | Success criterion 1.4.3 specifies text contrast requirements. The design document records a target and makes no compliance claim. |

## Fetch history

- The first Loops fetch timed out during scaffold initialization on 2026-11-27. A later review that day retrieved the page. The fetch failures for Agent Vault, Celo x402 and buy remain recorded above.

## Open technical questions

- Which current Textile FX and Altana releases support the intended workflow on Celo mainnet?
- Can Altana enforce the intended spend boundaries while SewRelay keeps keys and arbitrary calldata outside the agent?
- How should approved transactions apply ERC-8021 attribution exactly once, and which supported ERC-8004 registration path meets the hackathon requirements?
- What does Loops display for this repository's association and attribution?

## December 1 landing increment

- [Approved Figma landing frame](https://www.figma.com/design/MRWQMd3GrHIBDRUM9EUiUP?node-id=1-20). The frame supplies the layout, green and cream palette, Source Sans 3 typography, workflow preview and control cards. The file contains a desktop landing frame and no mobile landing frame.
- [Next.js CSS Modules](https://nextjs.org/docs/app/getting-started/css#css-modules) and [local font optimization](https://nextjs.org/docs/app/getting-started/fonts#local-fonts). Reviewed for pinned Next.js 16.4.6 and checked against the installed CSS implementation and existing local font setup.
- The project brief mentions a selected MotionSites reference without identifying the specific example. Source Sans 3 remains self-hosted for the entire landing page.

## Textile direct G1 source review

Reviewed December 3, 2026 WAT. Textile documents keyless typed proof, one-time RFQ claim tokens, quote deadlines, and Celo corridor contracts. Local inspection of viem 2.48.11 and attribution-tags 0.7.0 found a mismatch between the requested tag and the repository-derived code. Deployment ABI validation requirements and tag assignment remain open. [G1 findings](runbooks/textile-direct.md) · [Authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html) · [RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html) · [Errors](https://fx-docs.textilecredit.com/api/v2/errors.html) · [Address book](https://fx-docs.textilecredit.com/protocol/address-book) · [Attribution](https://github.com/celo-org/attribution-tags/blob/main/BUILDERS.md)

The offline G1 implementation uses the direct Celo executeBatch ABI checked against Sourcify and Blockscout on December 3, 2026. Textile identifies the vendored UniswapX source at df1dbfe2439c3c648ab5e3089953780ab7fc40b7. The helper rejects ambiguous or unsupported layouts and live stages remain locked. [Sourcify](https://sourcify.dev/server/v2/contract/42220/0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3?fields=abi) · [Blockscout](https://celo.blockscout.com/api/v2/smart-contracts/0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3) · [Textile contracts](https://github.com/textile-protocol/textile-contracts-v3)

The independent G1 review added deployed-source checks for the Celo LimitOrderReactor and SellFirstFeeController, v2 RFQ rate-orientation comparison, and a Windows DACL/DPAPI claim vault. Celo firm rate orientation remains undocumented in the reviewed v2 reference. [Deployed reactor](https://celo.blockscout.com/api/v2/smart-contracts/0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3) · [Deployed fee controller](https://celo.blockscout.com/api/v2/smart-contracts/0x356f4FBe18893997D2F893AE8860eD6060b4521d) · [RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html) · [DPAPI](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/convertfrom-securestring?view=powershell-5.1)

## Textile preview application boundary

Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.

The application uses only the credential-free v2 preview endpoint for the fixed Celo pair. The endpoint returns an estimate and does not reserve a quote. Production HTTP regression uses controlled responses and transport failure. [Textile v2 RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html#preview-a-price)

- December 3, 2026 WAT, G1 recovery refresh. [EIP-1474](https://eips.ethereum.org/EIPS/eip-1474) defines the transaction receipt and canonical block-by-height reads used for recovery. [Textile authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html) documents both accepted challenge versions and millisecond timestamps. [Textile RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html) separates the accept cutoff, earliest order deadline and final reservation horizon. The Celo firm-rate convention, a proof-clock binding and an independently observable reservation-clear condition remain open.

- December 3, 2026 WAT, G1 blocker-only refresh. [Textile v2 RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html) documents a chain-56 example and distinguishes cancel release from outstanding-slot expiry. [Textile v2 Authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html) documents the EIP-712 Unix-millisecond timestamp and 60-second venue-clock window. [Celo transaction types](https://docs.celo.org/operate/specification/transaction-types), [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559), and [OP Stack Jovian execution rules](https://github.com/ethereum-optimism/specs/blob/main/specs/protocol/jovian/exec-engine.md) establish the fee components to account for. The exact Celo firm-rate contract, proof-clock binding, reservation clearance observation and signer-enforced all-in bound remain open.

- December 3, 2026 WAT, integrated backend checkpoint. [Celo transaction fees](https://docs.celo.org/operate/specification/transaction-fees) explicitly documents zero L1-data and operator fee configuration. The public Celo RPC read-only cross-check at block 84402250 matched all four zero configuration fields. This does not verify wallet enforcement of the complete type-2 envelope or authorize signing.


## Anthropic quotation adapter

- [Messages API](https://platform.claude.com/docs/en/api/messages/create) and [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). The direct API accepts the 2023-06-01 version header and structured JSON via output_config.format. Local field and grounding validation still applies.
- [Haiku 4.5 model](https://platform.claude.com/docs/en/models/haiku-4-5/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing), and [deprecation policy](https://platform.claude.com/docs/en/about-claude/model-deprecations). Direct snapshot claude-haiku-4-5-20251001, 200,000-token context, $1 input and $5 output per million tokens, standard mode. The owner must verify availability and rates at activation. No SDK or third-party dependency was introduced.
- [Activation and manual evaluation](runbooks/live-ai-extraction.md). Open verification items are real pinned-model availability for the dedicated workspace, provider billing reconciliation and live grounding quality across unfamiliar synthetic quotations.

## Groq quotation adapter

Reviewed 2026-12-01. Uses direct HTTPS with Node fetch. No SDK dependency was added.

| Official source | Finding |
| --- | --- |
| [Chat Completions API](https://console.groq.com/docs/api-reference#chat-create) and [official TypeScript SDK source](https://raw.githubusercontent.com/groq/groq-typescript/main/src/resources/chat/completions.ts) | POST /openai/v1/chat/completions. max_completion_tokens caps generation and the model context limits input plus output. The SDK identifies length and tool-call finishes separately from stop. |
| [Structured Outputs](https://console.groq.com/docs/structured-outputs) | openai/gpt-oss-120b supports json_schema with strict:false. Best effort can return invalid output or HTTP 400. |
| [Reasoning](https://console.groq.com/docs/reasoning) | low is the lowest supported GPT-OSS effort. The model-specific section documents include_reasoning:false to omit reasoning. |
| [Model](https://console.groq.com/docs/model/openai/gpt-oss-120b) and [model rates](https://console.groq.com/docs/models) | Exact hosted model ID, 131,072 context tokens, and published standard list rates of USD 0.15 input and USD 0.60 output per million tokens. SewRelay caps completion at 2,048 tokens and values successful usage at list rates in its shared ledger. |
| [Errors](https://console.groq.com/docs/errors) and [rate limits](https://console.groq.com/docs/rate-limits) | HTTP 429 denotes rate limiting. It consumes a SewRelay attempt and stops that run. Actual account limits should be checked in the private console. |
| [GroqCloud data controls](https://console.groq.com/docs/your-data), [Services Agreement](https://console.groq.com/docs/legal/services-agreement), [Privacy Policy](https://groq.com/privacy-policy), and [billing FAQ](https://console.groq.com/docs/billing-faqs) | Groq says it collects usage metadata. Inference inputs and outputs are generally not retained, with exceptions for reliability or suspected abuse, ordinarily up to 30 days in the US and longer where legally required. The data page says all customers can enable Zero Data Retention. The agreement bars training or fine-tuning on inference inputs and outputs unless the customer explicitly grants permission or instructs it. Billing documents Free as distinct from pay-as-you-go Developer. The reviewed sources did not identify a separate free-tier inference training rule. |

The account's actual Free tier, Data Controls, and applicable terms were not independently inspected. Real quotation processing is outside this evaluation. The owner must confirm the applicable terms, organization controls and permission to disclose the intended data before using any real quotation. If that review fails, keep Groq synthetic-only. Live compatibility and quality of the hosted model ID remain pending the synthetic evaluation.

## OpenAI Task 3b quotation adapter

Reviewed 2026-12-01. Direct HTTPS with Node fetch. The [OpenAI Node SDK source](https://raw.githubusercontent.com/openai/openai-node/main/src/resources/chat/completions/completions.ts) was consulted for request and response types. No SDK dependency was added.

- [GPT-5 nano](https://developers.openai.com/api/docs/models/gpt-5-nano) documents the pinned gpt-5-nano-2025-08-07 snapshot, strict Structured Outputs capability and 400,000-token context. Standard pricing per million tokens is USD 0.05 input, USD 0.005 cached input and USD 0.40 output. [Deprecation schedule](https://developers.openai.com/api/docs/deprecations) lists December 11, 2026 shutdown. Project-level access and live behavior are unresolved.
- [Chat Completions API](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) documents store, standard service_tier default, max_completion_tokens and JSON Schema format. [GPT-5 release notes](https://developers.openai.com/api/docs/changelog?mw_entry=2026-09-29-99a06ddef837dc53) document minimal reasoning effort. [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) describes strict schemas, required fields, closed objects, reusable definitions and refusal handling.
- [Data controls](https://developers.openai.com/api/docs/guides/your-data) documents API training opt-in, abuse monitoring retention, approval requirements for Zero Data Retention, and endpoint-specific application-state rules. Setting store:false does not imply zero abuse-monitoring retention.

### GPT-6 Luna model replacement

Reviewed 2026-12-01. The [deprecation schedule](https://developers.openai.com/api/docs/deprecations) recommends gpt-6-luna for GPT-5 nano. The [Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna) documents Chat Completions, Structured Outputs, reasoning effort none, a 1,050,000-token context window and only the undated gpt-6-luna identifier. It excludes Free and lists Build, Launch and Grow. Verify the dedicated project's model permissions before dispatch. [Project access documentation](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

Standard rates per million tokens are USD 0.10 input, USD 0.01 cache reads, USD 0.125 cache writes and USD 0.50 output. The model page documents doubled input and cache rates and 1.5x output beyond 272K input, plus a possible 10% regional premium. The [Chat Completions reference](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) documents developer messages, store:false, strict JSON Schema, max_completion_tokens and cache-write usage. Live project access and response model identity remain unverified.

## M1 provisioning authorization scope

Reviewed December 2, 2026 WAT. Altana SDK 1.2.0 build dd711278a72bc233ae3590c215224c769d960349 expands canonical Celo provisioning to Celo and Ethereum. The matching Porto 0.2.37 unsigned prepare schema separates the request chain from the authorization tuple. The actual relay responses returned EIP-7702 chain ID zero on both legs. Viem 2.48.11 matched both digests from the decoded public tuples and their nonces matched pinned chain reads. A supported chain-bound preparation route and independently verified execution-digest chain binding remain unresolved. [Chain scope findings and pinned source paths](evidence/m1/provisioning-chain-scope.md) · [Altana wallet API](https://docs.altana.network/sdk/create-wallet) · [Porto package](https://registry.npmjs.org/porto/-/porto-0.2.37.tgz) · [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702)

R0 checkpoint verification on December 2, 2026 WAT used the official Celo network deployment references, the pinned public agent card, viem 2.48.11 and the installed Ox ERC-8021 Schema 0 encoder. The tagged direct call returned a read-only estimate of 0.05072425362 CELO. Fee-oracle and operator-fee reads were zero at the same block. The recorded 0.09 CELO execution ceiling is conditional on a refreshed owner review, the unchanged 0.1 CELO all-in cap and separate approval. Organizer credit remains unverified. [Checkpoint approval packet](evidence/m1/step-0/r0-checkpoint.md) · [Raw public evidence and unsigned payload](evidence/m1/step-0/r0-checkpoint-unsigned.json) · [ERC-8004](https://ercs.ethereum.org/ERCS/erc-8004) · [Celo attribution guide](https://github.com/celo-org/attribution-tags/blob/main/BUILDERS.md)

- December 3, 2026 WAT, proposed OpenAI controlled retest. [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) confirms Chat Completions, structured outputs, none reasoning, standard token rates and no free-tier access. [Chat Completions](https://developers.openai.com/api/reference/resources/chat) and [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) describe supported request fields and response handling. [Data controls](https://developers.openai.com/api/docs/guides/your-data) describes default abuse monitoring and storage controls. No API access or project billing status was checked.

### Textile D4 preview authentication (2026-12-04)

- [RFQ endpoints](https://docs.textilecredit.com/api/v2/rfq.html) documents `POST /v2/rfq/preview`, its non-reserving behavior and the `preview` and `no_quote` statuses.
- [Authentication](https://docs.textilecredit.com/api/v2/authentication.html) documents bearer credentials and confirms the preview requires no wallet proof.
- [Errors and limits](https://docs.textilecredit.com/api/v2/errors.html) documents `401 unauthorized`, `X-Request-Id` and the rate-limit headers. D4 omits IDs outside its conservative allowlist. Live results remain pending the owner-present check.

- D4 status probe correction (2026-12-04). [RFQ status](https://docs.textilecredit.com/api/v2/rfq.html#read-the-status), [authentication scopes](https://docs.textilecredit.com/api/v2/authentication.html#scopes) and [errors](https://docs.textilecredit.com/api/v2/errors.html) document the read-only status route, trades:read scope and expected error codes. The fixed RFQ identifier is synthetic and was never created by SewRelay.

- Textile D5 keyless source review (2026-12-04). [Proof of control](https://docs.textilecredit.com/api/v2/authentication.html#proof-of-control) documents ProofOfFunds v2, the keyless takerProof envelope and per-RFQ claim tokens. [RFQ](https://docs.textilecredit.com/api/v2/rfq.html) documents the settlement reactor and partner-key attribution option. This does not establish acceptance of locally suffixed keyless Celo calldata. That compatibility must remain fail-closed pending evidence from the pinned deployed route.

- Textile D7 (2026-12-04). [Authentication](https://docs.textilecredit.com/api/v2/authentication.html#proof-of-control), [RFQ](https://docs.textilecredit.com/api/v2/rfq.html), and [errors](https://docs.textilecredit.com/api/v2/errors.html) document the caller-bound keyless proof, claim token, request timeout and status contract. [Celo transaction fees](https://docs.celo.org/operate/specification/transaction-fees) documents zero configured L1/operator fee components. [ERC-8021](https://eips.ethereum.org/EIPS/eip-8021) describes the trailing calldata suffix. See docs/evidence/textile-d7-reactor-attribution.md for two corroborated public-chain examples and reproduction.

### D10 injected wallet discovery (2026-12-04)

- [Rabby integration](https://rabby.io/docs/integrating-rabby-wallet) documents the Rabby reverse-DNS identifier io.rabby and the EIP-6963 announce/request events.
- [EIP-6963](https://eips.ethereum.org/EIPS/eip-6963) specifies provider name, rdns, and a UUIDv4 scoped to the provider session. Announced metadata is self-asserted. The helper displays metadata as text and does not load announced icons.
- [EIP-1193](https://eips.ethereum.org/EIPS/eip-1193) documents the request method and the accountsChanged, chainChanged, and disconnect events. D10 uses these events to invalidate its in-memory selection.

## Hosted owner wallet connection (UI-012)

- [Celo network information](https://docs.celo.org/learn/network/overview) identifies Celo Mainnet as chain 42220. [Celo wallet guide](https://docs.celo.org/learn/wallets) describes compatible wallets.
- [EIP-1193](https://eips.ethereum.org/EIPS/eip-1193) defines the injected provider interface and its account, chain, and disconnect events. [EIP-1102](https://eips.ethereum.org/EIPS/eip-1102) describes requesting account access. [EIP-3326](https://eips.ethereum.org/EIPS/eip-3326) defines the optional network-switch request.
- The owner header uses the injected provider without a wallet SDK. Fixture checks cover the connection lifecycle. Extension compatibility remains to be checked in an owner-operated browser. The connection grants no application authority or payment capability.
