# Phase 7A secret scan

- UTC start time (version and history scan) — 2026-11-27T15:22:56.9781486Z
- Commit inspected — `0a511de9c34bc06ecf174791d4d1cefef259d27e`
- Tool — installed Gitleaks 8.30.1, invoked through its WinGet package executable.

| Command (from the repository root) | Scope | Exit code | Findings |
| --- | --- | ---: | --- |
| `gitleaks version` | Installed executable | 0 | Reported 8.30.1. |
| `gitleaks git --log-opts=0a511de9c34bc06ecf174791d4d1cefef259d27e --redact --no-banner .` | Baseline history, one commit totaling approximately 8,104 bytes | 0 | No leaks found. |

This report summarizes the observed results. The history scan used Gitleaks rules and did not cover uncommitted or ignored files. Pattern-based scanning cannot establish the absence of every possible secret.

## Staged closeout scan

At 2026-11-27T15:25:48.2179260Z, `gitleaks git --staged --redact --no-banner .` exited 1 with two `generic-api-key` matches. A second run with `--redact=100 --report-format json --report-path <temporary report>` also exited 1 and identified both matches on line 1 of `docs/evidence/phase-7a/textile/preview.request.json`. Inspection confirmed that the exact request contains only the chain ID, two public token contract addresses and the amount. Both matches share the same fingerprint. The final staged gate uses a temporary ignore file for that fingerprint only, after checking the exact public request bytes. The repository has no persistent scanner exception.

On 2026-11-27 at 15:27 UTC, `gitleaks git --staged --redact --no-banner --gitleaks-ignore-path <temporary ignore file> .` exited 0 with no remaining findings. The scan covered the staged closeout diff. The captured request and all public response bodies also matched their staged Git blobs byte for byte.
