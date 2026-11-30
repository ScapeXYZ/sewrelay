# Presentation and submission preparation

Baseline `cf4888b84428ff8a100e79e3bffa0eff42a3a6ee`. Verified November 30, 2026.

No independent pilot was secured. The public pages show the local workflow and the current evidence and identity status. Financial execution and external model processing remain disabled.

## Test-first evidence

The named tests were written and run before changing public route behavior or implementing the guard. This is an incremental test-first sequence. Prior extraction work and its verification history are unchanged.

| Command and test | Baseline observation | Corrected observation |
| --- | --- | --- |
| `node --test test/presentation-http.mjs`, `public presentation renders without an owner session or database` | Exit 1, 0 passed and 5 failed including the parent. `/` returned 307 and `/evidence` and `/agent` returned 404, all expected 200. `/orders` returned 404, expected a sign-in redirect. | Exit 0, all 5 passed. Each public route returned 200 with the required status copy and navigation. Anonymous `/orders` redirects to sign-in. If the shared loading boundary has already streamed, the response carries the framework redirect marker without rendering saved orders. |
| `node --test test/presentation-guard.test.mjs`, `presentation build guard rejects prohibited public copy and leaves historical evidence and security tests alone` | Exit 1, 0 passed and 1 failed. The new guard entry point was missing (`MODULE_NOT_FOUND`). | Exit 0, 1 passed. A synthetic uppercase phrase with extra whitespace blocked the public copy. The same phrase in historical evidence and test fixtures did not block the clean control. |

The existing production HTTP origin test still checks sign-in and sign-out. It now uses the moved workspace route and asserts successful sign-in redirects to `/orders`. All existing PostgreSQL and offline tests remain in place.

## Acceptance results

| Command | Observed result |
| --- | --- |
| `npm test` | Exit 0, 117 passed, 0 failed, 0 skipped. |
| `npm run build` | Exit 0. Next.js 16.4.6 prerendered `/`, `/evidence`, `/agent`. `/orders` remains dynamic. |
| `npm run test:presentation` | Exit 0, 5 passed, 0 failed, 0 skipped. |
| `powershell.exe -NoProfile -File C:\dev\sewrelay-tools\rerun-postgres.ps1` | Exit 0. Both database roles authenticated. The script ran `npm run test:db` against PostgreSQL 16.16. 174 passed, 0 failed, 0 skipped. |
| `npm run guard` | Exit 0 during verification. 170 lockfile entries, installed dependency tree and 21 origin mutation checks. |
| `npm run guard:presentation` | Exit 0, seven public copy files checked during the build. |
| `npm run typecheck`, `npm run lint` | Both exit 0. |
| `npm audit --registry=https://registry.npmjs.org` | Exit 0 after retrying the official endpoint outside the sandbox. Zero known vulnerabilities returned. |
| `git diff --check`, `git diff --cached --check` | Both exit 0. |
| `gitleaks git --staged --redact` | Exit 0, no leaks found in the staged changes. |

The three suites counted 296 checks in total, including the 290 baseline tests. The presentation command runs against the built loopback app. The PostgreSQL suite uses the existing disposable data directory and its migrated database. The persistent runtime lives at `C:\dev\sewrelay-tools\postgresql`; database data and private credential files remain in the dedicated scratch cluster under `%LOCALAPPDATA%\Temp`. Both are outside the repository. Staged changes were inspected and scanned. The working tree contains no tracked database credential files.

## Runtime visual evidence

Chrome 157 captured production pages from loopback. The public screens contain no user records. Across the nine captures, the minimum observed visible interactive target height was 44 CSS px. Content did not overflow horizontally. Tab moved to the visible skip link with a 3 px outline. Computed design tokens and resource timings are recorded in the [Chrome checks](evidence/presentation/chrome-checks.json).

| Page | 360 px | 768 px | 1280 px |
| --- | --- | --- | --- |
| Landing | [360](evidence/presentation/landing-360.png) | [768](evidence/presentation/landing-768.png) | [1280](evidence/presentation/landing-1280.png) |
| Evidence | [360](evidence/presentation/evidence-360.png) | [768](evidence/presentation/evidence-768.png) | [1280](evidence/presentation/evidence-1280.png) |
| Agent | [360](evidence/presentation/agent-360.png) | [768](evidence/presentation/agent-768.png) | [1280](evidence/presentation/agent-1280.png) |

