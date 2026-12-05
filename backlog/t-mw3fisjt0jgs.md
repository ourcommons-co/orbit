---
id: T-MW3FISJT0JGS
title: "Deny a relocated Claude login to a seedling: CLAUDE_CONFIG_DIR moves the credentials file the wall names by a fixed path"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MWXCEF9Z925D]
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With CLAUDE_CONFIG_DIR set, the credentials file under it is denied to a seedling's shell and Read tool, for Claude and for Codex, and the default path stays denied. The same holds for `CLAUDE_SECURESTORAGE_CONFIG_DIR`, which Claude Code prefers for the credentials file. A value the walls cannot name refuses the launch, and the default location counts as no relocation. At least four tests named 'relocated Claude login is denied to a seedling: ...' in tests/ops-brainstorm.test.mjs prove the shell wall, the Read rules, the Codex profile and the refusal."
    check:
      command: "[ \"$(grep -c 'relocated Claude login is denied to a seedling' tests/ops-brainstorm.test.mjs)\" -ge 4 ] && node --test --test-name-pattern='relocated Claude login is denied to a seedling' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/plan-limits.mjs }
    - { kind: fixture, ref: tests/helpers/seedling-sandbox.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/brainstorm.mjs, tests/ops-brainstorm.test.mjs, docs/OPS-MENU.md, docs/research/seedling-sandbox.md, changelog.d/t-mw3fisjt0jgs.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## Review note (2026-11-27, checked at 086665a8)

Still present. `CREDENTIAL_FILES` (ops/brainstorm.mjs lines 132-135) names `~/.claude.json` and
`~/.claude/.credentials.json` by fixed paths, and `credentialFiles` (155-164) follows only gh's config folder.
Two things widen what the text below says, and AC1 now names the first:

- Claude Code prefers `CLAUDE_SECURESTORAGE_CONFIG_DIR` over `CLAUDE_CONFIG_DIR` for the credentials file
  (ops/plan-limits.mjs line 111).
- `~/.claude.json` also moves under `CLAUDE_CONFIG_DIR`. Deny the moved file if it can hold a credential, and say
  in the pull request what it holds.

`aristotleProfile` uses `CREDENTIAL_FILES` directly: check it gets the same treatment. One constraint:
tests/ops-brainstorm.test.mjs (about line 2210) asserts `credentialFiles(...)` equals `CREDENTIAL_FILES` when nothing
is relocated, and a fixture sets the default location, which must count as no relocation. BF-MWXCEF9Z925D does the
same move for a relocated Codex login and names its tests 'relocated Codex login is denied to a Claude seedling: ...':
keep the names apart, and whichever of the two lands later merges `origin/main` first. T-MW3FIT16GT1W touches the
same list.

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route T-MW3FISJT0JGS ops --detail "access: the operator reviews this credential wall personally; pull request
#<n> is green"`) instead of queueing the merge.

The check counts four named tests and runs them by name; it fails today. Model them on the `walls` helper and the
gh tests beside it. Files this task creates: changelog.d/t-mw3fisjt0jgs.md. `consequence: high`,
`complexity: consequential`: a wall that, if wrong, exposes a login.

Found while closing BF-MW3DJI45M3EV. `CREDENTIAL_FILES` names `~/.claude/.credentials.json` by a fixed path, but Claude Code keeps its login under CLAUDE_CONFIG_DIR when that is set (plugin/lib/claude-paths.mjs, and ops/plan-limits.mjs reads it there). So on a machine that sets it, a seedling's shell may read the real login beside an open network. Read from the code; not run. Check it before fixing it, and say in the pull request if it does not hold. On macOS the default login is in the keychain, which BF-MW3DJI45M3EV denied; a credentials file is the fallback.

`credentialFiles` in ops/brainstorm.mjs is the place: BF-MW3DJI45M3EV does this for gh's config folder, and BF-MW3DJIGHR527 owns the same move for CODEX_HOME, so this covers Claude's only. Test with a fake file in a temporary HOME; tests/helpers/seedling-sandbox.mjs runs the real Claude sandbox and Read tool with no login.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done T-MW3FISJT0JGS) on the pull request branch before routing (ops/backlog_cli.mjs route T-MW3FISJT0JGS ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.
