---
id: T-MX5XXSN75LTP
title: Confine the orbit pm mint worker's writes to its draft with launch flags or a guard, not only its prompt
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23788-6128-7833-a4ba-835c0f91013f, usage: { input: 100977, cache_read: 3968128, output: 17079 }, context_pct: 47.4 }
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

## Diagnosis

On parent `afeb4d9ef6ee`, `node --test --test-name-pattern='confines the mint worker' tests/pm-mint.test.mjs`
exited 1. Claude returned `acceptEdits`; Codex returned no approval policy or filesystem profile.
Hypothesis before the fix: `ops/pm_mint.mjs:133–152` configures the process in the main checkout without
receiving a job directory, so the provider has no job-specific write policy to enforce. A Claude guard that
accepts the draft and rejects a repository file, and a parsed Codex profile granting only the job directory
write access, would confirm the launch is the cause. A refusal of the draft with those controls would refute
their sufficiency.

Confirmed in scratch fixtures. Claude Code 2.1.331, driven by local tool responses, read the repository,
wrote `draft.md` and refused the repository write. Its inline Edit rule needs the working-directory
anchor `./draft.md`. With the launcher's profile, `codex sandbox` 0.173.0 copied repository text into the
draft and returned “Operation not permitted” for the repository write, both with a nested and an external
job directory. Binding the write grant to the job working directory also handles literal brackets in paths.
The AC1 check passed all 16 tests, including the monitor dry run and the missing-draft failure.
The nearby batch mint consumes a supplied plan and starts no drafting worker.

Agent decision (2026-12-03, yolo): Reuse the Markdown edit guard for Claude and a named read-only profile for Codex. Why: both enforce an explicit grant while preserving repository research. Alternatives: enable the interactive PM guard (rejected: its writable root is the ideas folder); run workspace-write from the main checkout (rejected: it grants writes to the checkout).
