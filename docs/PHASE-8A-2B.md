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

Chrome 157.0.8103.51 on the local Next.js 16.4.6 production build. The Browser plugin could not connect, so the checks used installed Chrome and its native DevTools protocol. Figma verification is pending. The screenshots show synthetic records and the [computed tokens](evidence/phase-8a-2b/computed-tokens.json) come from the rendered application.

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
