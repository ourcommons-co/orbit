---
id: T-MW3FIT16GT1W
title: "Close a seedling shell's other routes to a GitHub token: git's credential store, a token in a Codex config, and Linux's Secret Service"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [T-MW3FISJT0JGS]
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A fake token in ~/.git-credentials or $XDG_CONFIG_HOME/git/credentials cannot be read by a seedling's shell or Read tool, for Claude and for Codex."
    check:
      command: "[ \"$(grep -c 'git credential store is denied to a seedling' tests/ops-brainstorm.test.mjs)\" -ge 2 ] && node --test --test-name-pattern='git credential store is denied to a seedling' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: regression-test
    text: "A token under shell_environment_policy.set in a Codex config does not reach a seedling's shell, or the launch refuses and names it, and a test pins that against the real CLI where it is installed."
    check:
      command: "grep -q 'a token set in a Codex config does not reach a seedling' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "On Linux, whether a sandboxed seedling shell can read a throwaway Secret Service item is tested and recorded in the pull request; if it can, the launch closes the route or the operator's option is named. The test skips where no Secret Service runs. docs/research/seedling-sandbox.md records the route and its state: closed, open with the operator's option, or not tested because no machine with a Secret Service ran it. Review item: the check proves the test exists and the route is recorded; the result itself is in the pull request."
    check:
      command: "grep -q 'seedling shell cannot read a Secret Service item' tests/brainstorm-codex-walls.test.mjs && grep -q 'Secret Service' docs/research/seedling-sandbox.md && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/brainstorm-codex-walls.test.mjs, ac: [AC2, AC3] }
    - { kind: doc, ref: docs/research/seedling-sandbox.md, ac: [AC3] }
  effects:
    writes: [ops/brainstorm.mjs, tests/ops-brainstorm.test.mjs, tests/brainstorm-codex-walls.test.mjs, docs/OPS-MENU.md, docs/research/seedling-sandbox.md, changelog.d/t-mw3fit16gt1w.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## Review note (2026-11-27, checked at 086665a8)

All three routes are still open: `CREDENTIAL_FILES` (ops/brainstorm.mjs lines 132-135) names neither git credential
file; `codexShellExcludes` (about 495-502) reads only `exclude`, never `set`, and the routed final check (about
662-675) has the same blind spot; `~/.codex/config.toml` is not denied to the shell.

AC3 could pass by skipping: on this Mac and on the CI runners no Secret Service runs, and the capability catalogue
has no way to send a task to a machine that has one. So AC3 now also requires docs/research/seedling-sandbox.md to
record the route and its state, which is checkable anywhere, and the result itself is a review item. If no Linux
machine with a Secret Service is available to the worker, it records "not tested" there with the operator's option
and says so in the pull request; it does not guess a result.

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route T-MW3FIT16GT1W ops --detail "access: the operator reviews this credential wall personally; pull request
#<n> is green"`) instead of queueing the merge.

AC1's check counts two named tests (the shell and the Read tool) and runs them by name. All three checks fail
today. Files this task creates: changelog.d/t-mw3fit16gt1w.md. `consequence: high`, `complexity: consequential`.
T-MW3FISJT0JGS and BF-MWXCEF9Z925D edit the same list and the same tests: no prerequisite among them; whichever
lands later merges `origin/main` first.

Found while closing BF-MW3DJI45M3EV, which closed three routes to the gh token on macOS. These remain, each with what was tested.

- **git's credential store.** `CREDENTIAL_FILES` does not name `~/.git-credentials` or `$XDG_CONFIG_HOME/git/credentials`, where `git credential-store` keeps a token in plain text. Read from the list; not run.
- **A token in a Codex config.** Tested on codex-cli 0.166.0 with a fake value: `shell_environment_policy.set.GH_TOKEN` in config.toml reaches `codex sandbox` despite `exclude`, since `set` is applied after it. `~/.codex/config.toml` is also readable by the shell, so a token written there is exposed either way.
- **Linux.** gh's keyring on Linux goes through the Secret Service over D-Bus, not a file, so a file deny may not reach it. Not tested: BF-MW3DJI45M3EV proved the keychain wall on macOS only.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

Tests: only fake values and throwaway items, in a temporary HOME; tests/helpers/seedling-sandbox.mjs runs the real sandboxes with no login.

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done T-MW3FIT16GT1W) on the pull request branch before routing (ops/backlog_cli.mjs route T-MW3FIT16GT1W ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.
