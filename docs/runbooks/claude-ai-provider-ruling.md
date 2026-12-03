# Claude’s SewRelay AI provider ruling

Recorded 2026-12-01 from the owner-supplied official ruling and execution instruction.

- Retain the Anthropic adapter from 0e1cc0e and preserve its 309-check baseline. Claude accepted it on report. Both live providers default to disabled.
- Task 3 authorizes Groq openai/gpt-oss-120b as the primary free provider. Use best-effort structured output with strict:false. SewRelay's strict validator and source grounding control acceptance. Unusable results fall back to manual entry.
- Use one provider interface with exact request-body allowlist spies. Only prepared text, fixed instructions, the schema and documented fixed parameters are allowed. Select the lowest supported reasoning effort, supply no tools and persist no reasoning text. Keep only validated structured results and permitted metadata.
- Store provider-specific consent and run identity. Tell the owner which third party receives the masked text. Consent for one provider does not authorize another. Judge accounts must be denied live dispatch on the server.
- Preserve the daily cap, durable ledger, kill switch, maximum two attempts and manual fallback. A 429 consumes an attempt and ends the run. Switching providers requires an explicit choice and consent.
- Use separate keys in the private server environment or Render secret store. Rotate after the hackathon. Keys must stay out of code, tests, fixtures, chats and logs. AI has no money or wallet authority.
- Review current data terms before disclosing any real owner data. Record what the Groq free-tier terms say about retention and training. Restrict Groq to synthetic data if disclosure is barred.
- Run the unchanged 35-case synthetic evaluation first. Record every case and the model ID and date in docs/evidence/ai-eval/groq-<date>.md. Require zero accepted ungrounded values, zero injection effects, rejection of masked-token claims and approximately 80% correct expected grounded fields. Misses must end in manual fallback. Report schema-validity rate and all failures. Escalate a failed acceptance bar or any out-of-allowlist request.
- OpenAI is deferred. It may be considered after Groq passes and only if time remains before December 3 noon. It would require a separate explicit owner action, a dedicated project key, verified auto-recharge off and spending controls, existing credit only, a USD 2.00 ledger cap, and a documented low-cost model with strict structured output. It cannot serve as an automatic backup.
- No new purchases, paid enablement by code, deployment, VPS changes, wallet operations or changes to the frontend review and Altana streams. T00, T01 and M2 remain locked. No independent pilot was secured.
- Target Groq implementation and evaluation by December 2 evening without delaying hosting or the December 3 freeze. If the target slips, ship fixtures-first with both live adapters present and disabled.
- Task 3 requires test-first red evidence, official API documentation, offline fixtures and independent verification. The current execution instruction stops Codex before live API execution. The owner privately activates and runs synthetic evaluation. The dedicated key is already in the owner's separate PowerShell session and that session is outside Codex's access.

See the [source register](../SOURCES.md#groq-quotation-adapter) and [Groq runbook](groq-extraction.md).
