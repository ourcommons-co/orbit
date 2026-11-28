---
id: BF-MV4GOBANJ9PC
title: Fast-forward the main checkout at a unit launch to origin/<base>, not FETCH_HEAD
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-docs-seedling-0-1, unit: 3 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "chain/launch-agent.sh no longer runs `git pull` in the main checkout. It fetches the base (`git fetch -q
      origin <base>`, keeping BF-MV3X4U6U59H7's bounded retry of the ref-lock race) and then fast-forwards with
      `git merge -q --ff-only origin/<base>`, a ref, so a concurrent fetch that rewrites the main checkout's
      FETCH_HEAD cannot make the launch fail. tests/launch-agent.test.mjs drives the launcher with a fake `git`
      whose FETCH_HEAD-based merge fails with `fatal: Cannot fast-forward to multiple branches.` and asserts the
      launch proceeds; the test fails on the code before the fix."
    check:
      command: "node --test tests/launch-agent.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, and `shellcheck -S warning chain/launch-agent.sh` passes."
    check:
      command: "npm test && shellcheck -S warning chain/launch-agent.sh"
      expected_exit: 0
---

Found by program 2026-10-11-3's boundary after run 2026-10-11-3-docs-seedling-0-1 ended; minted under mint slot 11.

Units 2 and 3 merged (#199, #200). The supervisor's launch of unit 4 failed with `fatal: Cannot fast-forward to
multiple branches.`, ending the run with `launch-failed`; the playbook spent the lane's one retry on it.
chain/launch-agent.sh runs `git -C <main> pull -q --ff-only origin <base>`. `git pull` fetches, then merges
FETCH_HEAD. The main checkout's FETCH_HEAD is shared with every other fetch run there (the Ops menu, Ops dispatch's
main sync, sessions), so a fetch landing between the pull's two steps leaves FETCH_HEAD naming other or several
branches. c5afa24 (BF-MV3X4U6U59H7) retries only the ref-lock messages, so this one fails at once.

`syncMain` in chain/start.mjs already does it the safe way: fetch, then `merge --ff-only origin/<base>`. Look for
the same `pull` in ops/agents.zsh's main sync and the Ops menu's pull, and give them the same fix.

Agent decision (2026-10-11, yolo): closed by #202, which lands the same change the boundary minted here minutes after the operator's session had minted BF-MV4GO3T2EXRR for it (fetch with the ref-lock retry, then `git merge --ff-only origin/<base>`, no `git pull` in the launcher). Why: one fix, both records; AC1 holds on #202 and tests/launch-agent.test.mjs pins it. Alternatives: close as a duplicate (rejected: the criteria are met, so DONE is the truthful status).
