---
id: BF-MX5X08Z9PSOO
title: Read an ended drain with leftovers as ended, out of FOR YOU, and fix the DRAIN bar and failed-lanes preview
type: BF
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: 'An ended drain whose report still has failed, blocked or pending leftovers, with its initiative open, reads `ended`, not `needs you`. `drainState` returns the word `ended` with a `why` that names the open leftover counts (`2 blocked, 1 pending`); `STATES.ended` has the warn role and the level `idle`. `drainRow` writes `idle<TAB>DRAIN · ended · <id> · <why>` for one such drain and counts by state for several, with the verb agreeing with the count (`1 needs you`, `2 need you`, `3 ended`), so `drainItem` returns null: no FOR YOU row and no HOME NEEDS YOU item. `drainPane` still prints the leftover line in warn yellow under an `ended` drain, `drainRows` does not print the word twice (`ended · ended`), and Enter on an `ended` drain in the drain list opens its report as it does for `complete` (`ops/ops_menu.zsh`, `_ops_drain_view`). An ended drain with no readable report, a stalled drain, an unreadable drain and a live drain with an open worker question keep their current word and the `needs` level.'
    check:
      command: "grep -q 'BF-MX5X08Z9PSOO: an ended drain with leftovers reads ended' tests/drain-view.test.mjs && grep -q 'BF-MX5X08Z9PSOO' tests/for-you.test.mjs && node --test tests/drain-view.test.mjs tests/for-you.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: 'The landed fraction and bar of an ended drain never contradict its state. The total is the landed count plus every leftover still open (failed, blocked and pending); a leftover that is DONE on the main backlog counts as landed; a leftover that is WONTFIX there, or that the report lists as blocked with only `closed` reasons, leaves the total. So a report of 27 landed, 3 blocked, 2 failed and 3 pending whose leftovers are all DONE but one pending reads `34/35 landed`, 97%, `1 pending` (it read `34/34 landed`, 100%); a report of 21 landed and 6 blocked, four of them `closed` and WONTFIX, reads `21/23 landed`, 91%, `2 blocked` (it read `21/27`, 78%); and an ended drain shows 100% only when its word is `complete`. With no backlog rows to read, the total still includes the report''s pending count.'
    check:
      command: "grep -q 'BF-MX5X08Z9PSOO: an ended drain counts open leftovers in its total' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: 'A failed lane whose newest record is a drain attempt that never launched (`refused` or `not-launched`, so no run and no worktree of its own) keeps the verdict `failed` and the refusal as its `reason`, and names the worktree, branch and run of that task''s newest launched record when there is one, and through that branch the open pull request the caller supplied (`pr`). `laneResumeTarget` then returns that worktree, so ctrl-o in BACKLOG resumes it, and `laneDetail` names it. A task that was refused before any launch still has none.'
    check:
      command: "grep -q 'BF-MX5X08Z9PSOO: a refused relaunch keeps the launched run' tests/lane-outcomes.test.mjs && node --test tests/lane-outcomes.test.mjs tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: view-test
    text: 'The failed-lanes preview (`lanesText`, shown by FOR YOU''s `N tasks with failed lanes` row) prints its header and rows in padded columns that line up, prints each lane''s reason and its open pull request (`#158`) when it has one, shortens a path under the home folder to `~`, and prints `none` for an absent run or worktree, never `?`. Its hint line no longer reads as cut off (`filtered to lane: ·`): it names the `lane:` filter as a filter, and what ctrl-o does.'
    check:
      command: "grep -q 'BF-MX5X08Z9PSOO: the failed-lanes preview names the reason' tests/for-you.test.mjs && ! grep -q 'filtered to lane: ·' ops/for_you.mjs && node --test tests/for-you.test.mjs tests/for-you-preview.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: view-test
    text: 'No Ops preview pane holds `loadProject`''s unknown-key notice. With a project config that carries a key this Orbit does not know, the text the menu caches for a pane (`pane.__drain__`, and every pane `_ops_cache_put` and `_ops_cache_build` capture with `2>&1` in `ops/ops_menu.zsh`) has no line matching `unknown to this Orbit`, while a real failure on stderr (`drain_view: no drain ...`) still reaches the pane. Outside a pane build the notice is unchanged: `orbit config env` and the cases in tests/config.test.mjs and tests/yolo.test.mjs still see it.'
    check:
      command: "grep -q 'BF-MX5X08Z9PSOO: a pane holds no unknown-key config notice' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs tests/config.test.mjs tests/yolo.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: view-test
    text: '`orbit pm status` agrees with the DRAIN row: an ended drain with leftovers stays in the snapshot''s `drains` list with its state and leftover counts, and is no longer pushed to `needsYou`. A stalled drain and a drain with an open worker question still are.'
    check:
      command: "grep -q 'BF-MX5X08Z9PSOO' tests/pm-snapshot.test.mjs && node --test tests/pm-snapshot.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: 'docs/OPS-MENU.md''s DRAIN state table has an `ended` row and its `needs you` row no longer claims ended drains with leftovers; the FOR YOU bullet for DRAIN, the failed-lanes bullet (the preview columns and the hint) and the section''s tests line name the changed behaviour and the new tests. docs/DRAIN.md, "In Ops", says an ended drain with leftovers reads `ended` with its leftovers counted, and how the fraction treats DONE, WONTFIX and pending leftovers. The comments that still say an ended drain that is not complete needs you (`ops/ops_view.sh` at the DRAIN row, `ops/for_you.mjs` at `drainItem`) say what is true.'
    check:
      command: "grep -q '^| `ended` |' docs/OPS-MENU.md && grep -q 'reads \\*\\*ended\\*\\*' docs/DRAIN.md && ! grep -q 'ended not complete' ops/ops_view.sh ops/for_you.mjs && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC8
    done: true
    text: 'A changelog fragment says what the next `orbit update` changes for an adopter: an ended drain with leftovers reads `ended` and leaves FOR YOU; its leftovers stay under BACKLOG, UNBLOCK and failed lanes.'
    check:
      command: "test -s changelog.d/bf-mx5x08z9psoo.md && grep -qi 'drain' changelog.d/bf-mx5x08z9psoo.md"
      expected_exit: 0
  - id: AC9
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included; the final pull request head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain_view.mjs }
    - { kind: path, ref: lib/lane-outcomes.mjs }
    - { kind: path, ref: ops/lane_status.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/ops_view.sh }
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: path, ref: lib/pm-snapshot.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
    - { kind: doc, ref: docs/DRAIN.md }
  outputs:
    - { kind: path, ref: ops/drain_view.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: lib/lane-outcomes.mjs, ac: [AC3] }
    - { kind: path, ref: ops/lane_status.mjs, ac: [AC4] }
    - { kind: path, ref: ops/for_you.mjs, ac: [AC1, AC4] }
    - { kind: path, ref: ops/ops_menu.zsh, ac: [AC1, AC5] }
    - { kind: interface, ref: "orbit pm status", ac: [AC6] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC7] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC7] }
    - { kind: path, ref: changelog.d/bf-mx5x08z9psoo.md, ac: [AC8] }
  effects:
    writes:
      - ops/drain_view.mjs
      - lib/lane-outcomes.mjs
      - ops/lane_status.mjs
      - ops/for_you.mjs
      - ops/backlog_view.mjs
      - ops/ops_menu.zsh
      - ops/ops_view.sh
      - plugin/lib/config.mjs
      - lib/pm-snapshot.mjs
      - tests/drain-view.test.mjs
      - tests/lane-outcomes.test.mjs
      - tests/for-you.test.mjs
      - tests/for-you-preview.test.mjs
      - tests/pm-snapshot.test.mjs
      - docs/OPS-MENU.md
      - docs/DRAIN.md
      - changelog.d/bf-mx5x08z9psoo.md
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a237ef-7d24-7a70-abe1-f1fba40f7f8c, usage: { input: 132155, cache_read: 4400896, output: 17979 }, context_pct: 62.1 }
---

