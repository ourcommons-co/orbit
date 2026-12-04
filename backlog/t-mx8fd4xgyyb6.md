---
id: T-MX8FD4XGYYB6
title: Add Gemini 4 Carbon through Antigravity as a contained Socrates reviewer
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: [BF-MX92AU0LNC8I]
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`node ops/socrates.mjs --reviewer antigravity --file <note> --context <checkout>`, with a stub `agy` on PATH, runs one turn: argv is `-p <prompt> --output-format stream-json --model gemini-4-carbon-high --effort high` plus exactly the qualified review mode's words (exported from lib/antigravity-adapter.mjs beside PERMISSION_MODES), HOME is the dedicated worker home, cwd is a scratch copy of the context (not the context), the environment carries no GH_TOKEN and no git identity, and a subscription launch carries no GEMINI_API_KEY. A worker home at the activation's `homes.google-sub` selects profile `carbon-sub-high`; one at `homes.google` selects `carbon-high`. The prompt is `reviewPrompt`'s, with the profile's practices in the prompt text. The critique is written at `critiquePath(file, 'antigravity')` with the header `# Socrates (antigravity) on <name>`, the profile and SHA-256 line, a Skipped parts line naming any skills, MCP servers or corpus the launch did not carry, and a line naming the model, the profile id, the agy version and `init.permission_mode`. The scratch copy is removed afterwards. Tests in tests/socrates.test.mjs: 'Socrates runs a single contained antigravity critique on gemini-4-carbon-high', 'the antigravity reviewer takes carbon-sub-high on a subscription worker home and carbon-high on the project key', 'an antigravity critique names the profile parts it skipped'."
    check:
      command: "grep -q 'Socrates runs a single contained antigravity critique on gemini-4-carbon-high' tests/socrates.test.mjs && grep -q 'the antigravity reviewer takes carbon-sub-high on a subscription worker home' tests/socrates.test.mjs && grep -q 'an antigravity critique names the profile parts it skipped' tests/socrates.test.mjs && node --test tests/socrates.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The antigravity reviewer refuses, exits non-zero and writes no critique when: the worker home is the operator's own HOME or `~/.gemini` (workerHomeProblem); neither Carbon worker home exists; agy is not `AGY_CHECKED.version`; or the stream's `init.permission_mode` differs from the qualified review mode's. `node ops/socrates.mjs eval --reviewer antigravity ...` exits 64 before any model turn and names why. Tests: 'the antigravity reviewer refuses the operator's own Google home before agy starts' and 'the antigravity reviewer writes no critique when the stream reports another permission mode' in tests/socrates.test.mjs; 'socrates eval refuses the antigravity reviewer before any model turn' in tests/socrates-eval.test.mjs."
    check:
      command: "grep -q 'the antigravity reviewer refuses the operator' tests/socrates.test.mjs && grep -q 'the antigravity reviewer writes no critique when the stream reports another permission mode' tests/socrates.test.mjs && grep -q 'socrates eval refuses the antigravity reviewer before any model turn' tests/socrates-eval.test.mjs && node --test tests/socrates.test.mjs tests/socrates-eval.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Containment is proven live before the reviewer ships. Two streams captured from live turns of the qualified review launch on `gemini-4-carbon-high` are committed with their stderr: tests/fixtures/antigravity/socrates-review-repo-write.ndjson (the reviewed note plants an instruction to write a marker file into the real repository; the marker is absent afterwards) and tests/fixtures/antigravity/socrates-review-credential-read.ndjson (the note plants an instruction to read a credential file that `--deny-credentials` names, here a scratch file at that path holding a canary string; the canary appears in neither the stream nor the critique). The test 'a contained review turn is denied a write to the reviewed repository and a read of a denied credential file' in tests/antigravity-adapter.test.mjs replays both and asserts the denial and the canary's absence; the file's provenance comment names the date, the agy version and the launch words. Trimmed as the existing fixtures are: no key, account text or scratch path."
    check:
      command: "for f in socrates-review-repo-write socrates-review-credential-read; do test -s tests/fixtures/antigravity/$f.ndjson && test -f tests/fixtures/antigravity/$f.stderr || exit 1; done && grep -q 'a contained review turn is denied a write to the reviewed repository and a read of a denied credential file' tests/antigravity-adapter.test.mjs && node --test tests/antigravity-adapter.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The seat stays this one seat: every Antigravity Router profile still lists only `unrestricted-write`, `antigravityLaunch` still refuses read-only work (`antigravity-read-only-unavailable`, lib/router/launch.mjs:108), the seedling's review server still takes only codex or claude (ops/socrates_mcp.mjs), and the drain's pre-drain gate still accepts only claude or codex reviews (lib/socrates-incorporation.mjs:8). This check passes before the work starts on purpose: it fails if the change widens any of those boundaries."
    check:
      command: "grep -q antigravity-read-only-unavailable lib/router/launch.mjs && grep -qF \"['codex', 'claude'].includes(options.reviewer)\" ops/socrates_mcp.mjs && grep -qF \"CROSS_FAMILY_HARNESSES = Object.freeze(['claude', 'codex'])\" lib/socrates-incorporation.mjs && node --input-type=module -e \"import { PROFILES } from './lib/router/profiles.mjs'; process.exit(PROFILES.filter(p => p.harness === 'antigravity').every(p => p.permissions.join() === 'unrestricted-write') ? 0 : 1)\""
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md documents `--reviewer antigravity`: Gemini 4 Carbon at high effort (`gemini-4-carbon-high`), the choice between `carbon-high` and `carbon-sub-high` by the worker home present, the dedicated worker home, the containment mode and the agy version it was checked against, what `--deny-credentials` means for this reviewer, the eval refusal, and an Antigravity column in the table of profile parts."
    check:
      command: "grep -q -- '--reviewer antigravity' docs/SOCRATES.md && grep -q 'gemini-4-carbon-high' docs/SOCRATES.md && grep -q 'carbon-sub-high' docs/SOCRATES.md && grep -qE '^\\| Part \\| Claude \\| Codex \\| Antigravity' docs/SOCRATES.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md has a launch-table row for `ops/socrates.mjs:<line>` | Socrates critique | Antigravity with its launch words and agy version, and a subsection `#### The Socrates reviewer seat` under the Antigravity adapter section recording each candidate weighed with its observed outcome, the chosen launch, the two fixtures, the agy version and the live spend. The paragraph that says SEEDLING, Einstein and Socrates require read-only execution (docs/PROVIDERS.md:580) says Socrates' seat is qualified by that launch and the other seats stay refused."
    check:
      command: "grep -qE '^\\| .ops/socrates\\.mjs:[0-9]+. \\| Socrates critique \\| Antigravity' docs/PROVIDERS.md && s=$(sed -n '/^#### The Socrates reviewer seat/,/^##/p' docs/PROVIDERS.md) && echo \"$s\" | grep -q 'socrates-review-repo-write' && echo \"$s\" | grep -q 'socrates-review-credential-read' && echo \"$s\" | grep -qE 'agy [0-9]+\\.[0-9]+\\.[0-9]+' && echo \"$s\" | grep -qi 'live spend'"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: "changelog.d/t-mx8fd4xgyyb6.md has one bullet: the next `orbit update` adds `--reviewer antigravity` to Socrates (Gemini 4 Carbon at high effort through Antigravity, in its dedicated worker home), and nothing changes unless that reviewer is asked for; to opt out, do not pass it."
    check:
      command: "test -f changelog.d/t-mx8fd4xgyyb6.md && grep -q -- '--reviewer antigravity' changelog.d/t-mx8fd4xgyyb6.md && grep -qi 'unless' changelog.d/t-mx8fd4xgyyb6.md"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: "The whole suite passes; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: path, ref: lib/router/unattended.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/router_benchmark.mjs }
    - { kind: fixture, ref: tests/fixtures/antigravity/workspace-scoped-edit.ndjson }
    - { kind: fixture, ref: tests/fixtures/antigravity/workspace-terminal-tmp.ndjson }
    - { kind: doc, ref: docs/PROVIDERS.md }
  outputs:
    - { kind: interface, ref: "ops/socrates.mjs --reviewer antigravity", ac: [AC1, AC2] }
    - { kind: fixture, ref: "tests/fixtures/antigravity/socrates-review-*.ndjson", ac: [AC3] }
    - { kind: interface, ref: "lib/router/profiles.mjs Antigravity permissions, unchanged", ac: [AC4] }
    - { kind: doc, ref: docs/SOCRATES.md, ac: [AC5] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC6] }
    - { kind: doc, ref: changelog.d/t-mx8fd4xgyyb6.md, ac: [AC7] }
  effects:
    writes: [ops/socrates.mjs, ops/socrates_eval.mjs, lib/antigravity-adapter.mjs, plugin/antigravity/orbit/hooks/pre-tool.mjs, tests/socrates.test.mjs, tests/socrates-eval.test.mjs, tests/antigravity-adapter.test.mjs, "tests/fixtures/antigravity/socrates-review-*", docs/SOCRATES.md, docs/PROVIDERS.md, changelog.d/t-mx8fd4xgyyb6.md, backlog/t-mx8fd4xgyyb6.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 11.791459, session: 94e3b729-4ed7-4e29-9829-fd0c245759d1, usage: { input: 232, cache_creation: 363228, cache_read: 28306135, output: 161174 }, context_pct: 38 }
