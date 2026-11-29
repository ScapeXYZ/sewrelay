# Phase 8A.2b extraction review

Baseline `8f3db41eb6772c3d1be10451225b7344610eda9b`. All demonstration records were synthetic. No independent pilot was secured.

## Owner workflow

- Open **Extraction review** from a saved quotation. The original source appears beside verified suggestions on desktop and above them on mobile. Highlighted text is the exact stored source substring. Accept, edit or reject each field explicitly. Missing or ungrounded suggestions cannot be accepted. Manual edits use the saved currency and UTC dates. **Save reviewed quotation revision** invokes the existing validated revision workflow under the owner order lock. A historical run remains readable after supersession.
- **Privacy review** shows the unresolved count and both owner choices. Keeping a recognized phone requires the existing additional disclosure. The run form binds the exact displayed prepared text and effective decisions through the existing integrity hashes. The provider is the recorded fixture catalog and processes matching text locally. Unmatched text uses manual entry.
- **Supplier clarification draft** shows grounded missing-information guidance. **Copy draft** copies locally. **I sent this** records the owner's acknowledgment. Delivery remains unverified.
- **Extraction consent** describes processing, masking, owner control, future external disclosure and manual entry. The append-only record captures owner, choice, consent version and database timestamp. Local consent enables fixture processing only.

