---
id: T-MVQAUW3BAH5W
title: swap carries the live folder's .git, .gitignore and .gitattributes into the new map
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test in tests/design-map-assemble.test.mjs builds a live map folder that holds `.git/`, `.gitignore` and `.gitattributes`, assembles a candidate with current embeddings (built as the existing swap tests build theirs, so `currentEmbeddings` passes), swaps it in, and asserts that the live path now holds all three beside the new entries while the `-prev-` folder holds none of them; it then swaps the previous folder back and asserts the three moved back with it. A second case asserts `swap` refuses, moving nothing, when the new folder already has its own `.git`. Both cases fail on the parent commit and pass with the fix."
    check:
      command: node --test tests/design-map-assemble.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "docs/DESIGN-MAP.md's `swap` bullet says the live folder's `.git`, `.gitignore` and `.gitattributes` travel with the live name, so a served map that is a clone (the 'Sharing an outside map between machines' recipe) stays one across a swap and the next pull or commit shows the swap as a working-tree diff; and that a new folder with its own `.git` is refused."
    check:
      command: grep -q 'travel with the live name' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
---

Prerequisite of NF-MVPWU8SQ5NVB (open choice 1, option A, the plan's default in
docs/superpowers/plans/2026-10-27-design-map-second-machine.md, phase 0). That task makes the served map
folders git clones of private map repositories on every machine. `orbit design-map swap <new> <live>`
(ops/design_map_assemble.mjs, `swap`, lines 102 to 120 at 4dae5f19) renames the whole live folder to
`<live>-prev-<stamp>` and the assembled folder into its place. An assembled folder has no `.git`, so the first
`assemble` plus `swap` after the clone exists turns the live path back into a loose copy and the `-prev-` folder
walks off with the clone, its ignore list and its attributes. The task's AC1 cannot see this: it only checks that
`.git` exists at the time the check runs.

Evidence (2026-10-27, read in the dev copy): `swap` touches only `renameSync(live,previous)` and
`renameSync(next,live)`, with a rollback rename on failure; nothing moves repository metadata. No test in
tests/design-map-assemble.test.mjs puts a `.git` in the live folder.

Root-cause hypothesis: `swap` treats the live folder as pure map content, which was true until the sharing recipe
made the folder a repository. Confirmed by the code above; refuted only if some caller already carries `.git`,
which `grep -n '\.git' ops/design_map_assemble.mjs` shows none does.

Fix: before the final rename, move `.git`, `.gitignore` and `.gitattributes` (each only if present) from the
old live folder into the new one, and refuse before any rename when the new folder already has a `.git`. The
rollback path on a failed rename moves them back. A swap of the previous folder back into place goes through the
same code, so a rollback carries them too. After a swap the old `.git` no longer describes the `-prev-` folder;
the docs say so.

Why not option B (never swap the clone, copy the assembled paths in with `rsync --delete`): it loses `swap`'s
guarantee that a reader sees the old map or the new one and never a mix, and it changes the recipe sentence
"put in place by `orbit design-map swap`" and the follow-on `assemble` then `swap` procedure.

Tests that prove it: the AC1 cases, next to the existing swap tests; the refusal case moves nothing (both
folders intact, no `-prev-` folder created). Follow templates/kinds/bugfix.md without editing it.

## Cause (confirmed 2026-10-27)

Reproduced: the two new tests in tests/design-map-assemble.test.mjs failed on the parent 5518c98e (the live path
held none of `.git`, `.gitignore`, `.gitattributes` after the swap; a new folder with its own `.git` swapped in
instead of being refused). Cause: `swap` (ops/design_map_assemble.mjs) renamed the whole live folder aside and the
new one in, with nothing moving repository metadata. Fix: `swap` checks for collisions before any rename, then
moves each present repository file from the folder renamed aside into the new one before the final rename, and
moves them back if that rename fails. Siblings: `design-map refresh` and `merge` replace named children in place,
so a `.git` in the map folder stays; none found.

Agent decision (2026-10-27, yolo): also refuse when the new folder holds a `.gitignore` or `.gitattributes` the live folder would carry in. Why: the move is a rename that would silently replace the new folder's file. Alternatives: let the live folder's copy overwrite it (rejected: loses a file without saying so); refuse only on `.git` as the brief states (rejected: leaves that silent overwrite).
Agent decision (2026-10-27, yolo): refuse a new folder with its own `.git` on a first install too. Why: the brief states the refusal unconditionally and it keeps one rule. Alternatives: allow it when no live folder exists (rejected: a second rule for one case); warn instead of refuse (rejected: the brief asks for a refusal).
