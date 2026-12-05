---
id: BF-MW3DJJAYOZQ9
title: "Fix the review findings on #1128, which merged with them open: Edit and Write in a Claude seedling"
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 5
depends_on: [BF-MW3FI0Z4GTSO, BF-MW3DJJNCI3M5]
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The seedling's settings pin `disableAllHooks: false` and carry `Edit(...)` deny rules for the sandbox's denied writes, so a project's or user's `disableAllHooks: true` under yolo does not leave Edit and Write unconfined. Two tests in tests/ops-brainstorm.test.mjs prove it: 'seedling settings pin hooks on and deny edits outside: disableAllHooks false and an Edit deny rule for each denied write path' reads the generated settings, and 'seedling settings pin hooks on and deny edits outside: a real Claude session whose user settings disable hooks still refuses a Write outside' runs where the real sandbox is available (skipped elsewhere; the pull request records whether it ran)."
    check:
      command: "[ \"$(grep -c 'seedling settings pin hooks on and deny edits outside' tests/ops-brainstorm.test.mjs)\" -ge 2 ] && node --test --test-name-pattern='seedling settings pin hooks on and deny edits outside' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "The symlink race is closed or stated: a shell that swaps `*.md` symlinks in the ideas folder cannot make an unsandboxed Write overwrite a denied file, or the pull request shows what was tried and a changelog fragment (changelog.d/bf-mw3djjayozq9.md) corrects the earlier claim that there is no new place to write. The test 'symlink swapped after the edit guard: a link swapped to a denied file is refused, or the residual is documented' in tests/ops-brainstorm.test.mjs proves the outcome chosen."
    check:
      command: "grep -q 'symlink swapped after the edit guard' tests/ops-brainstorm.test.mjs && test -f changelog.d/bf-mw3djjayozq9.md && node --test --test-name-pattern='symlink swapped after the edit guard' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "docs/OPS-MENU.md and the code comment say what `|| exit 2` covers: a non-zero exit, not a timeout or disabled hooks. A UI-scoped brief no longer says there are no edit tools, and docs/UI-DESIGN.md no longer says read-only. The tests 'seedling docs say what the edit guard refusal covers' (tests/operator-docs.test.mjs) and 'brainstorm brief: a UI-scoped seedling brief names its edit tools' (tests/ui-design-flow.test.mjs) pin both."
    check:
      command: "! grep -q 'no edit tools' lib/ui-design.mjs && grep -q 'seedling docs say what the edit guard refusal covers' tests/operator-docs.test.mjs && grep -q 'a UI-scoped seedling brief names its edit tools' tests/ui-design-flow.test.mjs && node --test tests/operator-docs.test.mjs tests/ui-design-flow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: fixture, ref: tests/helpers/seedling-sandbox.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: lib/ui-design.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
    - { kind: path, ref: tests/operator-docs.test.mjs, ac: [AC3] }
  effects:
    writes: [ops/brainstorm.mjs, ops/brainstorm_brief.mjs, lib/ui-design.mjs, ops/einstein.mjs, tests/ops-brainstorm.test.mjs, tests/helpers/seedling-sandbox.mjs, tests/einstein.test.mjs, tests/ui-design-flow.test.mjs, tests/operator-docs.test.mjs, docs/OPS-MENU.md, docs/UI-DESIGN.md, docs/research/seedling-sandbox.md, changelog.d/bf-mw3djjayozq9.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.049522, session: 6891c49b-7712-49ea-ba57-2899bc7ce0b6, usage: { input: 238, cache_creation: 186420, cache_read: 16153249, output: 66328 }, context_pct: 19.8 }
route: { class: ops, detail: "access: the operator reviews this change to what a seedling can write personally; pull request #275 is green (ci-ok run 47531847332, head c05cc5c)" }
---

