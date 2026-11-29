# Project tooling

Claude controls tool scope and phase approval. ChatGPT independently verifies evidence. Codex implements the authorized changes.

| Tool | Permanent workflow |
| --- | --- |
| GitHub | Keep the repository, reviewable commits and sanitized verification evidence as the project record. Verify the branch, baseline and working tree before implementing. |
| Superpowers | Use for scoped planning, implementation review and verification within the approved phase. |
| Figma | Use for design exploration and review against the approved design system before implementing new interface patterns. |
| Descript | Use to edit genuine screen recordings and demo narration. Label synthetic demonstrations and preserve the honest pilot status. |
| MagicPath, Vercel, Supabase | Require explicit Claude approval before project use. Any deployment, hosting or hosted persistence also requires the applicable phase authorization. |

Keep credentials and private pilot material outside tool prompts, artifacts and repository history. Tool availability does not change project gates.
