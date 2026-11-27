# ERC-8004 registry and Textile RFQ source checks

Reviewed 2026-11-27. The official Celo Identity Registry address on mainnet is `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`. The selected nonpayable overload is `register(string agentURI) returns (uint256 agentId)`. A successful mined registration emits `Registered(uint256 indexed agentId, string agentURI, address indexed owner)`. The current guide and upstream repository describe the registrant as the initial NFT owner and agent wallet. Identity and wallet ownership architecture for SewRelay remains undecided. The canonical spec permits overloads and the registry is upgradeable. [Celo guide](https://docs.celo.org/build/agents/8004) · [ERC-8004 specification](https://ercs.ethereum.org/ERCS/erc-8004) · [Curated contract sources](https://github.com/erc-8004/erc-8004-contracts)

## Unsigned synthetic simulation

A prior ChatGPT simulation was blocked by a missing ABI-encoding dependency. This workspace already had Foundry `cast` 1.7.1 (build commit `4072e48705af9d93e3c0f6e29e93b5e9a40caed8`). An exploratory Python `Crypto` import failed with exit 1. The installed `cast --version` and `cast calldata 'register(string)' 'https://example.invalid/sewrelay/agent.json'` exited 0, with selector `0xf2c298be`. Only local ABI encoding was used. The synthetic public `from` field was `0x000000000000000000000000000000000000dEaD`, with zero value and the reserved placeholder URI. No account or key was created or used.

| RPC through Celo Forno | Observed result |
| --- | --- |
| `eth_chainId` | `0xa4ec` (42220) |
| `eth_blockNumber` | `0x5007701` (83,916,545) |
| `eth_getCode` at that block | 130 bytes of nonempty registry address code. This check does not establish the implementation bytecode match. |
| `eth_gasPrice` | `0x2f25f0c900` (202,500,000,000 wei per gas). This RPC is a contemporaneous quote with no block parameter. |
| `eth_call` at that block | 32-byte `uint256` return ending in `27b4` (10,164), a simulated value only. |
| `eth_estimateGas` at that block | `0x27d02` (163,074 gas). At the observed gas price this is 0.033022485 CELO, excluding variation and any relay overhead. |

Every curl call exited 0 with HTTP 200 and no JSON-RPC errors. [Raw request/response strings, HTTP status, UTC times and stderr](forno-rpc.json) · [Official Forno endpoint](https://docs.celo.org/build/tools/nodes/forno)

Synthetic simulation **PASS**. No registration was sent, no event or ID was actually minted and the placeholder URI was not hosted. The result does not prove the future Altana wallet's ability, ownership configuration, fees, deployment behavior or attribution when it registers.

## Textile RFQ endpoints

Base URL `https://api.textilecredit.com`. Only official documentation was reviewed for these endpoints.

| Operation | Endpoint | Credential and effect |
| --- | --- | --- |
| Firm request | `POST /v2/rfq/request` | Requires the exact taker, chain, tokens and one amount. The keyless route uses proof of control when required and checks sell-token balance. A successful quote may reserve inventory. The claim token is returned once. |
| Status | `GET /v2/rfq/{id}` | For keyless ownership, send the private `X-Rfq-Claim` header. A scoped partner API key is a documented alternative. Signed order and claim token are not returned again. Reconcile late fills against chain evidence. |
| Submit report | `POST /v2/rfq/{id}/submit` | Same ownership rule. Body carries the actual transaction hash to inform Textile of a broadcast. Reporting does not broadcast. Same-hash reporting is idempotent and a conflicting hash can return 409. |
| Cancel | `POST /v2/rfq/{id}/cancel` | Same ownership rule. Releases inventory when still quoted. Can return 409 after the quote leaves that state, and 404 when ownership is unproven. A release does not invalidate existing signed orders. |

Claim tokens, proofs and API keys are private credentials. Never publish them or copy them into logs, Git or public evidence. A sanitized RFQ identifier alone does not grant access. [RFQ reference](https://fx-docs.textilecredit.com/api/v2/rfq.html) · [Authentication and claim-token rules](https://fx-docs.textilecredit.com/api/v2/authentication.html)
