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

## Fetch history

- The first Loops fetch timed out during scaffold initialization on 2026-11-27. A later review that day retrieved the page. The fetch failures for Agent Vault, Celo x402 and buy remain recorded above.

## Open technical questions

- Which current Textile FX and Altana releases support the intended workflow on Celo mainnet?
- Can Altana enforce the intended spend boundaries while SewRelay keeps keys and arbitrary calldata outside the agent?
- How should approved transactions apply ERC-8021 attribution exactly once, and which supported ERC-8004 registration path meets the hackathon requirements?
- What does Loops display for this repository's association and attribution?
