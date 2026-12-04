# Textile D7 historical attribution evidence

Retrieved December 4, 2026. Blockscout's recent reactor transactions identified candidates. PublicNode and Forno independently returned matching chain IDs, transactions, receipts and canonical block hashes. No live Textile request or simulation was made.

- Chain: Celo mainnet 42220.
- Destination: LimitOrderReactor 0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3.
- Both receipts: 0x1. Both calls are executeBatch with one order and three ERC-20 Transfer events. Both use Schema 0.
- 0x83e73e8cef7ade9beb911f5bdf28f6b13ae47045a4c3f1df780bf9f12c60b5e6. Block 84418501, canonical block hash 0xa9542cb8c46890a45a15dfaeea279af5d5bd5425723b9c5e7bbf5b469b4e051f. Decoded code celo_5fd48c169d70. Input Keccak-256 0x66180c78bdde3648c0f296b67cf29298f92cc65816387e65604749cde28ada0a.
- 0xd53613f2bab819298bff3f1c6bb2acb26030b65f1a52caf35ae1c0d624e391b8. Block 84408888, canonical block hash 0x0167ca964786ee45620034d789b505ce06aded7ecc908e369e37d4e9ca9d5632. Decoded code celo_0c1065e6c683. Input Keccak-256 0xdedfe79eff906a69b0a1187002bd68808d76d1662a1efe1a3bf6dc754f8f8cab.

Reproduce the public reads with `node scripts/textile-g1/verify-reactor-history.mjs` from the checkout with the existing pinned tooling. The verifier strips the SDK-recreated suffix, ABI-decodes and re-encodes the prefix, checks exact recombination, checks canonical receipt and transfer events, and compares both RPC observations. It prints only public hashes and decoded metadata.

These transactions establish that the deployed reactor has accepted a valid trailing ERC-8021 suffix on successful direct calls. Their authentication mode and organizer credit cannot be determined from the chain. Neither example uses the SewRelay tag or belongs to SewRelay.

Sources:
- https://celo.blockscout.com/api/v2/addresses/0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3/transactions
- https://eips.ethereum.org/EIPS/eip-8021
- https://docs.textilecredit.com/protocol/address-book#celo-chain-42220
