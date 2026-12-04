---
id: EN-MWYBQFJRRI8X
title: "Extend orbit mint --from to another repository, a branch it did not start and several drafts"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [NF-MWYB9589QOU9]
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit mint --from <draft> --repo <main checkout>` lands in another adopted project from a session elsewhere, reading the target's config, backlog, hooks and yolo state and none of the session's own project's. It pushes and opens the pull request in the target on the session's grant, with no prompt, whatever the target's yolo state. Target in yolo: it then lands as NF-MWYB9589QOU9 does. Target not in yolo: it stops at the open pull request, applies no label, never merges, and its last line says no merge was requested. The yolo state of the session's own project changes neither case. It refuses a target that is the installed copy of Orbit, a path that is not a main checkout of an adopted project, and a target not on the built-in backlog."
    check:
      command: "test -f tests/mint-land.test.mjs && grep -q -e '--repo' tests/mint-land.test.mjs && grep -q 'no merge was requested' tests/mint-land.test.mjs && node --test tests/mint-land.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`--pr <n>` repairs a branch this session's attempt record does not know: the branch is the pull request's head, the id is the task file's, the file is replaced from the draft, the checks run again and a second commit is pushed without force. It refuses a pull request that is merged or closed, whose head is not a `chore/mint-*` branch, or whose diff holds anything but task files under the backlog folder."
    check:
      command: "test -f tests/mint-land.test.mjs && grep -q -e '--pr' tests/mint-land.test.mjs && node --test tests/mint-land.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A repeated `--from` lands several drafts as one pull request, each with its own id, and a draft may name an earlier draft of the same run in its `depends_on` through a documented placeholder that the command replaces with the allocated id. One failing draft lands none of them."
    check:
      command: "test -f tests/mint-land.test.mjs && grep -q 'depends_on' tests/mint-land.test.mjs && node --test tests/mint-land.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md and `orbit mint --help` (lib/operator-help.mjs) describe `--repo` with its push and landing rule, `--pr` and the repeated `--from`; changelog.d/en-mwybqfjrri8x.md says what the next `orbit update` adds."
    check:
      command: "grep -q -e '--repo <' lib/operator-help.mjs && grep -q 'orbit mint --from' docs/CONFIG.md && grep -q -e '--pr <' docs/CONFIG.md && test -f changelog.d/en-mwybqfjrri8x.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: docs/research/lean-mint-path.md }
    - { kind: path, ref: ops/mint_land.mjs, from: NF-MWYB9589QOU9 }
    - { kind: path, ref: lib/backlog-land.mjs, from: NF-MWYB9589QOU9 }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: ops/stranded_tasks.mjs }
  outputs:
    - { kind: path, ref: ops/mint_land.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/mint-land.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC4] }
    - { kind: path, ref: lib/operator-help.mjs, ac: [AC4] }
    - { kind: path, ref: changelog.d/en-mwybqfjrri8x.md, ac: [AC4] }
  effects:
    writes: ["ops/mint_land.mjs", "tests/mint-land.test.mjs", "docs/CONFIG.md", "lib/operator-help.mjs", "changelog.d/en-mwybqfjrri8x.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.992635, session: c8741941-e84d-44a0-be2e-d1d1d45522e5, usage: { input: 186, cache_creation: 200963, cache_read: 13873834, output: 80471 }, context_pct: 21.5 }
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence and a complex task; it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

`orbit mint --from` (NF-MWYB9589QOU9) lands one draft in the session's own repository. The event the idea came
from was a session in one project minting a task into another: its Write into the other project's worktree was
refused ("a worktree no session owns", plugin/lib/rule-guard.mjs), because the claim hook only claims worktrees of
the repository the session works in, and the operator finished the landing by hand (pull request #1568). This task
adds that case, and two smaller ones the first version leaves out.

Source: EN-MWYA6U6MHA3B (docs/research/lean-mint-path.md, decisions a, b and d). Minted as found work by that
task's session.

## What to build

- **`--repo <main checkout>`.** Everything the command reads comes from the target: its config, backlog folder,
  base branch, git hooks and yolo state (`autonomy` on the target's main checkout). The session's own project
  contributes only the draft.
- **The push and landing rule for another repository** (AC1). The session's push grant carries across: the
  command pushes and opens the pull request in the target with no prompt. The landing is the target's: a merge, or
  under a lander the `ready-to-land` label, only where the *target* is in yolo. Elsewhere the pull request stays
  open for that project's operator.
- **`--pr <n>`** for a session that did not start the attempt (AC2), with or without `--repo`.
- **Several drafts** (AC3), for a small initiative minted at once.

## Edge cases

- `--repo` names a worktree, not the main checkout: refuse and name the main checkout.
- `--repo` names the session's own repository: behave exactly as with no `--repo`.
- The target's hooks refuse the commit (a pre-commit that needs an install the mint worktree does not have):
  print the hook's output, remove the worktree and the branch, exit non-zero.
- The session's transcript must carry no `cd` and no `git -C` into the target: the command prints paths, never a
  command line that would make the session hold the target's worktree (ops/agent_holds.mjs).
- Two drafts that name each other: refuse the cycle before cutting.
- `--pr` on a pull request whose branch another live session's attempt record holds: refuse while that attempt is
  running.

## Tests that prove it

Extend tests/mint-land.test.mjs with two fixture projects in one temporary HOME, one in yolo and one not, each
with a bare `origin` and its own recording pre-commit hook: assert whose hook ran, whose origin received the
branch, that both received a pull request, and that only the project in yolo was landed. Run each case with the
session's own project in yolo and not, to prove its state is never read. Assert on refs and recorded `gh` calls. No test
contacts GitHub.

## Decisions carried from EN-MWYA6U6MHA3B

Operator decision (2026-11-27): Spike first: an RS task that settles the open questions and then mints the build tasks, rather than building the command now.

Operator decision (2026-11-27): Session's push grant is enough: outside yolo the lean command pushes and opens the pull request without a separate consent prompt, and merges only under yolo or a standing grant.

Operator decision (2026-11-27): Let the session's push grant carry across repositories: with `--repo` the lean command pushes and opens the pull request in the target on the session's own grant, with no prompt, as it does in the session's own repository.

The landing rule is not part of that decision and stays as NF-MWYB9589QOU9 has it: only under the target
repository's yolo. An earlier version of this task gated the push itself on the target's yolo; the operator
widened it on 2026-11-27 after reading the research note.

## Clean-slate verification (2026-11-30)

Remains TODO. ops/mint_land.mjs still parses only from/check/json, with a single string from; it has no --repo or --pr option and no repeated-draft allocation or placeholder resolution. lib/operator-help.mjs still documents the single-draft form. Existing mint-land tests and broad greps are not evidence for the missing interfaces; AC1–AC4 are not all met. Keep the criteria and implementation scope unchanged.

## Agent decisions (2026-12-04)

Agent decision (2026-12-04, yolo): the placeholder for another draft of the same run is `MINT-ID-<n>` (`mint-id-<n>` in filenames), n counted from 1 in `--from` order, usable in depends_on and text; any draft of the run may be named, and cycles (a draft naming itself included) are refused before cutting. Why: it extends the existing `MINT-ID` own-id placeholder with no new syntax to learn. Alternatives: a draft-file-name placeholder such as `MINT-ID(second.md)` (rejected: breaks when drafts are renamed or live in different folders); allow naming only earlier drafts (rejected: the edge case asks for cycle refusal, which implies forward names, and refusing them adds no safety).
Agent decision (2026-12-04, yolo): with `--repo` naming another repository, attempt records live in the target's `.orbit` state folder and the target's checks, hooks and yolo lookup run with the session's `ORBIT_*` variables removed (ORBIT_HOME kept), so a task minted across repositories records operator provenance rather than the session's drain or chain unit. Why: the criterion says none of the session's own project is read, and a drain id of one project would put the task in a drain scope of another. Alternatives: keep ORBIT_STATE_DIR for the record (rejected: it is the session's project's state folder); carry the drain origin across (rejected: the drain's scope is its own project's initiative).
Agent decision (2026-12-04, yolo): `--pr` with several task files maps drafts to files by each draft's `id` field; with one file and one draft no id is needed. Why: the stamped id is otherwise ignored in a draft, so it is free to name the task replaced, and order in a diff is not meaningful. Alternatives: map by `--from` order against sorted file names (rejected: silent mismatch replaces the wrong task); refuse `--pr` for several files (rejected: leaves a multi-draft run's PR unrepairable by another session).
Agent decision (2026-12-04, yolo): the attempt record gains a `tasks` list, keeping `id`, `file` and `stamps` as the first task's, and older single-draft records are read as a run of one. Why: `orbit pm mint` reads `id` from the `--json` record, and an attempt in flight across an update must still resume. Alternatives: replace the fields with `tasks` only (rejected: breaks ops/pm_mint.mjs); a separate record format for several drafts (rejected: two resume paths to keep in step).
