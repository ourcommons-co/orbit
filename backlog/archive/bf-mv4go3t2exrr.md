---
id: BF-MV4GO3T2EXRR
title: A concurrent fetch into the main checkout fails a unit launch with 'Cannot fast-forward to multiple branches'
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "chain/launch-agent.sh brings the main checkout to the base in two steps, `git fetch origin <base>` (retried on the ref-lock race as before) then `git merge --ff-only origin/<base>`, so a fetch by another process between them cannot change what is merged; no `git pull` remains in the launcher; `shellcheck -S warning chain/launch-agent.sh` passes and tests/launch-agent.test.mjs pins both steps."
    check:
      command: "shellcheck -S warning chain/launch-agent.sh && node --test tests/launch-agent.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Seen 2026-10-11 in program 2026-10-11-3, run 2026-10-11-3-docs-seedling-0-1: unit 3 handed over at 23:34Z and the
supervisor launched unit 4; chain/launch-agent.sh's `git -C $MAIN pull -q --ff-only origin main` failed with
`fatal: Cannot fast-forward to multiple branches.` The run ended `launch-failed` and the program spent a
two-minute retry, the third launch-time race of the night after the ref lock (BF-MV3X4U6U59H7).

`git pull` is a fetch that writes `.git/FETCH_HEAD`, then a merge of what `FETCH_HEAD` names. Another fetch
into the main checkout in that window (the boundary session's pre-flight, an Ops refresh) rewrites `FETCH_HEAD`,
and when it then names two merge candidates the merge refuses. Merging `origin/<base>`, the remote-tracking ref
the fetch already updated, does not depend on `FETCH_HEAD` at all, so the window closes.