Work in a new branch from `origin/main` and a new pull request. The earlier instruction, to push to #1128's own
branch (`feat/en-mw2wv8nhsrbn-a-seedling-with-no-backlog-worktree-gets`) and open no other pull request, can no longer be followed: #1128 merged on 2026-11-05 (merge commit
8ac12220) with these findings open, and its branch is gone from origin. Closing this task goes in the new pull request.

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route BF-MW3DJJAYOZQ9 ops --detail "access: the operator reviews this change to what a seedling can write personally; pull request
#<n> is green"`) instead of queueing the merge.

## Review note (2026-11-27, checked at 086665a8)

Every finding below is still present:

- **One barrier.** `claudeSettings` (ops/brainstorm.mjs lines 323-350) sets no `disableAllHooks`, and its deny list
  (346) holds Read rules only. The precedent for pinning hooks on is lib/router/launch.mjs line 27
  (`disableAllHooks: false`, with `onFailure: 'block'`). `aristotleProfile` (line 379) sets `disableAllHooks: true`
  on purpose: leave it.
- **Symlink race.** `editAllowed`, lines 752-766.
- **Docs.** docs/OPS-MENU.md (about line 2857) says "any edit when the guard itself fails"; the hook (line 328) sets
  no `timeout` or `onFailure`. "No edit tools" is in lib/ui-design.mjs (about 415) and docs/UI-DESIGN.md says
  "stays read-only".
- **Smaller ones** stand: the agent guard has no `|| exit 2` (line 325), line 326 repeats `allowWrite`, Einstein's
  argv patch and the dead `sq` import are in ops/einstein.mjs.

Two entries in the project's own history apply. PHB6C6989A4CE5F4547A55-S3-WRITABLE_SET_THREE_PLACES: the Claude
write allowance, the Codex write profile and the edit guard change together, or derive from one list, so build the
new `Edit(...)` deny rules from the same list the sandbox's denied writes come from.
PHB6C6989A4CE5F4547A55-S3-EDIT_GUARD_MUST_FAIL_CLOSED: the guard refuses when it cannot resolve a path, which is
the agent-guard finding above.

The earlier claim sits in CHANGELOG.md under [Unreleased], which CI refuses to edit directly: correct it with a
fragment, changelog.d/bf-mw3djjayozq9.md, which AC2 now checks. The real-session test needs
tests/helpers/seedling-sandbox.mjs to accept a setting-sources option (it passes `--setting-sources ''` today).
The checks count or grep their named tests before running them by name. All fail today. Points: 5.
`consequence: high`, `complexity: consequential`: a second barrier on unsandboxed writes.

Shared files with other open tasks, none a prerequisite: ops/brainstorm.mjs line 346 (BF-MWXCEF9Z925D adds deny
rules there), lib/ui-design.mjs (BF-MW3DJJ51O5FS), ops/einstein.mjs (BF-MW3DJISP8OAW, BF-MWM0NUGTONU5,
EN-MW1D2UF82KQW). Whichever lands later merges `origin/main` first.

Findings from the review of #1128 (EN-MW2WV8NHSRBN) at head ad9faf17. No live Claude session was run, so claims about its runtime come from its documentation and the code. The reviewer did test one candidate and dropped it: `sandbox-exec` refused a shell hard-linking a file into the ideas folder.

- **One barrier (ops/brainstorm.mjs, around 259).** The edit guard hook is the only thing on Edit and Write, which do not run in the OS sandbox, and `permissions.deny` holds only Read rules. With `disableAllHooks: true` in a project's or user's settings under yolo, a write outside the ideas folder succeeds. Before this pull request those tools were denied in that session. Deny rules hold in yolo, so they are the second barrier.
- **Symlink race (around 514).** `editAllowed` checks the path, then the unsandboxed tool uses it, while the session's shell can create or swap `*.md` symlinks in the ideas folder. A session steered by a fetched page could loop that. Reasoned from the code, not run. The tests only cover a symlink that exists when the guard runs.
- **Overstated docs.** The docs say any guard failure refuses, but a hook timeout does not. A broken guard also leaves a no-worktree seedling unable to save its note, since the brief now names only Write and Edit.
- **Smaller:** `agent-guard` still fails open beside the new `|| exit 2`; `writable` repeats `sandboxFilesystem().allowWrite`; Einstein's `Write(...)` rule patches the argv; `sq` is a dead import in ops/einstein.mjs; docs/research/seedling-sandbox.md's rows are dated, so add a note rather than rewrite them. Fix what is cheap, and list the rest as found work.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

