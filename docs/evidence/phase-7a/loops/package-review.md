# Loops package static review

**Inspection PASS.** npm registry metadata and the exact published archive were inspected on 2026-11-27. The package was neither installed nor executed. This review establishes the contents of the downloaded archive and the behavior visible in its bundles. It does not establish runtime safety or publisher identity.

## Registry and archive

| Item | Observation |
| --- | --- |
| Registry query start (UTC) | 2026-11-27T15:37:33.4309838Z |
| Package and latest dist-tag | `loopshouse@0.7.1` |
| First publication | `0.1.0`, 2026-03-13T16:48:31.967Z |
| Latest publication | `0.7.1`, 2026-11-10T08:48:16.089Z. Previous release `0.7.0` published 2026-11-10T07:24:32.020Z. |
| Registry record | Created 2026-03-13T16:48:31.663Z. Modified 2026-11-10T08:48:16.285Z. |
| npm maintainer | `nickthegreek! <nicklioniss@gmail.com>` (public registry contact) |
| Repository and source revision | Neither registry output nor packed manifest declares a repository URL. No `gitHead` supplied. MCP identifier `io.github.Germina-Labs/loops` is metadata and does not establish source provenance. |
| Tarball | https://registry.npmjs.org/loopshouse/-/loopshouse-0.7.1.tgz |
| SHA-256 | `c9026caace7596f34f511e2dfd3b097a74196d4f75b37a7ba4508f3351f3dc26` |
| Registry SHA-512 SRI, matched locally | `sha512-usk/KpU1ctWZqFWb8vDZefv3Aa9tncPvcczmpuVI5EyWCEWQC3nvC4kkKY5nCG/84avGvV7s+G5jJ+8Y4d76ig==` |
| Published SHA-1 | `0523e52a8f722d70fc703d67efadb81d1e5e8d6e` |
| Executable and exports | `loops` → `dist/loops.js`. ESM `./server` → `dist/server.js`, types at `types/server.d.ts`. Node engine declared `>=18`. |