The UI uses the approved tokens and shared components. Supplier and generated text use React text nodes and bounded substring highlighting. URLs and markup in the text remain inert. Server Actions get owner identity from the session. The [owner review service](../server/extraction/owner-review.ts) uses current runs, owner-scoped records and the existing revision validators. [Next.js data security](https://nextjs.org/docs/app/guides/data-security).

## Test-first and acceptance results

The baseline command `node --test --test-name-pattern '^extraction (UI renders|owner workflow)' test/postgres.integration.mjs` exited 1 with two failures. The first implementation run exposed the wrong existing quotation record field name in the revision submission. After using `Quotation record ID`, the production HTTP and real PostgreSQL tests passed.

| Named test | Baseline | Final |
| --- | --- | --- |
| extraction UI renders script-like, Markdown and link-like supplier content as inert text | `404 !== 200` | PASS. Production HTML escaped the script-like and link-like strings, preserved Markdown characters, and returned no source text to the other owner. |
| extraction owner workflow binds consent and review to current runs and validated revisions | `ERR_MODULE_NOT_FOUND` for the owner review service | PASS. Verified consent gating, anonymous and cross-owner denial, explicit review decisions, no automatic promotion, validated save and stale run rejection. |

The origin guard matched 21 production mutations, including all eight new extraction commands. Each new command returned the pinned framework's Origin/Host mismatch diagnostic on the cross-origin request and HTTP 303 for its valid same-origin control. Database snapshots stayed unchanged after rejection. All prior origin checks and the 81 workflow state pairs were retained.

| Acceptance check | Result |
| --- | --- |
| Offline suite | Exit 0, 116 passed and 0 failed. |
| PostgreSQL 16.16 and production HTTP | Exit 0, 160 passed and 0 failed. All 266 baseline tests retained. |
| Dependency and origin guards | Exit 0, 170 lockfile entries and 21 production mutation checks. |
| Typecheck, lint and production build | Exit 0 each. |
| npm audit | Exit 0, zero known vulnerabilities. |
| Git diff checks and staged Gitleaks | Exit 0 each, no whitespace errors or secret findings. |

## Local browser and Figma evidence

Chrome 157.0.8103.51 on the local Next.js 16.4.6 production build. The Browser plugin could not connect, so the checks used installed Chrome and its native DevTools protocol. The screenshots show synthetic records and the [computed tokens](evidence/phase-8a-2b/computed-tokens.json) come from the rendered application.

| Viewport | Review | Privacy | Consent |
| --- | --- | --- | --- |
| 360 px | [Review](evidence/phase-8a-2b/review-360.png) | [Privacy](evidence/phase-8a-2b/privacy-360.png) | [Consent](evidence/phase-8a-2b/consent-360.png) |
| 768 px | [Review](evidence/phase-8a-2b/review-768.png) | [Privacy](evidence/phase-8a-2b/privacy-768.png) | [Consent](evidence/phase-8a-2b/consent-768.png) |
| 1280 px | [Review](evidence/phase-8a-2b/review-1280.png) | [Privacy](evidence/phase-8a-2b/privacy-1280.png) | [Consent](evidence/phase-8a-2b/consent-1280.png) |

No horizontal page overflow or unlabeled controls were found on those views. Measured action targets were at least 44 px tall. Review and privacy stacked at 360 px and used two columns at 768 and 1280 px. Keyboard checks reached the visible skip link, main landmark and review navigation. Chrome showed the validation error when saving without decisions. A browser pointer click successfully copied the draft, and the owner acknowledgment displayed that delivery was unverified. [Validation error](evidence/phase-8a-2b/review-validation-error.png). [Supplier draft](evidence/phase-8a-2b/supplier-draft.png).

Chrome-computed contrast ratios were 15.00:1 for ink on canvas, 15.91:1 for ink on surface, 5.64:1 for muted on canvas, 5.98:1 for muted on surface, 9.63:1 for surface on primary, 5.69:1 for danger on surface, 8.52:1 for primary on success surface, 7.47:1 for warning ink on warning surface, 6.26:1 for accent on surface and 4.19:1 for the control boundary on surface.

Lighthouse 13.6.0 returned **100** for each authenticated desktop view audited, including review, consent, privacy and draft. The CLI used `--only-categories=accessibility --preset=desktop --disable-storage-reset` on the local synthetic Chrome session. It ran from a scratch npm cache with the project dependencies unchanged. The score covers automated audits. [Chrome accessibility scoring](https://developer.chrome.com/docs/lighthouse/accessibility/scoring). [Sanitized audit scores](evidence/phase-8a-2b/lighthouse-accessibility.json).

## Database rerun

Apply migrations **001–016** in order on a fresh disposable PostgreSQL 16 database. For a database at 015, use the private migration connection to apply `psql -X -v ON_ERROR_STOP=1 -f db/migrations/016_extraction_owner_review.sql`. Migration 016 is applied to the isolated verification cluster. Follow the [isolated rerun setup](PHASE-8A-1C.md#independent-postgresql-rerun), build and run `npm run test:db`.

The implemented UI is quotation review. Standalone order fixtures remain a server-side workflow. No live provider, outbound messaging, financial activity, deployment or submission occurred. Mainnet gates remain locked.

## Final acceptance corrections

Baseline `ad22902e8dc78369a3e49c2281f13502203ee1cd`. The [review page](../app/orders/%5Bid%5D/extraction/page.tsx) displays the plain-language reason supplied by the server's fact-derived run status. Superseded runs retain source text, stored outputs and review decisions, with revision, privacy and draft-acknowledgment mutations unavailable.

The [owner review service](../server/extraction/owner-review.ts) uses the existing supplier-input injection check. Blocked supplier text offers manual entry without fixture controls. Possible-injection model warnings use the stored claim outcome. Rejected claim reasons, permitted redacted claim text and sanitized attempt outputs are rendered as plain text. The browser does not recalculate grounding, masking or run status. Empty consent, source and draft states describe the next action. Missing or stale privacy evidence offers a link to the current quotation and the manual entry option. Unexpected route errors offer retry or return to Orders. No migration was needed. The disposable database setup still applies migrations 001–016.

### Closeout red and green evidence

`node --test --test-name-pattern '^extraction (closeout|production review)' test/postgres.integration.mjs` returned `tests 5, pass 0, fail 5` (exit 1) on the baseline and `tests 5, pass 5, fail 0` (exit 0) on the corrected production build. The count includes the parent test and its three subtests.

| Exact regression | Baseline observation | Final result |
| --- | --- | --- |
| extraction history explains quotation supersession and disables mutations | The newer-quotation reason was absent. | PASS. The reason and original source appear without mutation controls. |
| extraction warning uses supplier block and persisted possible-injection evidence | The supplier warning was absent. | PASS. Blocked supplier text has no processing controls. The model warning and stored reason appear. |
| extraction review, privacy, consent and supplier draft empty or error states offer next actions | The unavailable privacy state had no recovery message. | PASS. Missing pasted source, unavailable privacy evidence, consent choices and the empty draft show next actions. |
| extraction production review escapes persisted model output and rejected claim text without links | The escaped persisted model text was absent. | PASS. Script-like, HTML-like, Markdown and URL text stayed inert. The other owner received no model or claim text. |

The initial production build rejected a server-only workspace import from the client error boundary. The final boundary uses shared client-compatible components. The final typecheck, lint and production build exited 0.

| Acceptance check | Observed result |
| --- | --- |
| Offline suite | Exit 0, 116 passed and 0 failed. |
| PostgreSQL 16.16 and production HTTP | Exit 0, 165 passed and 0 failed. All 276 baseline tests retained. |
| Origin and dependency guards | Exit 0 each. All 21 origin cases retained and 170 lockfile entries checked. |
| npm audit | Exit 0, zero known vulnerabilities. |
| Git diff checks and Gitleaks | Exit 0 each, no whitespace errors or secret findings. |

### Closeout browser evidence

Installed Chrome 157.0.8103.51 checked seven authenticated views of the local Next.js 16.4.6 production build at 360, 768 and 1280 px. The in-app Browser had no connection. The checks used Chrome's native DevTools protocol. The screen fixtures are synthetic. [Responsive observations](evidence/phase-8a-2b-closeout/responsive-checks.json).

| Viewport | Superseded run | Model warning | Privacy recovery |
| --- | --- | --- | --- |
| 360 px | [History](evidence/phase-8a-2b-closeout/history-360.png) | [Model warning](evidence/phase-8a-2b-closeout/model-warning-360.png) | [Privacy recovery](evidence/phase-8a-2b-closeout/privacy-unavailable-360.png) |
| 768 px | [History](evidence/phase-8a-2b-closeout/history-768.png) | [Model warning](evidence/phase-8a-2b-closeout/model-warning-768.png) | [Privacy recovery](evidence/phase-8a-2b-closeout/privacy-unavailable-768.png) |
| 1280 px | [History](evidence/phase-8a-2b-closeout/history-1280.png) | [Model warning](evidence/phase-8a-2b-closeout/model-warning-1280.png) | [Privacy recovery](evidence/phase-8a-2b-closeout/privacy-unavailable-1280.png) |

[Supplier block](evidence/phase-8a-2b-closeout/supplier-warning-1280.png), [no pasted source](evidence/phase-8a-2b-closeout/empty-1280.png), [unrecorded consent](evidence/phase-8a-2b-closeout/consent-1280.png), [rejected claim evidence](evidence/phase-8a-2b-closeout/rejected-claim.png) and [supplier draft](evidence/phase-8a-2b-closeout/supplier-draft.png).

The keyboard walkthrough used the visible skip link, reached the main landmark and moved to the review link with a visible outline. No horizontal overflow or unlabeled fields was observed in the 21 viewport checks. Chrome measured the same contrast ratios listed in the initial browser verification above.

Lighthouse 13.6.0 accessibility scored **100** on all seven authenticated desktop views in the final build. The audited states were superseded history, model warning, supplier warning, unavailable privacy evidence, consent, draft and no pasted source. The browser initially stepped through the streamed loading fallback. Waiting for the actual page to settle let the keyboard pass exercise the intended landmark and links. [Sanitized Lighthouse results](evidence/phase-8a-2b-closeout/lighthouse-accessibility.json).

The final build includes the resulting wording correction. For a claim in a failed attempt, the message says the attempt did not verify the claim. It does not infer an individual source mismatch.

## Independent acceptance evidence

Baseline `29e2ad62e47a3adf5aa636d2b36d0a1a6a41b22d`. The new production checks ran before any application changes. They all passed, so this increment changes tests and evidence only. The fixture corpus, schema, masking, decision integrity and application routes remain as accepted. No independent pilot was secured.

### Production HTTP results

`node --test --test-name-pattern '^extraction (final HTTP matrix|closeout|production review escapes|UI renders)' test/postgres.integration.mjs` returned `tests 15, pass 15, fail 0` (exit 0) against the unchanged baseline production build. The earlier positive warning and escaped-output tests were retained. The new matrix has eight subtests plus the parent result.

| Named matrix check | Result on baseline and final suites |
| --- | --- |
| extraction historical run rejects mutation after new owner decision | PASS. The privacy-decision reason appeared, the controls were absent, and replaying the prior same-origin action left the run and quotation unchanged. |
| extraction historical run rejects mutation after new quotation evidence | PASS. The newer-quotation reason appeared after saving replacement evidence. The historical action was denied. |
| extraction historical run rejects mutation after new order revision | PASS. The order-revision reason appeared and the historical action was denied. |
| extraction clean run shows no supplier or model injection banner | PASS. A grounded clean run had neither warning. |
| extraction review and privacy empty and recovery states offer scoped next actions | PASS. Verified no pasted source, unavailable run or evidence, ready privacy and unresolved hold states. |
| extraction missing consent blocks authorized start and run actions | PASS. A fresh owner saw the missing-choice state. The application boundary denied both commands with zero runs recorded. |
| extraction draft empty, available and unavailable acknowledgment states | PASS. An empty draft had no copy or sent control. The valid draft showed both. A run without a draft rejected acknowledgment. The owner acknowledgment stayed readable when the draft became historical. |
| extraction review, privacy, consent and draft stream the loading state | PASS. An isolated PostgreSQL lock held each request long enough to verify that production streamed its existing accessible status before the finished view. |

| Acceptance check | Actual output |
| --- | --- |
| Offline suite | Exit 0, 116 passed and 0 failed. |
| PostgreSQL 16.16 and production HTTP | Exit 0, 174 passed and 0 failed. All 281 baseline tests retained. |
| Origin coverage and dependency guards | Exit 0 each, 21 mutation checks and 170 lockfile entries. |
| Typecheck, lint and production build | Exit 0 each. |
| npm audit | Exit 0, zero known vulnerabilities. |
| Git diff checks and staged Gitleaks | Exit 0 each, no whitespace errors or leaks. |

The runtime HTTP results are separate from source inspection. The restricted processing paths and previous escaped supplier, model-output and rejected-claim checks remain in place. This increment exercised the recoverable empty and error states. It did not simulate a production database outage.

A supplemental test rerun encountered `ECONNRESET` after the disposable PostgreSQL runtime lost cached files. The existing verified PostgreSQL 16.16 archive supplied a fresh portable runtime for the same test data directory. After restarting the loopback cluster, the final focused matrix again returned `15 pass, 0 fail` and the full database suite returned `174 pass, 0 fail`.

### Authenticated 360 px mobile Lighthouse

Lighthouse **13.6.0** audited the authenticated local extraction route in Chrome **157.0.8103.51**. Every report confirmed mobile form factor, enabled **360 × 800 CSS px** screen emulation, device scale factor **2**, an emulated mobile user agent, simulated throttling and the intended final authenticated URL. The consent audit ran before the synthetic owner recorded a choice.

| Audited extraction page state | Accessibility | Best practices | Performance |
| --- | ---: | ---: | ---: |
| Consent, no choice recorded | 100 | 100 | 87 |
| Superseded after new quotation evidence | 100 | 100 | 90 |
| Possible-injection model warning | 100 | 100 | 85 |
| Blocked supplier text | 100 | 100 | 91 |
| Unavailable privacy evidence | 100 | 100 | 92 |
| Supplier clarification draft available | 100 | 100 | 83 |
| No pasted source | 100 | 100 | 87 |
| Clean grounded review | 100 | 100 | 93 |
| Privacy hold with unresolved values | 100 | 100 | 91 |

No scored accessibility or best-practices audit was below 1. Every performance run reported `total-blocking-time`, `legacy-javascript-insight`, `network-dependency-tree-insight`, `render-blocking-insight`, `max-potential-fid` and `bf-cache` below 1. The draft run also reported `largest-contentful-paint` and `mainthread-work-breakdown` below 1. [Per-state Lighthouse configuration, scores and audit IDs](evidence/phase-8a-2b-final/lighthouse-mobile.json).

### Final screenshot matrix

The [contact sheet](evidence/phase-8a-2b-final/contact-sheet.png) assembles **69 genuine screenshots** of **23 states** at 360, 768 and 1280 px. The [screenshot index](evidence/phase-8a-2b-final/screenshot-index.json) identifies each unchanged full-resolution Chrome image and its dimensions. The images cover grounded review, empty and unavailable views, missing and recorded consent, privacy hold and ready screens, supplier and model warnings, rejected claims, all three supersession causes, draft states, and each of the four streamed loading contexts. The missing-consent screenshots use an owner and quotation without a prior run.

The settled-view checks observed no horizontal overflow or unlabeled inputs. Measured form and navigation actions reached 44 px. Source and review content stack at 360 px and sit side by side at the wider sizes. The approved palette and self-hosted font remain in use. Browser-measured contrast matched the initial checks above. The focused skip link and keyboard path into the consent screen showed a visible outline. [Keyboard focus](evidence/phase-8a-2b-final/keyboard-focus-1280.png). [Responsive measurements](evidence/phase-8a-2b-final/responsive-checks.json).

Chrome captured the shared loading fallback while a test connection held the quotation read in isolated PostgreSQL. The contact sheet scales the screenshots for comparison and retains the full images separately. No project application code, migration, deployment or live provider operation was needed for this verification.