The findings come from one review pass with no second verification. Each says how far it was tested; check a finding before fixing it, and say in the pull request if one does not hold.

Agent decision (2026-11-05, yolo): hold #1125, #1128 and #1129 and put each review's findings in tasks rather than in the chat or as pull request comments. Why: the operator asked for these reviews while waiting, the findings bear on what a seedling can reach, and a dispatched agent reads the task file. Alternatives: merge them on green and fix later (rejected: each widens what a seedling reaches, and the tasks reserve them for the operator's review); leave the findings in the session (rejected: they would be lost with it).

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done BF-MW3DJJAYOZQ9) on the pull request branch before routing (ops/backlog_cli.mjs route BF-MW3DJJAYOZQ9 ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.

## Cause and fix (2026-12-06)

Root-cause hypothesis, stated before the fix: Edit and Write do not run in the OS sandbox, and `claudeSettings`
gave them exactly one barrier, the edit-guard PreToolUse hook. Anything that stops the hook running (a project's or
user's `disableAllHooks: true`, a hook timeout) or that changes the filesystem between the hook's judgement and the
tool's write (the session's own sandboxed shell swapping a folder for a link) lets the write land outside the ideas
folder. Confirmed if a real Claude session with the user's hooks disabled writes into the main checkout and one with
a folder link in the ideas folder overwrites a main-checkout file; refuted if Claude Code itself refused either.

Evidence (Claude Code 2.1.332, macOS, `tests/helpers/seedling-sandbox.mjs`: loopback Messages server, scratch HOME,
`--dangerously-skip-permissions`). On the parent commit be16ebf:
- user settings `{"disableAllHooks": true}`: a Write to `<main>/new.md` succeeded (ops/brainstorm.mjs `claudeSettings`
  had no `disableAllHooks` and Read-only deny rules);
- a hook that slept past its timeout let the Write through; one that exited 1 did too unless `onFailure: 'block'`;
- with hooks off, `<ideas>/escape/README.md` with `escape` a link to the main checkout overwrote `<main>/README.md`
  (`editAllowed` accepted any folder beneath the ideas folder);
- the finding held as reported except in one point: a file that is itself a symlink is refused by Claude Code's own
  Write and Edit ("Refusing to write …: it is a symbolic link"), so the race runs through a linked folder, not a linked
  note. The four new tests fail on the parent (`node --test --test-name-pattern='seedling settings pin hooks on and
  deny edits outside|symlink swapped after the edit guard' tests/ops-brainstorm.test.mjs`: 4 of 4 fail), as do the two
  AC3 tests.

Fix: the settings pin `disableAllHooks: false`; both guards carry `|| exit 2`, `timeout: 10` and `onFailure: 'block'`;
the deny list adds `Edit(...)` rules for every `denyWrite` path of `sandboxFilesystem` (one list: the guard's
folders, the edit pre-approvals and these rules all derive from it) and `Edit(/<folder>/*/*)` for each writable
folder; the edit guard allows only files directly in a writable folder, judged on the written path too, with no `..`
step. A folder swap then changes no verdict, because the written path is refused whatever it points at. Residual,
stated in docs/research/seedling-sandbox.md and changelog.d/bf-mw3djjayozq9.md: the note swapped for a link between
Claude Code's own symlink check and its write.

Agent decision (2026-12-06, yolo): close the folder-swap route by letting the edit tools write only files directly in a writable folder (guard and an as-written Edit deny rule), and state the remaining in-call window as a residual. Why: notes, split results and task files are all direct children, so nothing the briefs ask for changes, and a rule judged on the written path cannot be raced. Alternatives: document the whole race as a residual (rejected: a swapped folder reaches any `.md` file outside the denied paths, such as a CLAUDE.md under HOME); route Write through an MCP tool that opens with O_NOFOLLOW (rejected: a redesign of the seedling's write path, larger than this bugfix).
