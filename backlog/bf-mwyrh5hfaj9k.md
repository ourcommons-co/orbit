---
id: BF-MWYRH5HFAJ9K
title: Refuse memory capture when the project's memory folder is missing, instead of creating a stranded store
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as found: `orbit memory inbox-add` with a memory folder that does not exist (a `--memory-dir` that is absent, or the default folder under a HOME that has none) exits non-zero with `memory dir does not exist`, and leaves no folder, lock or repository behind. Today it exits 0 after creating the folder. A named test in tests/memory-inbox-add.test.mjs, 'a missing memory folder is refused and not created', covers the row-only form and the `--topic-file` form. Run it against the parent once to prove it fails there."
    check:
      command: "d=$(mktemp -d) && printf -- '---\\nname: probe\\ndescription: probe lesson\\nmetadata:\\n  type: reference\\n---\\nbody\\n' > \"$d/draft.md\" && ! node plugin/scripts/memory-inbox-add.mjs --memory-dir \"$d/absent\" --topic-file \"$d/draft.md\" --section Reference --file probe.md --name probe --hook 'When the probe is needed' >/dev/null 2>&1 && test ! -e \"$d/absent\" && grep -q 'a missing memory folder is refused and not created' tests/memory-inbox-add.test.mjs && node --test --test-name-pattern='missing memory folder is refused' tests/memory-inbox-add.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The refusal says what to do: it names the folder it looked in and that the folder is derived from HOME (or CLAUDE_CONFIG_DIR) and the main checkout, so a session under another home, a fresh clone or a second device can tell why its capture did not land. docs/MEMORY.md says a capture needs the project's memory folder to exist. Existing captures into an existing folder, with and without `--topic-file`, behave as before."
    check:
      command: "grep -q 'memory dir does not exist' plugin/scripts/memory-inbox-add.mjs && node --test tests/memory-inbox-add.test.mjs tests/memory-workflow-contract.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/scripts/memory-inbox-add.mjs }
    - { kind: path, ref: plugin/lib/state.mjs }
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
  outputs:
    - { kind: interface, ref: "orbit memory inbox-add refuses a missing memory folder before any write", ac: [AC1, AC2] }
  effects:
    writes: [plugin/scripts/memory-inbox-add.mjs, tests/memory-inbox-add.test.mjs, docs/MEMORY.md, backlog/bf-mwyrh5hfaj9k.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 3.147348, session: 318fe2f5-b1a8-411c-88e6-4d4662501c02, usage: { input: 578, cache_creation: 94847, cache_read: 1541513, output: 17185 }, context_pct: 10.8 }
---

`orbit memory inbox-add` is meant to refuse a memory folder that does not exist: `addLockedInboxRow` in
plugin/scripts/memory-inbox-add.mjs returns `memory dir does not exist`, and plugin/scripts/memory-init.mjs says
Orbit "never creates the folder itself: Claude Code owns its path". The refusal is never reached. `addInboxRow`
first takes its gate lock with `withLock(join(dir, 'MEMORY.inbox.lock.gate'), ...)`, and `acquireStateLock` in
plugin/lib/state.mjs begins with `mkdirSync(dirname(file), { recursive: true })`, which creates the folder. The
command then makes that new folder its own git repository, publishes the lesson there and exits 0.

So a capture run where the resolver points at a folder nobody uses reports success and the lesson is stranded:
no Claude session loads that folder and no consolidation drains it. The resolver
(plugin/lib/claude-paths.mjs) derives the folder from HOME and the main checkout, so this happens under a worker
home (Antigravity's headless and BATCH turns run under a dedicated HOME, lib/antigravity-adapter.mjs), in a
fresh clone and on a second device.

Found by RS-MWYQGMYGSYXB. The offline probe docs/research/project-memory-delivery/fixture.test.mjs, test
"capture under a worker home never reaches the project's store", shows it: exit 0, and the lesson under the worker
home. That test accepts a refusal too, so it keeps passing once this is fixed.

Root-cause hypothesis: the existence check sits inside the function the gate lock wraps. Confirming evidence: the
check command of AC1 exits 0 today and leaves `absent/` behind, holding `.git` and `MEMORY.inbox.md`. The smallest
fix checks that the folder exists before taking the gate lock. Whether a worker under another home should instead
be given the operator's folder (an exported `CLAUDE_CONFIG_DIR`, or the project-memory design in
docs/research/project-memory-delivery.md) is that design's question, not this task's.

## Cause

Confirmed as hypothesised. `addInboxRow` (plugin/scripts/memory-inbox-add.mjs) took the gate lock,
`withLock(join(dir, 'MEMORY.inbox.lock.gate'), ...)`, before `addLockedInboxRow` ran its existence check, and
`acquireStateLock` (plugin/lib/state.mjs) opens with `mkdirSync(dirname(file), { recursive: true })`: the gate
file's parent is the memory folder, so the lock's acquisition created it and the check inside the lock always
found it present.

Evidence, on the parent commit (0aebc656): the `--topic-file` form against `--memory-dir <tmp>/absent` exited 0
and left `absent/` holding `.git`, `MEMORY.inbox.md` and the topic; the row-only form exited 1 with the wrong
reason (`topic file does not exist: <tmp>/absent/probe.md`) and left an empty `absent/` behind. The regression
test 'a missing memory folder is refused and not created' (tests/memory-inbox-add.test.mjs), run before the fix
with `node --test --test-name-pattern='missing memory folder is refused' tests/memory-inbox-add.test.mjs`, failed
on exactly that: `row-only form: names the folder it looked in`, actual stderr `topic file does not exist`.

Fix: the existence check moved out of the locked function to `addInboxRow`, before the gate lock, so no lock, folder
or repository is made for an absent folder; the refusal (`memory dir does not exist: <dir>`, exit 1 as before) now
also says the folder is derived from HOME (or `CLAUDE_CONFIG_DIR`) and the main checkout, that Claude Code creates
it and Orbit never does, and that `orbit memory dir` prints the one a capture would use. After the fix the same
test passes, and the research probe (docs/research/project-memory-delivery/fixture.test.mjs, "capture under a
worker home") reports `refused`. Siblings: `memory-swap.mjs` also takes a gate lock in the folder, but only after
`preflight` has refused an absent folder (no proposal), so it does not create one; no other caller found.

## Agent decisions

- Agent decision (2026-11-27, yolo): rewrote the existing test 'orbit memory inbox-add publishes a worktree draft using only a fresh temporary HOME' to create the derived folder first (as Claude Code does) and renamed it accordingly. Why: it asserted the folder starts absent and the capture exits 0, which is the bug itself; with the folder made first it still covers the default-folder publication through `bin/orbit`. Alternatives: delete the test (rejected: loses the only coverage of publication into the resolver's default folder under a fresh HOME); keep it unchanged and have the fix create the folder under an explicit HOME (rejected: creating the folder is the stranded-store behaviour this task removes).
- Agent decision (2026-11-27, yolo): the missing-folder refusal keeps exit 1. Why: the check returned 1 before the fix, and the memory tooling's exit classes reserve 1 for usage and row errors, 2 for capture refusals and lock failures, 3 for writes; a destination that does not exist is a usage error. Alternatives: exit 2 (rejected: 2 means the topic or lock refused a well-formed request, which this is not); a new exit 4 (rejected: callers and docs enumerate 0 to 3, and nothing needs the distinction).
