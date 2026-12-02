---
id: T-MX5XXSN75LTP
title: Confine the orbit pm mint worker's writes to its draft with launch flags or a guard, not only its prompt
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A test in tests/pm-mint.test.mjs shows the single-task mint worker's launch confines its writes to its job folder for each provider that can express it (the Claude and Codex invocations `workerInvocation` builds), fails on the code before the fix and passes after it. A provider whose CLI cannot express the limit is named in the test and in docs/PM.md as unconfined."
    check:
      command: "grep -q 'confines the mint worker' tests/pm-mint.test.mjs && node --test tests/pm-mint.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/pm_mint.mjs }
    - { kind: path, ref: plugin/lib/pm-guard.mjs }
    - { kind: doc, ref: docs/PM.md }
  outputs:
    - { kind: path, ref: ops/pm_mint.mjs, ac: [AC1] }
    - { kind: path, ref: tests/pm-mint.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/PM.md, ac: [AC1] }
  effects:
    writes: [ops/pm_mint.mjs, tests/pm-mint.test.mjs, docs/PM.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
---

Found by RS-MX5W0IM196U1 (docs/research/skills-and-roles.md, "The roles"). `orbit pm mint` starts a detached
headless worker to draft one task. Its only boundary is a sentence in its prompt.

What the code does today (ops/pm_mint.mjs):

- `buildSingleMintPrompt` tells the worker "Do NOT edit any repository files" and to write only the draft file.
- `workerInvocation` starts Claude as `claude -p <prompt> --permission-mode acceptEdits …` with the main checkout
  as its working folder, Codex as `codex exec --json --ephemeral -C <main> <prompt>` with no sandbox flag (the
  operator's own config decides), and Antigravity with `--dangerously-skip-permissions`.
- `mintWorkerEnv` deletes `ORBIT_SESSION_ROLE` (BF-MX3XHVVFGC02), so the PM guard, which would have confined the
  write, is off for the worker. That fix was right: with the role set the guard refused the draft itself.

So a worker that ignores its prompt can edit any file in the main checkout, which AGENTS.md keeps clean and on the
base branch. Nothing shows this has happened; the draft's landing takes only the one file (ops/mint_land.mjs). The
gap is that the boundary is prose, where every other role's boundary is a sandbox, a guard or a tool list.

Wanted: the launch itself confines the write. For Claude that is the worker's settings or tool list (an allow rule
for the job folder and a deny for edits elsewhere); for Codex a read-only sandbox with the job folder as its one
writable root. Where a provider's CLI cannot express it, say so in docs/PM.md and in the test instead of implying a
limit that is not there. Keep the worker able to read the whole repository: it researches before it drafts.

## How

Reproduce first: a test that reads `workerInvocation`'s argv for Claude and Codex and fails because nothing in it
limits writes. Then fix, and run the test again. Check the worker still writes its draft (the existing
"single-task pm mint" tests) and that a write outside the job folder is refused, by the argv's own terms.

## Tests that prove it

- tests/pm-mint.test.mjs: the new test named in AC1, over `workerInvocation`'s returned command and arguments for
  each provider, beside the existing "single-task pm mint worker strips ORBIT_SESSION_ROLE" test.
