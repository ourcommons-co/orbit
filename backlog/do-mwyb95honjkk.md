---
id: DO-MWYB95HONJKK
title: Say when a session mints in place and when it hands the idea to the interview
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: [NF-MWYB9589QOU9]
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "The orbit-mint skill and the operations list tell a session which path to take: mint in place with `orbit mint --from` when it has read the code, can cite its evidence, has no open operator decision and the work is not found work inside an execution task; hand the idea to the interview otherwise. The list's Mint row names the command, docs/AGENT-REFERENCE.md's table is rendered from it, and the command exists in bin/orbit."
    check:
      command: "grep -q 'orbit mint --from' plugin/skills/orbit-mint/SKILL.md && grep -q 'orbit mint' plugin/lib/operations.mjs && grep -q 'orbit mint' docs/AGENT-REFERENCE.md && grep -q 'mint)' bin/orbit && node --test tests/operations-list.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "AGENTS.md's rules for agents say in one sentence that a mint the operator asked for includes its push and pull request through `orbit mint --from`, and that the merge still waits for yolo or the operator; docs/OPS-MENU.md's MINT section says the same of the two paths and points at docs/research/lean-mint-path.md."
    check:
      command: "grep -q 'orbit mint' AGENTS.md && grep -q 'orbit mint --from' docs/OPS-MENU.md && grep -q 'research/lean-mint-path.md' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: docs/research/lean-mint-path.md }
    - { kind: path, ref: bin/orbit, from: NF-MWYB9589QOU9 }
    - { kind: path, ref: plugin/skills/orbit-mint/SKILL.md }
    - { kind: path, ref: plugin/lib/operations.mjs }
  outputs:
    - { kind: doc, ref: plugin/skills/orbit-mint/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/lib/operations.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/AGENT-REFERENCE.md, ac: [AC1] }
    - { kind: doc, ref: AGENTS.md, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC2] }
  effects:
    writes: ["plugin/skills/orbit-mint/SKILL.md", "plugin/lib/operations.mjs", "docs/AGENT-REFERENCE.md", "AGENTS.md", "docs/OPS-MENU.md", "tests/operations-list.test.mjs"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f57-0b26-7f01-b25a-a50c14133467, usage: { input: 66173, cache_read: 872704, output: 5778 }, context_pct: 16.2 }
---

Once `orbit mint --from` exists (NF-MWYB9589QOU9), nothing a session reads tells it when to use it. The operations
list every session gets at start still says "Mint a task: run `orbit backlog new`", and the orbit-mint skill
describes only filling a placeholder or minting found work. This task writes the rule into the places sessions and
the operator read. It changes wording only; the one file that is not prose, plugin/lib/operations.mjs, is the
source the operations list and docs/AGENT-REFERENCE.md's table are rendered from.

Source: EN-MWYA6U6MHA3B (docs/research/lean-mint-path.md, decisions d and e). Minted as found work by that task's
session.

## What the docs must say

**Mint in place** (`orbit mint --from <draft>`) when all hold:

1. The session has read the code the task touches and can cite its evidence.
2. No decision in the task is the operator's and still open. One the operator gave in this session is copied in as
   an `Operator decision` line.
3. The work is not found work inside an execution task: that still lands in the task's own pull request.
4. The operator asked for the mint, or the session's rules let it mint.

**Hand the idea to the interview** (Ops MINT today; Seedling once EN-MW1GTTDN5FST lands) when the idea has no
research behind it, when what done looks like is not settled, when a decision is the operator's, or when the session
has not read the target's code. A headless session cannot ask and routes instead.

**Consent.** A mint the operator asked for includes its push and pull request: a task is on the backlog only once
it is on `origin/<base>`. The merge is separate and waits for yolo or the operator. Found work, BATCH units
(`authorisation.mint`) and `orbit morse propose-mint` are unchanged.

**How.** The session writes the draft in its own worktree or a scratch folder, never in the mint worktree, and
never runs `cd` or `git -C` against that worktree (the hold scan, ops/agent_holds.mjs). A failed check or a CI
failure is repaired by correcting the draft and running the command again, which resumes its own attempt. Where
EN-MWYBQFJRRI8X has landed, say that `--repo` pushes and opens the pull request in another repository on the
session's own grant and lands only under that repository's yolo; where it has not, do not describe `--repo`.

## Where

- plugin/skills/orbit-mint/SKILL.md: a short section on the two paths. The skill's text is also the body of the
  Ops MINT brief (ops/backlog_mint_brief.mjs reads it), so the wording must read correctly there too.
- plugin/lib/operations.mjs: the Mint row's commands and example; tests/operations-list.test.mjs pins the list and
  the rendered table in docs/AGENT-REFERENCE.md.
- AGENTS.md, "Rules for agents": one sentence beside "Push, open a pull request, merge and run `orbit update` only
  when the operator asks."
- docs/OPS-MENU.md, where MINT and "Landing consent in the mint interview" are described.

Use the command's flags as NF-MWYB9589QOU9 built them; if a name differs from this task's text, the code wins.

## Tests that prove it

tests/operations-list.test.mjs already fails when the rendered table and the list disagree; extend it for the new
row. tests/operator-docs.test.mjs pins the operator-facing docs: run it after the OPS-MENU.md change. Each check
above pairs a grep for the claim with a grep or test of the code it describes.

## Decisions carried from EN-MWYA6U6MHA3B

Operator decision (2026-11-27): Spike first: an RS task that settles the open questions and then mints the build tasks, rather than building the command now.

Operator decision (2026-11-27): Session's push grant is enough: outside yolo the lean command pushes and opens the pull request without a separate consent prompt, and merges only under yolo or a standing grant.

Agent decision (2026-11-27, yolo): the rule is written into AGENTS.md as one sentence, not left to the skill alone. Why: AGENTS.md's "only when the operator asks" is the rule a session weighs a push against, so the exception that a requested mint includes its push must stand beside it. Alternatives: the skill only (rejected: a Codex or Mirror session keeps its rules from AGENTS.md, not from a Claude skill); a new docs page (rejected: nothing would lead a session to open it).

Agent decision (2026-12-01, yolo): document the shipped single-repository mint flags and retain Ops MINT as the current interview path, marking Seedling as proposed. Why: the command parser and current menu establish the available interfaces. Alternatives: document --repo now (rejected: the parser does not accept it); make Seedling the current path (rejected: the replacement has not landed).

Agent decision (2026-12-01, yolo): identify Morse proposals as retired rather than document propose-mint as an available command. Why: docs/MORSE.md records retirement and bin/orbit has no Morse dispatch. Alternatives: describe the old command as current (rejected: violates docs-accurate); restore Morse (rejected: outside this wording-only task).