Ran npm 11.18.0 in an isolated OS temporary directory. `npm view loopshouse --json --registry=https://registry.npmjs.org` and `npm pack loopshouse@0.7.1 --ignore-scripts --registry=https://registry.npmjs.org` exited 0. SHA-256 and SHA-512 were computed over the downloaded bytes. Both `tar -tf` and `tar -tvf` exited 0. Listed members were six regular files with paths under `package/` and no traversal entries or links. Extraction with `tar -xf` then exited 0. The listed files were `dist/loops.js`, `dist/server.js`, `package.json`, `README.md`, `SKILL.md`, and `types/server.d.ts`. No archive files were copied into SewRelay. [Registry metadata](https://registry.npmjs.org/loopshouse/0.7.1) · [npm pack documentation](https://docs.npmjs.com/cli/v11/commands/npm-pack/)

## Dependencies and lifecycle

The manifest declares `incur ^0.4.8`, `picocolors ^1.1.1`, `@clack/prompts ^1.5.1`, `@supabase/supabase-js ^2.106.1`, and `@modelcontextprotocol/server 2.0.0-alpha.2`. No optional or peer dependencies are declared. The manifest also lists development ranges for Node types, ESLint, Prettier, TypeScript and TypeScript ESLint. No dependency lockfile or source maps are in the archive. Several ranges allow dependency drift, and the MCP library is an alpha. The CLI contains bundled dependencies and the server uses external imports. Resolved transitive packages, advisory status, registry signatures and bundle reproducibility were outside this review.

No `preinstall`, `install`, `postinstall`, `prepare`, `prepack` or `postpack` hook appears in this manifest. `prepublishOnly` invokes the publisher build, which invokes Bun and Node to produce the bundles and set the CLI executable bit. The other scripts are explicitly invoked development, lint, formatting, typecheck, test and smoke commands. The download disabled lifecycle scripts. This does not establish what a later global install would run in dependencies. See `package/package.json`.

## Commands and MCP exposure

- Root command registrations cover `add`, `events`, `roles`, `enroll`, `ideate`, `session`, `bounties`, `credits` and `evaluate`. Groups include `auth` (login, verify, link, status, logout), `project` (get, fields, create, update), `hackathon` (ideate, session, legacy submit), `team` (list, invite, cancel), `knowledge` (query), and `artifact` (list, save, update, remove). See `package/dist/server.js:570–709,1204–1254,2309–2384,2782–3160,3384–3662`.
- The `host` group includes event status, judging, participants, submissions, event update/publish/finalize, judge run/retry/reset, sponsor and partner management, winner operations, knowledge build, problem and sponsor imports, telemetry, links, fields and FAQ. The `sponsor` group includes status, projects, judging, winners, criteria, bounty management, team and telemetry. See `package/dist/server.js:1490–2282,2402–2759`.
- Local `--mcp` uses stdio and registers command leaves using underscore-joined names. The collector skips aliases. This exposes tools such as `events`, `project_get`, `project_fields`, `project_create`, `project_update`, `hackathon_submit`, `knowledge_query` and host/sponsor actions. Local collection also includes `add` and auth command leaves. Examples are derived from the command tree and registration code, with no runtime enumeration. Incur also supplies built-ins including `mcp add` and `skills add`. See `package/dist/loops.js:47443–47469,47526–47548,49407–49458,56959–57250`.
- The hosted HTTP MCP export uses caller session context and filters out `add`, `auth_login`, `auth_verify`, `auth_logout`, `auth_link`, `session`, `hackathon_session`, `host_judge_reset`, `host_winners_clear`, `host_winners_publish`, `host_finalize`, `host_sponsor_delete`, `host_partners_remove`, `sponsor_winners_clear` and `sponsor_bounty_delete`. Other write tools remain in the registration path. Server authorization must still enforce the caller's role. See `package/dist/server.js:3664–3740`.

## Skill download, filesystem and execution

`add` fetches event- or sponsor-specific JSON from the platform's `/api/v1/events/<event>/skill` endpoint. It writes the returned `skill` text to `SKILL.md` in a directory named by the response's `name`. Project targets are `.claude/skills` and `.agents/skills`; global targets are under the Claude config directory and the XDG config directory, with home-directory defaults. The write can replace an existing file. The reviewed path does not show signature verification, content review or a resolved-path containment check for the returned directory name. A downloaded skill can introduce instructions to agents that load it. The package also returns evaluator prompts and other server-generated text. Treat these as untrusted inputs under SewRelay governance. See `package/dist/server.js:3163–3188,3254–3263,3312–3358,3610–3662` and `package/SKILL.md`.

The package can spawn external programs. `add` checks global npm state and, with interactive permission or noninteractive `--yes`, can run `npm install -g loopshouse@latest` without the reviewed version pin or a scripts-disabled flag. OAuth opens the browser through a child process, using a shell on Windows. The bundled MCP registration built-in can invoke an external registration helper and write agent configuration. These are specific execution paths observed statically. See `package/dist/server.js:387–398,3189–3252` and `package/dist/loops.js:48400–48473,49407–49458`.

## Authentication and destinations

Auth uses email OTP or browser OAuth through Supabase, with PKCE for OAuth. Successful login writes access token, refresh token and expiry as plaintext JSON at `~/.loops/credentials.json`. Session loading can refresh and rewrite those credentials. Logout removes the local file. File creation requests mode `0600`; the source does not enforce Windows ACLs, harden the parent directory explicitly or reset permissions on an existing file. No OS keychain or at-rest encryption appears in this path. OAuth uses an HTTP localhost callback with default port 54321. The server calls `listen(port)` without an explicit loopback bind host. The browser-launch shell and callback binding warrant runtime review before authorization. See `package/dist/server.js:19–49,333–383,384–524,570–709`.

Default destinations are `https://api.loops.house` for Supabase auth and `https://www.loops.house` for platform and skill operations, both environment-overridable. The platform wrapper sends bearer credentials to its configured origin. OAuth uses the returned provider URL for browser sign-in, including Google or GitHub options. External npm calls use the caller's npm configuration. Media uploads go to the platform, and the public callback page references a Loops-hosted logo. Effective destinations depend on configuration and server responses. No live authentication or network trace was performed. See `package/dist/server.js:42–48,98–119,218–291,425–439,496–524,3189–3209,3254–3263`.

## Project writes and submission

`project get` and `project fields` read the Loops project and its required fields. `project create` creates the actual event submission and `project update` modifies it through the submission endpoint. Legacy `hackathon submit` uses that endpoint too. The main submission mutation requires confirmation, which can be supplied as a flag/tool argument. The confirmation schema alone does not prove a human approved it. Local logo or screenshot files can be read and uploaded before the draft/confirmation gate, so invoking a draft with media can already cause a remote write. Source also exposes enrollment, invites, event changes and judging or winner mutations where the platform authorizes them. See `package/dist/server.js:74–119,912–920,1212–1254,1257–1402,2782–3005`.

## Limits

Review scope was the published bundle, manifest and packaged documentation at one version. No source repository or source revision was declared. Server-side permissions, remote skill contents, OAuth callback behavior on the host, dependency safety and actual MCP registrations were not exercised. Matching integrity ties the inspected bytes to the npm registry record. It does not certify package safety.
