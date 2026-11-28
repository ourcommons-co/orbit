---
id: T-MWSLKL8D2YLQ
title: Show a drain that needs you under FOR YOU, as docs/OPS-MENU.md promises
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: "<cache>/drain.row (written by ops/drain_view.mjs pane --row-file): \"<level>\\t<label>\"" }
    - { kind: interface, ref: "previewData(cache) in ops/for_you.mjs: data.drain, already read for HOME's NEEDS YOU" }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/menu_sections.mjs }
  outputs:
    - { kind: interface, ref: "for_you.rows written by publish() in ops/for_you.mjs: a DRAIN row while drain.row's level is needs", ac: [AC1, AC2] }
    - { kind: interface, ref: "the FOR YOU row id __for_you_drain__: Enter opens DRAIN's drain list; help_view.mjs names it DRAIN", ac: [AC3] }
    - { kind: doc, ref: "docs/OPS-MENU.md ## FOR YOU attention rows: the DRAIN row listed", ac: [AC4] }
  effects:
    writes: ["ops/for_you.mjs", "ops/help_view.mjs", "ops/ops_menu.zsh", "ops/ops_view.sh", "tests/for-you.test.mjs", "docs/OPS-MENU.md", "docs/GLOSSARY.json"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: with <cache>/drain.row reading `needs\\tDRAIN · 4 needs you` and a snapshot whose items are one merge-queue fix and one operator Morse question, publish() writes three FOR YOU rows, the third (after agents, merge queue and Morse, before MEMORY) labelled `✋  DRAIN · 4 needs you` in input red, so the menu's FOR YOU header reads `3 waiting`. The same holds for a stalled or unreadable drain (both write level needs). The test 'FOR YOU: a drain that needs you gets a row, as HOME's NEEDS YOU does' in tests/for-you.test.mjs proves it and fails on the code before the fix."
    check:
      command: "grep -q \"a drain that needs you gets a row, as HOME's NEEDS YOU does\" tests/for-you.test.mjs && node --test tests/for-you.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "No DRAIN row when drain.row's level is anything but needs (live, holding, stopping, idle), when drain.row is missing or empty, or when it is malformed (no tab). HOME's NEEDS YOU and FOR YOU agree in every one of these cases: a DRAIN item appears in both or neither. The test 'FOR YOU: no DRAIN row unless drain.row says needs, and HOME agrees' proves all five cases."
    check:
      command: "grep -q 'no DRAIN row unless drain.row says needs, and HOME agrees' tests/for-you.test.mjs && node --test tests/for-you.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "The DRAIN row's id is __for_you_drain__. Enter on it opens DRAIN's drain list, the same view the WORK section's DRAIN row opens. Its preview is DRAIN's pane. help_view.mjs maps it to DRAIN. HOME's NEEDS YOU drain item names `↓ FOR YOU` like the other FOR YOU kinds. The test 'FOR YOU: the DRAIN row opens the drain list and HOME points at it' proves the id, the action, the help mapping and HOME's view label."
    check:
      command: "grep -q 'the DRAIN row opens the drain list and HOME points at it' tests/for-you.test.mjs && node --test tests/for-you.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: "docs/OPS-MENU.md's '## FOR YOU attention rows' list includes the DRAIN row (a drain that needs you, stalled or unreadable), matching the drain state table that already says 'under FOR YOU'. The comment above STATES in ops/drain_view.mjs stays true."
    check:
      command: "awk '/^## FOR YOU attention rows/{f=1;next} /^## /{f=0} f' docs/OPS-MENU.md | grep -q 'DRAIN'"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.940239, session: 6ea124c7-fc9a-4e16-8ad3-2c0fa4459a0f, usage: { input: 26, cache_creation: 156729, cache_read: 1740913, output: 16906 }, context_pct: 18.7 }
---

## What is wrong

The Ops menu's FOR YOU section and HOME's NEEDS YOU disagree about drains. On 2026-11-23, an adopting project's Ops menu showed
`DRAIN · 4 needs you` in WORK, and HOME's NEEDS YOU listed it, but FOR YOU read `2 waiting` (MERGE QUEUE and one
MORSE question) with no DRAIN row. The operator read the counts as a bug, and they are one.

