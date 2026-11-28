---
id: BF-MW3DJIGHR527
title: "Check the Codex policy a routed or resumed seedling really runs under, and deny a relocated CODEX_HOME login"
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A routed Codex seedling whose worker home widens the brainstorm profile is refused: the policy probe reads the same CODEX_HOME the session will run under, and a test covers a worker home whose config.toml grants `/`."
    check:
      command: "grep -q 'routed seedling is probed under its worker home' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "With CODEX_HOME set, the profile denies that home's auth.json as well as the default path, and codexServers and the deny list agree on the home."
    check:
      command: "grep -q 'relocated CODEX_HOME login is denied' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "Resuming a seedling opened before BF-MW2WV1RCCLZQ runs under the profile, or starts fresh, or refuses: the check describes the thread that reopens, not a fresh session. The pull request records what `codex resume` was probed to do."
    check:
      command: "grep -q 'resumed seedling is checked' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: "`_yolo_own_flag` leaves the bypass flag off for `default_permissions = \"p\"` and ` default_permissions=\"p\"`, the spellings Codex accepts. An ideas folder reached through a symlink opens a seedling instead of refusing with a misleading message. `codexPolicyProblem` refuses when the profile's filesystem words yield no entries."
    check:
      command: "grep -q 'spaced default_permissions keeps the profile' tests/brainstorm-codex-walls.test.mjs && grep -q 'symlinked ideas folder opens a seedling' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: ops/agents.zsh, ac: [AC1, AC4] }
    - { kind: path, ref: tests/brainstorm-codex-walls.test.mjs, ac: [AC1, AC2, AC3, AC4] }
  effects:
    writes: [ops/brainstorm.mjs, ops/seedling.mjs, ops/agents.zsh, tests/brainstorm-codex-walls.test.mjs, tests/helpers/codex-policy-stub.mjs, docs/research/seedling-sandbox.md, docs/OPS-MENU.md]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: complex
route: { class: ops, detail: "Personal security review required by this task and docs/research/seedling-sandbox.md before merge; a green CI check or drain grant is not approval. Implementation and local AC1-AC4 checks pass; the PR will remain draft for review." }
actuals: { model: gpt-6-astra, harness: codex, session: 01a216c0-595b-7ab2-95d8-ab5bc59a0e80, usage: { input: 136244, cache_read: 5137920, output: 25523 }, context_pct: 63.6 }
---

Findings from the review of #1124 (BF-MW2WV1RCCLZQ), which turned the Codex seedling's sandbox back on. None of them leaves a seedling worse off than before it, and that pull request merged.

- **Routed launches (ops/agents.zsh, around `_route_flags`).** CODEX_HOME is swapped only inside the tab's launcher, so the check reads the operator's home and the session runs under the worker's. Scratch-home probes show a table in the home read does widen the roots; the swap itself was read, not run. Routing is not live yet (docs/ROUTER.md), and CH-MW2S3PNR0GSW depends on this task so it cannot become live with the gap.
- **CODEX_HOME.** The profile denies `~/.codex/auth.json` by a fixed path. With CODEX_HOME set, the real CLI listed the default path and nothing under the set home, so the real login stays readable. Tested on codex-cli 0.166.0.
- **Resume.** The probe drops `resume <id>` and asks about a fresh session. Read, not probed.
- **Spaced flag.** Both spaced spellings get the bypass flag. Tested; affects hand-typed commands only.
- **Symlinked ideas folder.** Codex refuses a writable root with a symlink component, and the launch reports it as an unreadable policy. Tested. `args.ideas` is not canonicalised, unlike `args.main`.
- **Empty filesystem words.** `codexPolicyProblem` with no parsed entries empties the expected lists, so those comparisons pass. Called directly with an empty config; not reached through a real launch.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

The findings come from one review pass with no second verification. Each says how far it was tested; check a finding before fixing it, and say in the pull request if one does not hold.

Tests: tests/brainstorm-codex-walls.test.mjs, in scratch Codex homes with no login and no model turn.

## Investigation

Parent: cf07475c. Before changing runtime code, ran:
`node --test --test-name-pattern='routed seedling is probed|relocated CODEX_HOME|resumed seedling is checked|spaced default_permissions|symlinked ideas folder|empty filesystem words' tests/brainstorm-codex-walls.test.mjs`.
All six tests failed: the routed session started; the relocated login deny was absent; resume returned a command after a fresh probe; the spaced flag got the bypass; the ideas root remained a symlink; empty filesystem words returned no problem.

Root-cause hypothesis: launch validation describes an earlier, incompletely normalised invocation rather than the final session. `ops/agents.zsh:2762` selects the worker environment after `ops/brainstorm.mjs:781` probes; `brainstorm.mjs:665` strips resume; `codexFilesystem:410` only includes the default Codex login; `_yolo_own_flag:2561` requires exact whitespace; `brainstorm.mjs:741` creates but does not canonicalise ideas; `codexPolicyProblem:563` permits an empty parse. A final-boundary probe in the actual environment, explicit refusal of uninspectable resumes, and normalization/closed validation should make these cases pass. A final probe still reading the operator home, or a fresh probe certifying a resume, would refute it.

Confirmed cause and fix: all six regressions pass after final validation moved into
`_agent_launch` immediately before the Codex invocation (the pre-tab check remains).
The final check retains original roots and denies, adds the actual worker login deny
and shell exclusions, and verifies both policy and MCP inventory. Config discovery
and auth denial share `codexHome`; ideas are canonicalised before generating words;
spaced flags are parsed as configuration choices; TOML parsing rejects empty or
malformed filesystem expectations. Tests exercise the actual router resolver and
assert the probed argv is exactly the launched argv.

Real-client evidence: codex-cli 0.171.0, scratch HOME/CODEX_HOME, no login or model
turn. The old policy omitted the relocated auth.json; a worker table granted `/`;
symlinked ideas failed Seatbelt preparation; both spaced flags were accepted.
`codex resume <id> debug prompt-input` and `codex debug prompt-input --resume <id>`
both exited 2 (unexpected `prompt-input` / `--resume`). This proves the diagnostic
cannot query saved threads, not that every resumed thread would escape. No original
finding was refuted. Saved resumes now refuse without rewriting the note or probing
a fresh session; an explicit `--fresh` succeeds.

Agent decision (2026-11-26, yolo): refuse saved Codex resumes with an explicit --fresh recovery. Why: the CLI exposes no saved-thread policy diagnostic. Alternatives: certify with a fresh probe (rejected: does not describe persisted history); silently replace the conversation with note context (rejected: conceals loss of conversation context).

Agent decision (2026-11-26, yolo): keep early preflight and add final validation after routing. Why: the final environment and model are only known inside the shell launcher. Alternatives: pin the operator home (rejected: defeats the selected worker environment); move routing into command generation (rejected: duplicates routing lifecycle and receipt ownership).

Sibling search: checked nearby permission-profile launchers and config/credential
readers. BF-MWX8OEB5W1VI tracks Socrates computing credential denies before routing,
without the relocated Codex auth path. BF-MWX8YRR8K51H tracks the lexical backlog.dir
writable root when a configured backlog folder is an internal symlink. Both are
code-traced siblings; neither runtime is expanded here.

Security review remains mandatory. This branch proposes closure conditional on CI
and personal operator review/merge; it must not be auto-merged. Lesson: none.
