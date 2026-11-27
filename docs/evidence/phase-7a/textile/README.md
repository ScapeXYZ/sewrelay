# Textile FX preview on Celo mainnet

**PASS.** Both the Loops event page and the Textile address book list the verified USD₮ and cNGN addresses. Forno returned chain ID `0xa4ec` (42220), nonempty code at both addresses and six decimals for both tokens. The five RPC calls and two Textile API calls all returned HTTP 200 with curl exit code 0.

| Check | Observation | Original response |
| --- | --- | --- |
| Chain ID | 42220 | [JSON](chain.response.json) |
| USD₮ code | 2,227 bytes at `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | [JSON](usdt-code.response.json) |
| cNGN code | 2,196 bytes at `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f` | [JSON](cngn-code.response.json) |
| USD₮ decimals | 6 | [JSON](usdt-decimals.response.json) |
| cNGN decimals | 6 | [JSON](cngn-decimals.response.json) |
| Textile health | `ok`, venue `engine` | [JSON](health.response.json) |
| Textile preview | `preview` | [JSON](preview.response.json) |

The [exact request](preview.request.json) used `2 × 10^6 = 2000000` atomic units. See the [HTTP status, curl exit code and request start time in UTC](preview.meta.json) and the corresponding metadata for the other requests. The response files contain the original public bodies. No taker address, proof of control, signature or API key was sent.

| Response field | Raw value | Converted value |
| --- | ---: | ---: |
| `sellAmount` | 2000000 | 2 USD₮ |
| `takerPays` | 2000000 | 2 USD₮ |
| `buyAmount` | 2881938028 | 2881.938028 cNGN |
| `feeAmount` | 399 | 0.000399 USD₮, included in the sell amount |
| `availableSellAmount` | 145100154594 | 145100.154594 USD₮ |
| `rateRay` | 693839000204899617640216 | Raw API rate field |

The indicative effective rate including the fee was **1440.969014 cNGN per USD₮**, calculated as `buyAmount / takerPays` after decimal conversion. The preview reflected published maker levels at the time of the request. Liquidity was unreserved. No firm quote was requested and no transaction was settled.

Sources: [Loops event](https://www.loops.house/agents-open-for-business), [Textile address book](https://fx-docs.textilecredit.com/protocol/address-book), [RFQ schema](https://fx-docs.textilecredit.com/api/v2/rfq.html), [authentication](https://fx-docs.textilecredit.com/api/v2/authentication.html), and [Celo Forno](https://docs.celo.org/build/tools/nodes/forno).
