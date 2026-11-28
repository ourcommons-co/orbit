---
id: EN-MV5XYOVRE0ZZ
title: A shared-surface class exempt from lane disjointness, so a clean stage can widen past one lane
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A program file may carry a top-level `shared` list in the surfaces grammar. `checkProgram` (chain/program-check.mjs) accepts two lanes of one stage whose surfaces are disjoint while both units will touch a shared surface, refuses a lane surface that overlaps a shared one, and refuses a bad shared entry with the same `not a canonical surface` error. A `surface-check` whose `outside` files all fall inside a shared surface counts as empty for `laneLimit` and for the stage's `clean` (chain/program-model.mjs, chain/program.mjs), so the lane limit grows on that stage; `program status --json` exposes `shared`. Named tests 'shared surfaces are exempt from lane overlap' in tests/program-check.test.mjs and 'a surface-check inside shared surfaces leaves the stage clean' in tests/program.test.mjs."
    check:
      command: node --test tests/program-check.test.mjs tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md section 3 documents `shared` (grammar, where it sits, the check errors), section 6 says shared surfaces never block disjointness or cleanliness and that the merge queue serialises the changes to them, and the glossary's Surface entry mentions the class. chain/briefs/PROGRAM.md tells the planner to list the backlog directory and any re-pinned anchor file under `shared` and tells the boundary session to leave shared surfaces out of `outside` when it logs `surface-check`. tests/program-brief.test.mjs's length pin still holds."
    check:
      command: grep -q 'shared surface' docs/PROGRAM.md && grep -q 'shared' chain/briefs/PROGRAM.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/program-spec.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-15-1-accept-widen-0-1, unit: 3, model: gpt-6.1-sol, pr: 378, cycle_minutes: 46, ci_attempts: 1, first_pass: true }
---

Found in the adopting project's first large unattended program (71 units, 11 stages, run on 2026-10-12 and 13).
Every unit's close touches the same small file set: the backlog directory and its archive (the task file moves
to `archive/` on `done`), and a route-manifest anchor file that every API change re-pins. Two lanes can never
have disjoint surfaces when both must include those files, so every stage ran on one lane and the lane limit
never grew, however clean the stages were.

The code as it is. Lanes are written by the planner, not computed: `checkProgram` (chain/program-check.mjs:175)
refuses a stage whose lanes overlap, pairwise through `surfacesOverlap` (:55) and `containsSurface` (:54, text
prefix on a module, equality on a hub), and caps the count at `limits.lanes` (:168). A surface is a module
(`<dir>/**`) or a hub (a file), nothing else (:47-53); there is no shared class, allowlist or exemption, and
chain/program-claims.mjs checks task claims only (:6-55), nothing about surfaces. At runtime `laneLimit`
(chain/program-model.mjs:45-63) starts at 1, halves once per stage per signal (`throttled`, `usage-limit`, a
`headroom-quota` or `headroom-ci` hold, a `surface-check` with a non-empty `outside`, :51-55) and grows by one on
a stage's first `stage-end` only when the stage was not parked, `clean` is true and its peak `occupied_after` was
at least half the limit (:58). `clean` (chain/program.mjs:472-473) needs every lane's last `run-ended` to be
`plan-complete`, no throttled run, no held `admission` (any code, a `lanes` hold included) and no non-empty
`surface-check`. The boundary session computes `outside` by hand from `gh pr diff --name-only` against the lane's
surfaces (chain/briefs/PROGRAM.md:94-97); code only validates the event (chain/program-events.mjs:26) and reads
`outside.length` (chain/program-model.mjs:54, chain/program.mjs:473).

So a planner has two moves for the backlog directory and both lose: list it in every lane, and `check` refuses
the stage for overlap; leave it out, and every unit's close lands files outside its lane, the `surface-check` is
non-empty, the stage is not clean and the limit halves rather than grows. docs/PROGRAM.md:459-461 says as much
("the lane limit grows only on clean stages"), and :810-813 that Orbit's own grant pins the limit at 1.

Expected: a shared-surface class, exempt from the disjointness test and from the `outside` count, still
serialised by the merge queue (one merge at a time already resolves the conflicts on those files), documented in
docs/PROGRAM.md. The recommended shape is a program-level `shared:` list in the same grammar, recorded in
`program.json` at init and rebase, with the brief's boundary step and a code-side filter in
chain/program-model.mjs both leaving shared files out of `outside`, so an older brief's event still counts right.

Agent decision (2026-10-13, yolo): program-level `shared` list, exempt from overlap and from `outside`, filtered in code as well as in the brief. Why: it keeps the two-kind grammar and the pairwise overlap test, needs no change to the `surface-check` event, and a code filter makes the exemption hold whichever brief logged the event. Alternatives: a per-stage `shared` (rejected: the file set is the same for every stage of a project); let lanes overlap on hubs only (rejected: the backlog directory is a module, and overlap on it would still mark the stage unclean).


Agent decision (2026-10-16, yolo): derive `stage-end.clean` in the event writer for programs with shared surfaces, retaining raw surface-check observations. Why: an older brief can otherwise count shared bookkeeping as outside and suppress lane growth despite the code-side filter; deriving from the documented run endings, holds, throttling and filtered outside files keeps the recorded decision reproducible. Alternatives: trust the brief's supplied cleanliness (rejected: old briefs still mark shared-only stages unclean); recompute historical stage-end cleanliness in the lane-limit reducer after every rebase (rejected: it would reinterpret recorded stage decisions under a later shared list).