The operator sent two Ops screenshots on 2026-12-02 and said every drain showed as unfinished although the drains
had finished. All six drains on the checkout had ended (`ended_by: drained` in each `drain.json`). Four read
`needs you` in input red, DRAIN sat under FOR YOU as `DRAIN · 4 needs you`, and the failed-lanes preview beside it
showed `?` for every run and worktree. This task changes what an ended drain with leftovers reads, and fixes the
display defects the two screenshots show.

Operator decision (2026-12-02): an ended drain with leftovers reads as a new calm state (for example `ended · 2 left
over`), yellow in the DRAIN pane with its leftover counts, never red and never a FOR YOU row. Only a live drain with
a worker question, or a stalled one, says `needs you`. Why: the leftovers already show under failed lanes, UNBLOCK
and BACKLOG, and an old drain kept FOR YOU red for days.

Operator decision (2026-12-02): yes, stop config warnings from printing inside Ops preview panes.

Agent decision (2026-12-02, yolo): the new state's word is `ended` and its level is `idle`, so the menu's DRAIN row is plain while the pane keeps the yellow leftover line. Why: the operator asked for a calm state that is never red, and the pane is where they said yellow belongs. Alternatives: the `holding` level (rejected: it paints the menu row bold yellow for as long as an old drain's leftovers stay open, the nagging the operator asked to end); a new level of its own (rejected: `ops/ops_view.sh` and FOR YOU would each need a case for a row that should look like an idle one).

Agent decision (2026-12-02, yolo): an ended drain with no readable report keeps `needs you`. Why: that is a broken record, not leftovers, and no other Ops row surfaces it. Alternatives: read it as `ended` too (rejected: a drain that ended without a report would then look settled and nobody would be told); read it as `unreadable` (rejected: that word means `drain.json` could not be read, and its detail and recovery differ).

Agent decision (2026-12-02, yolo): `orbit pm status` follows the same rule (AC6). Why: its `needsYou` list is the PM session's FOR YOU, and `lib/pm-snapshot.mjs` already judges an ended drain through `drainState` so that both agree. Alternatives: leave pm status as it is (rejected: the PM session would keep reporting as urgent the drains the operator just took out of FOR YOU); drop ended drains from the snapshot's `drains` list as well (rejected: the PM session still needs to see which initiatives have leftovers and how many).

Agent decision (2026-12-03, yolo): scope the unknown-key notice switch to Ops pane builders and put long lane details below their task when the columns exceed the pane width. Why: stderr failures stay visible and long run IDs leave room for the refusal. Alternatives: filter the combined output by message text (rejected: that can hide a view's own diagnostic); clip every lane to one line (rejected: the refusal or resume location disappears on ordinary terminals).

## What the screenshots show, and why

**1. Four ended drains read `needs you`.** `drainState` (`ops/drain_view.mjs:217`) returns `needs you` for any ended
drain whose report has leftovers that are not DONE or WONTFIX on the main backlog, and that state's level is
`needs`, which `drainItem` (`ops/for_you.mjs:37`) turns into the FOR YOU row. The four drains' records:

| Drain | Shown | Leftovers behind it |
|---|---|---|
| en-mx32l31eqgl5 | needs you · 34/34 landed · 100% · 1 pending | one pending mint still TODO; the initiative is DONE on the base |
| en-mx43xdhbxgob | needs you · 13/14 · 1 blocked | one task whose pull request merged while the task stayed TODO (`merged_not_closed`) |
| en-mx4lohg465om | needs you · 21/27 · 78% · 2 blocked | one `merged_not_closed`, one `plan_validate`; four more blocked entries are `closed` WONTFIX |
| en-mx5em9pgiuc7 | needs you · 11/17 · 6 blocked, 1 pending | two `plan_validate`, four with status BLOCKED, one mint not on the base |

The first row is already fixed on `main`: BF-MX5UB2ZXDR6G (#170) reads an ended drain whose initiative is DONE or
WONTFIX as `complete`, and the machine in the screenshot ran an installed copy from before it. Keep that rule and its
test (`R5` in tests/drain-view.test.mjs). The other three are the designed state, which the operator has now changed.

The operator asked which of these are real. Each leftover, checked against the base and GitHub on 2026-12-02:

| Leftover | Drain | Finding |
|---|---|---|
| the pending mint on en-mx32l31eqgl5 | Wave 1 | stale: the initiative is DONE, and `main` already reads this drain `complete` |
| the `34/34 · 100%` and `21/27 · 78%` figures | Waves 1, 4 | wrong arithmetic (item 2) |
| four `closed` WONTFIX entries | Wave 4 | not open work, yet they hold the bar down (item 2) |
| BF-MX35OZ2AC5XX | Wave 3 | real: #104 merged, and its agent routed the task to the operator (`owner: operator`, TODO) because one criterion cannot be met |
| T-MW2AL9NSKO6T | Wave 4 | real: #121 merged as evidence only, and the task is routed to the operator |
| BF-MX4OLBGRV02K | Wave 4 | real: #135 is open with `ci-ok` failing (the `scope` check) |
| BF-MWAOFV7Z8OAT | Wave 5 | real: #158 is open with `ci-ok` failing (one test shard) |
| RS-MW1GTTRI4WX2 and the pending EN-MX5EV8RBHH6L | Wave 5 | real, and one action: #151 is open with `ci-ok` failing (the pre-screen); the pending mint is a file on that branch |
| EN-MX5G8FBIK237 and its three dependents | Wave 5 | real, and one action: one operator decision (its `blocked_reason`) holds all four |

So three of the four drains had real leftovers, six actions in all, and every one of them is already carried by
another Ops row: the two routed tasks under BACKLOG's for-you count, the decision under UNBLOCK, the three red
pull requests under failed lanes. That is what makes the operator's decision safe: taking an ended drain out of FOR
YOU hides none of them, provided item 4 below is fixed so the failed-lanes row says what it is.

**2. The bar contradicts the state.** `progress` and `reconcile` (`ops/drain_view.mjs:162-202`) take the total as
landed + blocked + failed. Pending leftovers are outside it until they close, so a drain with one open pending mint
reads `34/34 landed`, 100%, beside `1 pending`. A leftover closed WONTFIX leaves the blocked count but stays in the
total, so a drain with two open tasks reads `21/27`, 78%, and could never reach 100%.

**3. `4 needs you`.** `drainRow` (`ops/drain_view.mjs:276`) joins the count to the singular state word.

**4. The failed-lanes preview shows `?` for run and worktree, and no reason.** Read from the checkout's records on
2026-12-02: each of the three tasks ran once in a worktree and ended with exit 0, then the drain's relaunch was
refused (`outcome: refused`, `run: null`, `worktree: null`, detail `dispatch: route refused: automatic-refused,
task-not-open` or `recovery-held`). `laneOutcomes` keeps only a task's newest record, and `attemptAlone`
(`lib/lane-outcomes.mjs:150-158`) builds the lane from the refused attempt alone, so the lane has no run and no
worktree. `lanesText` (`ops/lane_status.mjs:23-28`) prints `flat(null)` as `?`, drops `reason`, and separates columns
with two spaces without padding. `laneResumeTarget` (`ops/backlog_view.mjs:695`) returns nothing for a lane with no
worktree, so the hint's ctrl-o cannot resume any of the three. Root-cause hypothesis to confirm before the fix: the
refused attempt replaces the launched run's record in `latest`; a fixture with a launched attempt followed by a
refused one for the same task reproduces it. None of the three runs failed: each exited 0 and opened a pull request
(#135, #151, #158) whose checks are red, and `failed` is the refused relaunch. The verdict stays `failed`, since each
task does need someone and this row is where it shows once DRAIN leaves FOR YOU, but the row must say so: the
refusal as the reason, and the launched run's worktree and open pull request beside it.

**5. The hint reads as cut off.** `Enter opens BACKLOG · in flight filtered to lane: · ctrl-o resumes a task`
(`ops/for_you.mjs:926`). `lane:` is the literal BACKLOG filter (`OPS_BACKLOG_QUERY='lane:'`, `ops/ops_menu.zsh:1261`),
but the line reads as a sentence missing its end.

**6. A config notice printed inside the DRAIN pane.** `loadProject` (`plugin/lib/config.mjs:828-838`) writes `orbit:
<config>: ignoring pm, unknown to this Orbit ...` to stderr when a config has a key the running Orbit does not know,
and the menu captures each pane with `2>&1` (`ops/ops_menu.zsh:503`, `:558-563`). How to keep it out is the
implementer's choice (a switch the pane builds set, for instance); dropping all of a pane's stderr is not, since a
view's own failure must still show.

## Tests to write with the change

Name each new test with the task id, as the checks grep for these names.

- tests/drain-view.test.mjs, `BF-MX5X08Z9PSOO: an ended drain with leftovers reads ended`: over the file's
  `leftovers()` fixture with an open initiative, the word, `why`, level, `drainRow` for one drain and for a mix
  (`1 needs you`, `2 need you`, `3 ended`), `drainPane`'s leftover line and `drainRows` without a doubled word; then
  the cases that keep `needs`: no report, stalled, unreadable, an open worker question. Update the existing cases
  that expect `needs you` for leftovers (the `needs you lists only the leftovers` case, the CLI `state` case and the
  open-initiative half of `R5`). A source pin on `_ops_drain_view`'s `state` case for the Enter key, with the real
  function behind `{ skip: NO_ZSH }` where the file already does that.
- tests/drain-view.test.mjs, `BF-MX5X08Z9PSOO: an ended drain counts open leftovers in its total`: the two shapes in
  AC2 as fixtures, the unchanged all-DONE case (`8/8`, `complete`), a WONTFIX-only close, and a backlog that cannot
  be read.
- tests/drain-view.test.mjs, `BF-MX5X08Z9PSOO: a pane holds no unknown-key config notice`: a fixture project whose
  config has an unknown key; the pane as the menu builds it has no notice, a missing drain's error still shows, and
  the same command outside a pane build still writes the notice to stderr.
- tests/lane-outcomes.test.mjs, `BF-MX5X08Z9PSOO: a refused relaunch keeps the launched run`: a drain
  `attempts.jsonl` with a launched attempt (worktree, branch, run, exit 0) then a refused one for the same task;
  also `not-launched`, and a refusal with no earlier launch.
- tests/for-you.test.mjs, `BF-MX5X08Z9PSOO: the failed-lanes preview names the reason`: `lanesText` over lanes with
  and without a run, worktree and reason, ANSI stripped, asserting aligned columns, `none`, the `~` path and no `?`;
  and a case tagged with the task id that a `drain.row` of level `idle` yields no FOR YOU row and no HOME item.
- tests/pm-snapshot.test.mjs: the case at "ended-incomplete" updated and tagged with the task id.

## Out of scope

- The leftover tasks themselves. Two are pull requests that merged while the task stayed TODO; they are backlog
  work for the operator, and after this change they show in BACKLOG, not under DRAIN.
- Rewriting `report.json`: the view still judges without writing.
- Live drains' states (`working`, `waiting`, `holding`, `stopping`) and `progress` over `states.json`.

## Related

BF-MX5UB2ZXDR6G (DONE, the initiative-closed rule), BF-MWLPSYELY0DZ (DONE, leftovers that land read complete),
T-MW3W8O4LV17O (WONTFIX), T-MWSLKL8D2YLQ (DONE, DRAIN under FOR YOU at level `needs`), EN-MWEN51TV9MXR (DONE, failed
lanes in BACKLOG and FOR YOU).
