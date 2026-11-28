---
id: BF-MWX8YRR8K51H
title: Canonicalise the Codex seedling backlog writable root when its folder is a symlink
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A registered seedling backlog worktree whose configured backlog directory is an internal symlink opens under the canonical writable root; a named regression fails on the parent and passes after the fix, while a link escaping the worktree is refused.
    check:
      command: node --test tests/ops-brainstorm.test.mjs tests/brainstorm-codex-walls.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  effects:
    writes: [ops/brainstorm.mjs, tests/ops-brainstorm.test.mjs, tests/brainstorm-codex-walls.test.mjs]
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: plugin/lib/paths.mjs }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
  consequence: high
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2172c-feab-70f3-bc85-f2cc5265e114, usage: { input: 92453, cache_read: 3189888, output: 12514 }, context_pct: 44.5 }
---

The seedling ideas root is canonicalised by BF-MW3DJIGHR527, but backlog.dir still comes from containedPath, which validates through symlinks then returns the lexical path. An internal symlink in a configured builtin-backlog folder therefore remains a writable root with a symlink component, which the real Codex CLI refuses. Reproduce with a scratch registered backlog worktree, retain containment checks and use the canonical path in the policy. Personal security review required.


Found during BF-MW3DJIGHR527 sibling search. `containedPath` resolves a path for
containment but returns `resolve(root, value)`; both backlogWorktree and the command
path assign that result directly to `backlog.dir`. The ideas-root real-CLI probe
confirmed Codex refuses writable roots with symlink components. This exact backlog
launch has only been traced in code, not run.

## Tests that prove it

Follow templates/kinds/bugfix.md. Write and run a failing named regression on the
parent using a scratch registered builtin-backlog worktree with a symlink to an
internal folder. Verify canonical writable roots and a successful seedling command.
Add an escaping-link failure case proving no session starts; do not weaken
containedPath. Real CLI probes use a scratch HOME/CODEX_HOME with no login and no
model turn. Record the hypothesis before fixing, consult the routed design map and
search for remaining siblings. The operator personally reviews this security change;
it is not auto-merged on green CI.

Minted by the execution agent under the operator’s yolo found-work grant; the CLI’s
standalone provenance is retained.

## Investigation

Parent `b65e1d233c37dcaf0be3f689180eb5377885070d`, before the implementation change:
`node --test --test-name-pattern='symlinked seedling backlog' tests/ops-brainstorm.test.mjs`
failed two of three cases. The generated grant omitted the real `docs/tasks` path.
With scratch HOME and CODEX_HOME, the installed Codex `debug prompt-input` refused
the command during Seatbelt preparation because the writable root `docs/backlog`
contained a symlink component. The escaping-link case passed with zero Codex calls.

Root-cause hypothesis before fixing: `plugin/lib/paths.mjs:9-13` checks the resolved
target but returns the lexical path. Both worktree preparation (`ops/brainstorm.mjs:270`)
and command reconstruction (line 818) store it. At line 423 the policy builder uses
that spelling for both the grant and Markdown denies. If the grant uses the checked
canonical target, the real preflight should return a command and the escaping case
should still be refused. Either outcome changing in the opposite direction would
refute the hypothesis.

Confirmed with the same three cases after the fix. The policy now grants
`docs/tasks` and applies the Markdown denies there. The installed client returns
the seedling command under a scratch HOME and CODEX_HOME without login or a model
turn. An escaping link in the registered worktree still produces no command, note
or Codex call. Both creation and reopening use the same prepared backlog path.

Agent decision (2026-11-26, yolo): canonicalise the seedling backlog in its shared preparation step and recheck the target before constructing the policy. Why: the lock prepares missing folders and both entry points need a contained canonical directory. Alternatives: change containedPath globally (rejected: other callers rely on lexical paths); canonicalise only the write grant (rejected: the Markdown denies would still name the alias).

Sibling search: the ideas and temporary roots are already canonical, and the
post-routing check uses the generated policy. The host lander's lexical Git path
filter is tracked separately as BF-MWXCPRALNLO3. Closure requires the operator's
personal security review.
