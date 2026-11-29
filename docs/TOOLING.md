# Project tooling

Claude controls tool scope and phase approval. ChatGPT independently verifies evidence. Codex implements the authorized changes.

| Tool | Permanent workflow |
| --- | --- |
| GitHub | ChatGPT uses read-only access for independent verification of commits and evidence. |
| Superpowers | Use test-first regression work and systematic debugging. Capture actual red and green results. Label retrospective replays explicitly. |
| Figma | Verify against Claude's approved design at 360, 768 and 1280 px. Code remains the source of truth. Design exploration and scope expansion are outside this workflow. |
| Descript | Unneeded under the current video ruling. |
| MagicPath, Vercel, Supabase | Unapproved. Vercel is a possible hosting option for Claude's checkpoint. Hosting remains undecided. |

Plugins must never receive keys, seed phrases, claim tokens or real pilot data. Publishing, deployment and submission require explicit Claude approval.

## Evidence provenance

| Evidence | Tool or methodology |
| --- | --- |
| Independent source review of migration 009, provider, service and tests | ChatGPT read-only GitHub verification, as reported in the closeout authorization. |
| [Extraction red/green replay](PHASE-8A-2A.md#retrospective-redgreen-regression-replay) | Superpowers methodology applied directly with Git worktrees, Node's test runner and disposable PostgreSQL databases. The Superpowers plugin was unavailable. |
| [Closeout acceptance checks](PHASE-8A-2A.md#retrospective-redgreen-regression-replay) | Local npm, Node, PostgreSQL, Git and Gitleaks verification. |
| [Existing UI screenshots and measurements](UI-FOUNDATION.md) | Local Chrome against the production build. No Figma verification ran in this closeout. |
| [Tracker](IMPLEMENTATION-TRACKER.md) and [mainnet sequence](PHASE-7B-PLAN.md#future-execution-sequence) | Claude's supplied ruling, recorded as documentation. |