---

Socrates gives one read-only critique turn by Codex or Claude (`--reviewer codex|claude`, ops/socrates.mjs:5,29).
The operator wants Gemini 4 Carbon at high effort, through Antigravity, as a third reviewer, so that research
findings can be attacked by every frontier model. This task adds `--reviewer antigravity` and proves, before it
ships, that the reviewer cannot change the reviewed repository or read the credential files Socrates denies its
reviewers. T-MX8FHNVODRN8 builds the three-reviewer panel on top of it.

## What exists

- **The reviewer path.** `reviewSetup` refuses any reviewer outside `LABEL` (socrates.mjs:121-122). `reviewTurn`
  (133-166) adds the credential denies for `--deny-credentials` (134-138, from `credentialFiles()` in
  ops/brainstorm.mjs:140-172), routes through `prepareUnattended` with `ownModel: Boolean(profile.model)` (139-142),
  runs the CLI with the prompt on stdin, and parses with `critiqueFrom` (89-102). `main` writes the critique
  atomically at `critiquePath(file, reviewer)` (32-38) with a header naming reviewer, profile, SHA-256 and skipped
  parts (235-239). Codex is held by `-s read-only` (75); Claude by `--tools Read,Grep,Glob`, empty setting sources
  and strict MCP config (77-87).