docs/OPS-MENU.md's drain state table says a `needs you`, `stalled` or `unreadable` drain shows "under FOR YOU", and
the comment above `STATES` in ops/drain_view.mjs says the same ("needs (input red, FOR YOU)"). The code never does
it. FOR YOU's rows come only from `aggregate()`'s snapshot items in ops/for_you.mjs: agents, merge queue, memory, and
Morse. `renderRows` has no drain kind. Only HOME's `needsYou()` reads `data.drain`, from the `drain.row` file
`previewData` already loads in `publish`.

## Fix

Add a DRAIN row to FOR YOU from the `drain.row` that HOME already reads, so the two come from one value and cannot
drift. Where it is built (a `drain` item in the snapshot, or rows appended in `publish` beside the snapshot's) is
the implementer's call: pick the one that keeps HOME and FOR YOU on the same parsed value. Enter on it opens DRAIN's
drain list.

## Out of scope, and related work

- BF-MWLPSYELY0DZ (TODO) makes an ended drain stop saying needs you once its leftovers land. It changes what
  `drain.row` says. This task changes only where FOR YOU shows it, so neither depends on the other. Its body
  already assumes drain.row "also feeds FOR YOU": after this task that is true. Both edit docs/OPS-MENU.md, in
  different sections.
- T-MW3W8O4LV17O covers the same bug as BF-MWLPSYELY0DZ. BF-MWLPSYELY0DZ's AC8 already deals with it.
- Not done here: treating a leftover that is IN_REVIEW as not needing the operator. In an adopting project,
  IN_REVIEW can mean a criterion waits for the operator's acceptance (a project's close-if-eligible step), so it is not
  reliably "not yours". If that is wanted, it needs its own task with a rule for telling the two apart.

## Agent decisions

Agent decision (2026-11-23, yolo): show a needs-you drain as a FOR YOU row built from the drain.row HOME already reads. Why: the docs and the drain_view comment already promise it, and one source keeps HOME and FOR YOU agreeing. Alternatives: change the docs and comment to say drains stay out of FOR YOU (rejected: FOR YOU is where the operator looks for things waiting on them, so a needs-you drain absent from it gets missed); also stop counting IN_REVIEW leftovers as needs you (rejected: in adopting projects IN_REVIEW can mean awaiting the operator's acceptance, so it would hide real asks).

## Root cause

Hypothesis (stated before the fix): `publish()` writes `for_you.rows` from `renderRows(snapshot)` alone
(ops/for_you.mjs), and neither `aggregate()` nor `renderRows` knows a drain, while `needsYou()` parses `data.drain`
itself, so `drain.row` can reach HOME and never FOR YOU. Confirmed if, with `drain.row` at level `needs`, HOME lists
the drain and `for_you.rows` from the same `publish()` does not. Refuted if `for_you.rows` holds a drain row that the
menu then drops.

Evidence: with the tests added and ops/ at the parent commit,
`node --test --test-name-pattern='^FOR YOU:' tests/for-you.test.mjs` fails 3 of 3. For `needs\tDRAIN · 4 needs you`
the published rows were `__for_you_mq__`, `__for_you_memory__`, `__for_you_morse_q-1__`, with no drain row. The
cause is `publish()` calling `renderRows(snapshot)` on items that only `aggregate()` builds, from sources with no
drain in them. The fix addresses it there: `drainItem()` is the one parse of `drain.row`, `publish()` adds it to the
rows through `withDrain()`, and `needsYou()` calls the same function on the same `data`.

Siblings searched: HOME's other NEEDS YOU kinds not in FOR YOU (UNBLOCK, NOT LANDED, BACKLOG, limits) name their own
menu row and no doc puts them under FOR YOU, so none is the same bug. No found work.

Agent decision (2026-11-23, yolo): draw the DRAIN row in `publish` rather than as a snapshot item. Why: `drain.row` is built once as the menu opens and carries no capture time, so a snapshot item would need a freshness it does not have and could expire while HOME still shows the drain. Alternatives: a `drain` source in `aggregate()` (rejected: the 30-second rule would drop the row and break the agreement with HOME); a second reader of `drain.row` in menu_state.mjs (rejected: a second parse is what let the two views disagree).
Agent decision (2026-11-23, yolo): put MEMORY's row after Morse's in FOR YOU. Why: AC1 asks for the drain after Morse and before MEMORY, and MEMORY was drawn before Morse; it is also HOME's order. Alternatives: draw the drain before MEMORY and leave Morse last (rejected: contradicts AC1); draw it last (rejected: contradicts AC1 too).
