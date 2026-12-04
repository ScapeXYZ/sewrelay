# OpenAI B4 synthetic acceptance

On December 4, 2026 at 18:35 UTC, the isolated B4 evaluation completed its one authorized OpenAI attempt on a synthetic Nigerian quotation. The implementation was pinned to `95baa49d75d597c5713f24ad0c3d5744c6a5e111` and the precommitted answer key to `b409d36aa30feddbdbaf1c8baa41f8f8a109c184`.

| Check | Recorded outcome |
| --- | --- |
| Provider and contract | OpenAI `gpt-6-luna`, `quotation_text_v1` |
| Dispatch | One attempt, HTTP 200, no retries |
| Response validation | Schema valid, accepted, no prompt-injection flag |
| Grounding and persistence | Six of six claims matched the answer key's exact source text, UTF-16 spans and normalized values. The isolated database retained six accepted grounding fields. |
| Owner review | Suggested result remains current for the bound order and quote revisions. The prepared input hash, prompt, masking version and decision binding match. No owner field review was recorded at verification time. |
| Usage and ledger | 244 input tokens, 65 output tokens, zero cache-write tokens. The $0.292130 reservation settled at $0.000063 in the local ledger. The owner's separate dashboard entry was $0.000000. |
| Replay protection | The completed-run guard refused a subsequent invocation before consent or dispatch. Only one run and one reservation were recorded for B4. |

This records one synthetic live acceptance pending independent evidence verification. It does not establish broader evaluation acceptance or activate live extraction in production. Suggestions remain subject to owner review and confer no financial authorization. The original local reports remain private.