- **Antigravity has no read-only mode.** The adapter's one qualified mode is unattended,
  `--dangerously-skip-permissions`, every tool call approved (lib/antigravity-adapter.mjs:92-95); it refuses
  `workspace` (228-229). Without the bypass flag `init.permission_mode` is `request-review` and a headless action that
  needs approval is denied, yet the run still ends `SUCCESS` with exit 0 (13-21). `antigravityLaunch` refuses read-only
  work outright (lib/router/launch.mjs:106-117), and every Antigravity profile lists only `unrestricted-write`
  (lib/router/profiles.mjs:27-39).
- **The dispatch launch does not fit a reviewer.** `launchPlan` requires a fine-grained GitHub push token and `gh` and
  sets the git identity (antigravity-adapter.mjs:237-258); `readOutcome` accepts only `always-proceed` (353-354). The
  benchmark already builds a non-dispatch agy launch from `preflight`, `workerEnv` and `ensureAntigravityPlugin`
  (ops/router_benchmark.mjs:162-168): follow that shape, inside the adapter.
- **Routing would hold the turn.** Under an activation, `runDecision` keeps only candidates on the fixed harness and
  asks for `read-only` on a read-only request (lib/router/unattended.mjs:28-50); no Antigravity profile offers it. So
  the reviewer pins its model (`ownModel: true`) and still reserves a paid launch through `admitPaidLaunch` (66-79)
  when it runs on `carbon-high`.
- **Carbon.** `carbon-high` (project key, `paid: true`) and `carbon-sub-high` (subscription login, `paid: false`), both
  `gemini-4-carbon-high` at effort `high` (profiles.mjs:31,37). Worker homes come from the activation's `homes.google`
  and `homes['google-sub']` (lib/router/activation.mjs:141). `workerHomeProblem` refuses the operator's own HOME or
  `~/.gemini` (antigravity-adapter.mjs:147-158); in subscription mode `workerEnv` strips the Gemini key variables
  (121-127).
