# T00 read-only dry run

**Read-only checks PASS. T00 execution remains LOCKED and untested.** This dry run used public Celo Forno and a credential-free Textile preview on 2026-11-28. The existing external Altana checkout was clean on staging at `dd711278a72bc233ae3590c215224c769d960349`. Read its wallet manifest and Celo configuration only. The manifest identifies `@altananetwork/sdk@1.2.0` with Porto 0.2.37 and the Celo export selects 42220. The SDK was neither installed nor executed.

| Check | Result |
| --- | --- |
| Celo chain and pinned read block | `0xa4ec` (42220), block `0x5011737` |
| USD₮ `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | 2,227 code bytes and six decimals |
| cNGN `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f` | 2,196 code bytes and six decimals |
| Textile v2 indicative preview | HTTP 200, status `preview`, 2 USD₮ gross, 2,878.536087 cNGN indicative, fee 0.000399 USD₮, available sell depth 146,595.547504 USD₮ |

The [dated raw records](responses.json) include the exact public requests, original responses and transport exit codes. All seven returned HTTP 200 and curl exit 0. The preview included no taker, proof or API key. It did not reserve liquidity, issue a firm order or settle. [Pinned SDK](https://github.com/altananetwork/altana-sdk/tree/dd711278a72bc233ae3590c215224c769d960349) · [Textile RFQ](https://fx-docs.textilecredit.com/api/v2/rfq.html) · [Textile address book](https://fx-docs.textilecredit.com/protocol/address-book) · [Gated runbook](../../../runbooks/7B-T00.md)