Lighthouse 13.6.0 ran on the landing page using mobile emulation at **360 × 800 CSS px**, device pixel ratio **2**, Android mobile network user agent and simulated throttling. It reported **98 performance**, **100 accessibility** and **96 best practices**. Its `resource-summary` script category counted **7 requests and 141,833 bytes transferred** (141.8 decimal KB). This is the reported external JavaScript transfer for the audited initial page load. Inline boot data travels in the HTML response. Chrome's separate cold-cache Resource Timing capture measured 141,089 bytes for external JavaScript resources using the sum of `transferSize`. Both are local measurements. The best-practices audit observed a missing favicon request. [Lighthouse measurement and audit IDs](evidence/presentation/lighthouse-mobile.json)

## Provenance and open items

- The presentation regressions used the project’s test-first methodology with local Node, Next.js and PostgreSQL. The Superpowers plugin did not run. The in-app browser reported no available browsers, so the visual evidence used installed Chrome via its DevTools protocol and Lighthouse. No Figma review ran. The recorded ChatGPT GitHub verification applies to the previous accepted phase. [Tooling](TOOLING.md)
- The initial guard and review record used provisional wording. The closeout below records Claude’s exact requirements. Outreach counts and submission form fields remain pending. External research provides context only. [Submission draft](SUBMISSION.md)

## Closeout verification

Baseline `56ff6a596197dd6faa991ad56ed877717d08b79a`. The original screenshots and mobile Lighthouse measurements remain the historical presentation evidence. The layouts and extraction workflow were outside the closeout scope.

The build guard scans the three public route sources, public shell, branding, README and submission draft. It rejects the exact list `autonomous`, `live payments`, `savings` and `customers` at word boundaries, with Unicode compatibility, case and spacing normalization. Dash separators are treated as spaces. Historical evidence, verification reports and test fixtures are outside that scope. The existing synthetic control confirms that the same content in those excluded paths leaves the build guard green.

The exact pilot status is shared by the public landing and evidence pages and repeated in README. The tracker keeps Claude’s 65% total and corrected allocation. Submission-facing copy records the Altana checkpoint, optional Textile work and conditional R0 fallback. The [owner review record](OWNER-VISUAL-REVIEW.md) contains Claude’s six items and the attestation for the owner to complete. It remains unsigned.

### Test-first results

Before implementing the corrections, `node --test test/presentation-guard.test.mjs test/presentation-http.mjs` exited 1 with **4 passed and 8 failed**. All four new term tests reported `expected rejection` for the exact lowercase terms. The outside-list control failed because the old guard rejected `production ready`. The evidence response omitted the exact pilot status, and the new favicon test returned 404 instead of 200. Those two HTTP failures caused the parent to fail. The historical exclusion control and the landing, agent and anonymous workspace assertions already passed.

After implementation, all four exact word and phrase tests passed their lowercase, uppercase and initial-capital variants. The outside-list control and historical exclusion control passed. Production HTTP served the exact status on both required pages and returned a nonempty image at `/favicon.ico`. The icon uses the existing Source Sans 3 brand type and approved primary and surface colors. The previous Lighthouse favicon failure remains documented as an observation of the earlier build.

| Command | Closeout result |
| --- | --- |
| `npm test` | Exit 0, 122 passed. |
| `npm run test:presentation` | Exit 0, 6 passed. |
| `npm run test:db` through the persistent PostgreSQL rerun script | Exit 0, 174 passed on PostgreSQL 16.16. |
| Production build, typecheck and lint | Exit 0. |
| Dependency, origin and presentation guards | Exit 0. Checked 170 lockfile entries and the installed tree, 21 mutation checks and seven public copy files. |
| Official registry npm audit | Exit 0, zero known vulnerabilities returned. |
| Git worktree and staged diff checks | Exit 0. |
| Gitleaks 8.30.1 staged scan | Exit 0, no findings. |

All 296 baseline checks were retained. The closeout added five offline checks and one production HTTP check for a total of 302. No tests were skipped.