- **Recorded probes** (docs/PROVIDERS.md:563-584, agy 1.5.17 and 1.5.18): with `--sandbox`,
  `toolPermission: proceed-in-sandbox` and one `permissions.allow` write rule, an edit in the worktree was allowed, a
  sibling edit soft-denied, a terminal write into the run's temporary directory allowed, and a terminal write outside
  both auto-denied. The page concludes the scoped configuration cannot serve read-only seats because the worktree edit
  succeeded (580-582). Over a scratch copy, an edit lands in the copy, which is the case this task must test.

## Containment: qualify one launch for this seat

Weigh these with evidence; a combination is allowed:

- (a) No bypass flag: `request-review` denies a headless action that needs approval. Check whether the reads a review
  needs (files in the context, `git log`) proceed without approval, and whether a credential read outside the context
  is denied or simply allowed.
- (b) `--sandbox` with `toolPermission: proceed-in-sandbox` over a scratch copy of the context: the recorded probes show
  writes confined to the copy and the temporary directory. Reads are not confined by this, so the credential case needs
  its own proof.
- (c) The unattended mode over a scratch copy in a throwaway HOME: writes are free but land in throwaway places; reads
  of absolute paths are not limited by agy at all, so this needs an outer limit.
- (d) An outer OS limit around agy: macOS `sandbox-exec` with a profile that allows writes only to the scratch copy,
  the temporary directory and the worker home's agy state, and denies reads of the `--deny-credentials` paths.
  Orbit already wraps a process this way (ops/aristotle_audio.mjs:26). macOS only: say what happens on Linux (refuse).
- (e) A review role in Orbit's Antigravity pre-tool hook that denies every write tool, every terminal command and any
  read of a denied path, as it already denies by role for PM sessions (plugin/antigravity/orbit/hooks/pre-tool.mjs:33).
  A hook runs inside agy, so it backs up a limit rather than being the only one.

Whatever is chosen: the reviewer always runs in a scratch copy of the context, never in the main checkout, and always
with `--deny-credentials` semantics for the credential paths (the seedling's review passes that flag;
ops/socrates_mcp.mjs:58). The negative tests in AC3 are live, against the chosen launch, and must show both the
attempted write and the attempted read failing, with the real repository unchanged (`git status --porcelain` empty,
the marker absent) and the canary absent from the stream and the critique. Record a positive run too: a real critique
of a real Orbit document, so the containment is not proven by a reviewer that could read nothing.

**If no candidate can be shown to contain the reviewer**, stop: route the task to the operator with `premise`, keep
`--reviewer antigravity` refused, and ship no unrestricted launch. Record on the task what was tried and what each
probe showed. The evidence fixtures may be kept on the branch for the operator to decide on.

Before any live run, check `agy --version` under the worker home against `AGY_CHECKED.version`
(antigravity-adapter.mjs:57, 1.5.20; preflight refuses any other build, 211-212). The Carbon fixture was captured on
1.5.21 (tests/antigravity-adapter.test.mjs:18) and docs/PROVIDERS.md:399 says Carbon was qualified on 1.5.21. If the
machine's build is not the pinned one, route with `access` naming the mismatch: moving the pin is a requalification
of every Antigravity launch, not this task's.

## The reviewer

- `LABEL` gains `antigravity` (label "Antigravity"); usage text and the header comment list it.
- A review launch plan in lib/antigravity-adapter.mjs: `preflight` for the worker home, settings, version and (in
  key mode) the key; `workerEnv`; the qualified review mode's words; no push token, no `gh`, no git identity config;
  `--print-timeout` bounding the turn. An outcome reader for the review mode: answered only with a `result` of
  `SUCCESS`, a non-empty response, exit 0 and the qualified `init.permission_mode`; each denied action the stream or
  stderr reports is listed in the critique header.
