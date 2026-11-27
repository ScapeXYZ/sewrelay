# Source register

The review date records when each URL was checked. A reviewed landing page supports only the claim in its row. SDK versions and SewRelay compatibility remain unverified unless explicitly recorded.

| URL | Review date (UTC) | Version | Supported claim | Status |
| --- | --- | --- | --- | --- |
| https://www.loops.house/agents-open-for-business | 2026-11-27 | — | — | Fetch timed out. Rules and repository association unverified. |
| https://github.com/celo-org/attribution-tags | 2026-11-27 | ERC-8021 | Celo publishes a builder-code attribution SDK. | Repository overview reviewed. SDK source and release not reviewed. |
| https://fx-docs.textilecredit.com/ | 2026-11-27 | API v2 (RFQ and Ramp) | Textile documents an onchain FX rail for stablecoins. | Overview reviewed. SewRelay compatibility unverified. |
| https://docs.altana.network/ | 2026-11-27 | — | Altana lists smart agentic wallet, session, ERC-8004 and attribution documentation. | Welcome page reviewed. SDK source and SewRelay compatibility unverified. |
| https://docs.celo.org/ | 2026-11-27 | — | Celo publishes network and transaction documentation. | Landing page reviewed. |
| https://docs.agentvault.io/ | 2026-11-27 | — | — | Unread. URL could not be fetched. |
| https://docs.self.xyz/ | 2026-11-27 | — | Self publishes documentation for human and agent identity verification. | Landing page reviewed. |
| https://x402.celo.org/ | 2026-11-27 | — | — | Unread. The page returned no readable content. |
| https://usebuy.ai/ | 2026-11-27 | — | — | Unread. URL could not be fetched. |

## Open technical questions

- Which current Textile FX and Altana releases support the intended workflow on Celo mainnet?
- Can Altana enforce the intended spend boundaries while SewRelay keeps keys and arbitrary calldata outside the agent?
- How should approved transactions apply ERC-8021 attribution exactly once, and which supported ERC-8004 registration path meets the hackathon requirements?
- What does Loops display for this repository's association and attribution?