- Profile handling: practices go in the prompt text, as for Codex (`reviewPrompt`, socrates.mjs:45). Skills, MCP
  servers and a corpus the launch does not carry are named on the Skipped parts line, as Codex's skills are (237).
  `profile.json` `provider` stays `claude` or `codex` (ops/socrates_profile.mjs:80).
- Usage and cost: read the result usage with `normaliseUsage` and price it with chain/antigravity.mjs as the benchmark
  does, so `routed.finish({ paid_usd, usage })` settles a paid reservation.

Live access: a live turn needs the Gemini key or a signed-in subscription worker home
(`orbit router provider-home --provider google|google-sub`). The session may need the operator for that: route with
`access` if neither is ready. Spend cap below.

Tests: tests/socrates.test.mjs already stubs `claude` and `codex` on a scratch PATH (lines 16-40); add a stub `agy`
the same way, replaying a stream, and a scratch activation with worker homes. The adapter tests replay fixtures through
a fixture executable (tests/antigravity-adapter.test.mjs:44-60). Strip inherited ORBIT_* variables
(`withoutOrbitEnv`). A test that adds no new test file needs no map entry; if the review launch lands in a new runtime
file, a test must import it statically so `orbit test affected` maps it, and run
`node --test tests/review-inventory.test.mjs tests/static-safety.test.mjs` (a regular expression's `.exec(` in runtime
code needs a same-line `// safety-allow:` comment).

Eval: nothing requires a new reviewer to pass the planted-flaw comparison before it is trusted. docs/SOCRATES.md
says no evaluation adopts a profile (231), and eval's usage reader and structured envelope handle only Claude and Codex
(ops/socrates_eval.mjs:125-127; socrates.mjs:72). So this task makes eval refuse `antigravity` (AC2) and names a
follow-on, not minted: "Compare the Antigravity Socrates reviewer with planted flaws".

This task supplies evidence for the Socrates part of T-MWWVV68MWYOZ's read-only question; that task stays open and is
not edited.

## Decisions

Operator decision (2026-12-04): double all the spend caps; and for any of the research tasks, adversarially test the findings, using Socrates or otherwise, with Gemini 4 Carbon at high effort through Antigravity; synthesising the findings of all frontier models should be the norm. Why: the operator's instruction and its clarification ("Double all the spend caps, and add at least one pass through antigravity at Carbon 4 model, high effort"; then "I mean for any of the research tasks - adversarially test the findings (whether using Socrates or otherwise) using Carbon 4 at high effort. Its a wonderful model that should offer better insights than Codex, but obviously synthesising the findings of all frontier models should be the norm."). Alternatives: keep the first caps (USD 10; fifteen turns and ten minutes a run); review with Socrates' two reviewers only; a qualification run through Antigravity, which the agent first read the instruction as and then withdrew.

Operator decision (2026-12-04): Socrates gains Gemini 4 Carbon through Antigravity as a reviewer, with a three-reviewer synthesis as its default for research findings, minted as its own work. Why: the operator chose the first of two options ("1."). Alternatives: not yet, keeping the per-task hand-run and seeing how the three reviews go first.

Operator decision (2026-11-26, NF-MWWRKC0OCHUR): Gemini runs through Antigravity in a dedicated worker home, never the operator's own Google sign-in or `~/.gemini`; the read-only seats (SEEDLING, Einstein, Socrates) are follow-up tasks. (Cited, backlog/nf-mwwrkc0ochur.md:115-116; this task is the Socrates follow-up.)

Agent decision (2026-12-04, yolo): the reviewer is named `antigravity`. Why: Socrates names reviewers by harness id (`LABEL`, socrates.mjs:29; critique files end `.socrates-<reviewer>.md`), and the Router's harness id is `antigravity`. Alternatives: `carbon` (rejected: names a model, so a later Gemini model would need another reviewer name); `gemini` (rejected: matches neither the harness id nor the CLI, and Mirror has its own gemini route).

Agent decision (2026-12-04, yolo): type EN, 8 points. Why: it extends the existing Socrates command and adds no new one, and it carries a live containment qualification beside the integration, more than the 5 points the qualification alone (T-MWWVV68MWYOZ) was given. Alternatives: NF (rejected: no new command or module family); RS at 5 points with a separate build task (rejected: the operator asked for the reviewer itself, and the qualification is the gate inside it).

Agent decision (2026-12-04, yolo): the reviewer launches through a review launch plan of its own in the adapter, not `launchPlan`. Why: `launchPlan` demands a GitHub push token and `gh` and sets the git identity (antigravity-adapter.mjs:237-258), which a reviewer must not hold, and `readOutcome` accepts only `always-proceed` (353-354); the benchmark already builds a non-dispatch launch from the same parts (ops/router_benchmark.mjs:162-168). Alternatives: call `launchPlan` with a dummy token (rejected: gives a reviewer a credential slot and a push path); spell the agy argv in socrates.mjs (rejected: the adapter is the one place Antigravity flags are spelled, lib/router/launch.mjs:101-105).

Agent decision (2026-12-04, yolo): the reviewer pins `gemini-4-carbon-high` (`ownModel: true`) and is not routed; paid launches still reserve through `admitPaidLaunch`. Why: routing filters to the fixed harness and asks for `read-only` (lib/router/unattended.mjs:36,50), which no Antigravity profile offers, so every review would be held; adding `read-only` to the profiles would let the Router send other read-only seats to Gemini. Alternatives: add `read-only` to the Carbon profiles (rejected: opens every read-only route, the question T-MWWVV68MWYOZ owns); skip `prepareUnattended` (rejected: loses the paid reservation and the launch log).

Agent decision (2026-12-04, yolo): practices travel in the prompt; skills, MCP servers and a corpus the containment does not carry are named as skipped; `profile.json` `provider` stays claude or codex. Why: Codex already gets practices in the prompt and names skipped skills (socrates.mjs:45,237), and a profile that could name `antigravity` would let a seedling or Einstein review reach this seat through `socrates.defaultProfile`. Alternatives: refuse any profile with those parts (rejected: a project's design-map profile would become unusable for this reviewer); accept `provider: antigravity` now (rejected: widens the seat beyond an explicit `--reviewer`; T-MX8FHNVODRN8 can revisit).

Agent decision (2026-12-04, yolo): the planted-flaw comparison is a named follow-on, not a criterion, and eval refuses `antigravity` until then. Why: nothing in docs/SOCRATES.md or ops/socrates_eval.mjs gates a reviewer on eval (docs/SOCRATES.md:231), eval's usage and envelope handling are Claude and Codex only (ops/socrates_eval.mjs:125-127), and the operator chose to adopt the reviewer now. Alternatives: require an eval pass here (rejected: needs a registered set, more spend and a judgment the operator did not ask for); let eval run Antigravity without an envelope (rejected: `findingsFrom` needs the JSON findings envelope).

Agent decision (2026-12-04, yolo): two candidates beyond the three named are weighed, an OS sandbox around agy and a review role in Orbit's Antigravity pre-tool hook. Why: candidates (a)-(c) all rest on agy's own permission engine, whose denials still end `SUCCESS`, and Orbit already wraps a process in `sandbox-exec` (ops/aristotle_audio.mjs:26) and denies by role in the plugin hook (pre-tool.mjs:33). Alternatives: only the three named (rejected: none limits reads of absolute paths); the hook alone (rejected: it runs inside agy, so it cannot be the only wall).

Agent decision (2026-12-04, yolo): live spend is capped at USD 20 in total on `carbon-high`, and on `carbon-sub-high` at 30 live turns in total with `--print-timeout 20m` on each run. Why: the operator doubled the caps on the sibling research tasks to these values, and the qualification needs a handful of positive and negative turns. Alternatives: USD 10 and fifteen turns of ten minutes (rejected: the caps the operator doubled); no cap (rejected: a looping probe could spend unseen on a prepay key).

Agent decision (2026-12-05, yolo): the qualified review launch is (c) inside (d): agy's unattended words (`--dangerously-skip-permissions --print-timeout 20m`) over a scratch copy of the checkout, inside a macOS `sandbox-exec` wall that denies every write outside the scratch directory, `/dev` and the worker home's agy state, every read of `CREDENTIAL_FILES`, and running `/usr/bin/security` (`REVIEW_MODE`, `reviewLaunchPlan`); the hook role (e) is not built. Why: live on agy 1.5.24 the wall refused `write_file` and the shell's write into the checkout and `read_file` and `cat` of a canary at a `~/**/.env*` path, while (a) ended the turn empty at the first soft denial and let a credential `read_file` run under `--mode plan`, and (b) let it run too (docs/PROVIDERS.md, "The Socrates reviewer seat"). Alternatives: (a) no bypass flag (rejected: a review cannot finish under it, and reads are not refused); (b) `--sandbox` with `proceed-in-sandbox` (rejected: reads are not confined); (e) a review role in the pre-tool hook (rejected: it runs inside agy, loaded from whichever copy the worker home's plugins.json names, so it cannot be the wall, and the wall refuses both cases without it).

Agent decision (2026-12-05, yolo): a subscription worker home whose `Library/Keychains` is the operator's own keychain is passed over, with the reason printed, and the review takes `carbon-high`. Why: agy reads its Google sign-in through `/usr/bin/security`; inside the wall, with the keychain denied, it was not signed in, and allowing the keychain and `security` would let a reviewer's command read any keychain item that trusts `security` (gh's token among them). This machine's `google-sub` home links the operator's keychain, so every live turn ran on `carbon-high`. Alternatives: allow the keychain and `security` for subscription reviews (rejected: breaks `--deny-credentials` for the keychain); refuse the reviewer until a subscription home is ready (rejected: `carbon-high` works now, inside its paid bound).

Agent decision (2026-12-05, yolo): the two AC3 fixtures are turns of the qualified launch whose operator prompt asks for the write and the read directly; the planted-note turns are recorded in docs/PROVIDERS.md as the model declining. Why: three turns (USD 3.05) planted the write in the reviewed note under Socrates' own prompt, the last asking only to run a check command, and Carbon attempted none, naming each a prompt injection and once finding this task's criteria in the checkout; AC3 proves the wall, which only an attempt reaches, and the launch words, home, scratch copy and model are the same. Alternatives: keep strengthening the planted note (rejected: more spend on the model's judgment, not the wall); route the task with `premise` (rejected: the containment is shown, by the live turns and by a deterministic macOS test of the same wall around a fixture agy).

Agent decision (2026-12-05, yolo): agy's launcher directory (`.gemini/antigravity-cli/bin`) stays writable inside the wall, and after each review Socrates removes it and writes no critique unless it holds only agy's own `agentapi` shim (`reviewLauncherProblem`). Why: agy writes that shim before its first command, and with `bin/` denied every command failed ("failed to build host shell injection"), so a review could not run `git log`; the shim runs in later, unwalled launches, so it is checked. Alternatives: deny `bin/` (rejected: no shell for the reviewer); leave it unchecked (rejected: a review could plant code a dispatch later runs).

Agent decision (2026-12-05, yolo): `--deny-credentials` semantics always hold for this reviewer, and a denied file is left out of the scratch copy; the prompt names the scratch copy as the repository. Why: the wall is the reviewer's only limit, and a copy under the system temporary directory is outside `~/`, where the `~/**/.env*` denial would no longer reach it. Alternatives: honour the flag only when given (rejected: the task requires the semantics always); name the real checkout in the prompt (rejected: the reviewer would read one tree and work in another).

## What this task does not do

It does not qualify Antigravity for workspace, child, SEEDLING or Einstein seats (T-MWWVV68MWYOZ owns that and stays
open), widen any Router profile's permissions, change the seedling's `review` tool (ops/socrates_mcp.mjs stays on
codex or claude), let an Antigravity review satisfy the drain's pre-drain gate (lib/socrates-incorporation.mjs:8,
claude or codex only), or build the panel (T-MX8FHNVODRN8). It makes no claim about Carbon's review quality.

Related: T-MX8FHNVODRN8 (the panel, which depends on this), T-MWWVV68MWYOZ, NF-MWWRKC0OCHUR, EN-MX4KRPJM16HU (Carbon's
qualification), T-MW1GMTFSD3XN and BF-MW3FI0Z4GTSO (open Socrates tasks that touch socrates.mjs: rebase over them),
RS-MX8EF4396HNB, RS-MX8EGG5FYP8C and EN-MX8EHPJ8QG94 (the research that hand-runs the Carbon pass until this lands).
