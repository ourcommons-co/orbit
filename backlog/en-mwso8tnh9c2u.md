---
id: EN-MWSO8TNH9C2U
title: "Drain findings: the agent-doable fixes"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - BF-MWSO8QNFBKG2
  - BF-MWSO8QUCCWH9
  - EN-MWSO8R43JSO6
  - BF-MWSO8RDK0FFH
  - BF-MWSO8RN3NURT
  - BF-MWSO8RVYBVTR
  - BF-MWSO8S3SEJC8
  - BF-MWSO8SCJPW30
  - BF-MWSO8SL4KCS9
  - BF-MWSO8STOD5B6
  - BF-MWSO8T52KAJ7
  - T-MWGBNFVZNXAA
  - T-MW3WXBALBVMJ
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every member is DONE (`orbit backlog delivery-map EN-MWSO8TNH9C2U` lists no open member), each landed through its own pull request whose final head passed the required `ci-ok` check, and this file's '## Outcome' section names each member's merged pull request and its ci-ok run, and for BF-MWSO8SL4KCS9 and BF-MWSO8STOD5B6 which of their two endings it was. Review item: the check proves the statuses and that the section exists; that each named run was green is reviewed in the pull request that adds the section."
    check:
      command: "for f in bf-mwso8qnfbkg2 bf-mwso8quccwh9 en-mwso8r43jso6 bf-mwso8rdk0ffh bf-mwso8rn3nurt bf-mwso8rvybvtr bf-mwso8s3sejc8 bf-mwso8scjpw30 bf-mwso8sl4kcs9 bf-mwso8stod5b6 bf-mwso8t52kaj7 t-mwgbnfvznxaa t-mw3wxbalbvmj; do grep -q '^status: DONE' backlog/$f.md || exit 1; done && s=$(sed -n '/^## Outcome/,$p' backlog/en-mwso8tnh9c2u.md) && test -n \"$s\" && for f in bf-mwso8qnfbkg2 bf-mwso8quccwh9 en-mwso8r43jso6 bf-mwso8rdk0ffh bf-mwso8rn3nurt bf-mwso8rvybvtr bf-mwso8s3sejc8 bf-mwso8scjpw30 bf-mwso8sl4kcs9 bf-mwso8stod5b6 bf-mwso8t52kaj7 t-mwgbnfvznxaa t-mw3wxbalbvmj; do printf '%s\\n' \"$s\" | grep -qiE \"$f.*#[0-9]+\" || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The drain's view ends complete: `orbit drain EN-MWSO8TNH9C2U --check --json` names no missing member and reports every task in its scope `landed`."
    check:
      command: "bin/orbit drain EN-MWSO8TNH9C2U --check --json | node -e \"const j=JSON.parse(require('fs').readFileSync(0,'utf8'));process.exit(j.scope.missing.length===0&&j.tasks.length>0&&j.tasks.every(t=>t.state==='landed')?0:1)\""
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-accurate
    text: "A version tag follows the last member: once every member is DONE on main, a version tag (`YYYY.MM.DD-N`, docs/OPS-MENU.md, \"Orbit's versions\") contains the commit that closed each of them. Most members are free and any can land last, so the check asks it of every member's file."
    check:
      command: "m='bf-mwso8qnfbkg2 bf-mwso8quccwh9 en-mwso8r43jso6 bf-mwso8rdk0ffh bf-mwso8rn3nurt bf-mwso8rvybvtr bf-mwso8s3sejc8 bf-mwso8scjpw30 bf-mwso8sl4kcs9 bf-mwso8stod5b6 bf-mwso8t52kaj7 t-mwgbnfvznxaa t-mw3wxbalbvmj'; for f in $m; do grep -q '^status: DONE' backlog/$f.md || exit 1; done; git fetch -q --tags origin || exit 1; for f in $m; do c=$(git log -1 --format=%H origin/main -- backlog/$f.md); git tag --contains \"$c\" | grep -qE '^[0-9]{4}[.][0-9]{2}[.][0-9]{2}-[0-9]+$' || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "Every member is DONE and the whole suite passes on main; the push run on the last member's merge commit is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "orbit backlog delivery-map EN-MWSO8TNH9C2U" }
    - { kind: interface, ref: "gh pr view" }
  outputs:
    - { kind: path, ref: backlog/en-mwso8tnh9c2u.md, ac: [AC1, AC2, AC3] }
  effects:
    writes: [backlog/en-mwso8tnh9c2u.md]
  capabilities:
    required: [gh-api]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

**Every member is DONE: 13 of 13.** What is left is an Outcome section in this file and the close
(`node ops/backlog_cli.mjs done EN-MWSO8TNH9C2U`), in a backlog-only pull request. The review changes no status, so the
task stays TODO for whoever takes it; its points now say what is left: 1, not the sum of its members (22). A spec block was added.

The members, as the review read them on 2026-11-27 (the pull request that closed each, and the `ci-ok` run on
its final head, each a success). Check them before copying them into the Outcome:

| Member | Pull request | `ci-ok` run on its final head |
|---|---|---|
| T-MW3WXBALBVMJ | #1464 | 45114063141 |
| BF-MWSO8QUCCWH9 | #1465 | 45115311851 |
| T-MWGBNFVZNXAA | #1466 | 45119206002 |
| BF-MWSO8QNFBKG2 | #1467 | 45119857052 |
| EN-MWSO8R43JSO6 | #1468 | 45121442075 |
| BF-MWSO8RDK0FFH | #1469 | 45122596664 |
| BF-MWSO8RN3NURT | #1470 | 45124401193 |
| BF-MWSO8RVYBVTR | #1471 | 45127706102 |
| BF-MWSO8S3SEJC8 | #1472 | 45129691818 |
| BF-MWSO8SCJPW30 | #1474 | 45131938910 |
| BF-MWSO8SL4KCS9 | #1475 | 45135329227 |
| BF-MWSO8STOD5B6 | #1476 | 45136037468 |
| BF-MWSO8T52KAJ7 | #1478 | 45138464767 |

Both single observations ended as reproduced: their named cases exist in tests/land-shadow.test.mjs and
tests/backlog-lint.test.mjs, and neither task has a "Not reproducible" section. The Outcome should say so. AC2
and AC3 assert landed state and pass today, as they should.

AC1 failed today only for the missing Outcome heading, and an empty heading would have satisfied it. It now
requires the section to name every member with its pull request number.

The findings that two drains recorded and were not allowed to mint, with the ones met while supervising them, as one initiative an operator can drain on headless Codex (`orbit drain EN-MWSO8TNH9C2U --provider codex`).

The drains of EN-MWQ2ZKMTWCUI and EN-MWRSKKN0XYKY ran under a grant that mints only what the initiative needs, so each worker wrote what else it saw under "Found work" and left it. Each finding was checked again on origin/main 520756af before it was minted here. None needs the operator: no live terminal check, no attended session, no decision still open.

## Members

| # | Task | What it closes |
|---|---|---|
| 1 | [BF-MWSO8QNFBKG2](bf-mwso8qnfbkg2.md) | An activation may outlive the paid bounds it copies, and its paid launches then fail (**land by 2026-11-30T20:46Z**) |
| 2 | [BF-MWSO8QUCCWH9](bf-mwso8quccwh9.md) | A session that closes several tasks stamps its running total on each |
| 3 | [EN-MWSO8R43JSO6](en-mwso8r43jso6.md) | A drain does not say when a client update turned routing off |
| 4 | [BF-MWSO8RDK0FFH](bf-mwso8rdk0ffh.md) | A missing `orbit plan --input` file is called untrusted |
| 5 | [BF-MWSO8RN3NURT](bf-mwso8rn3nurt.md) | KEEP AWAKE waits five seconds for a helper that has exited |
| 6 | [BF-MWSO8RVYBVTR](bf-mwso8rvybvtr.md) | Einstein and a Beam (Mirror) tab dispatch do not handle a closed terminal |
| 7 | [BF-MWSO8S3SEJC8](bf-mwso8s3sejc8.md) | Morse's operator check knows an enrolled shell only by its token |
| 8 | [BF-MWSO8SCJPW30](bf-mwso8scjpw30.md) | The Aristotle audio test asserts on the whole system temporary directory |
| 9 | [BF-MWSO8SL4KCS9](bf-mwso8sl4kcs9.md) | The lander lease test once read a held lease as unreadable (one observation) |
| 10 | [BF-MWSO8STOD5B6](bf-mwso8stod5b6.md) | The interrupted lint case once exited 1 instead of 130 (one observation) |
| 11 | [BF-MWSO8T52KAJ7](bf-mwso8t52kaj7.md) | The Morse console opened from Ops finds no discovered sessions (held at the start) |
| 12 | [T-MWGBNFVZNXAA](t-mwgbnfvznxaa.md) | Main goes without a version when the cut's evidence comes in an unexpected order |
| 13 | [T-MW3WXBALBVMJ](t-mw3wxbalbvmj.md) | The run-checks fixtures depend on the host's `ps` answering within a second |

## Order of work

`orbit drain` runs two workers and does not check file overlap between the runs it launches together; it does honour `depends_on`. So where two members write the same code, test or fixture file, the order is a `depends_on` edge. From each member's `spec.effects.writes` and the files its body names:

| Edge (member → dependency) | Why |
|---|---|
| BF-MWSO8STOD5B6 → T-MW3WXBALBVMJ | Both edit tests/backlog-lint.test.mjs. Order only |
| BF-MWSO8STOD5B6 → BF-MWSO8QUCCWH9 | Both edit ops/backlog_cli.mjs (BF-MWSO8QUCCWH9: `closeActuals`; BF-MWSO8STOD5B6: the signal handler). Order only |
| BF-MWSO8T52KAJ7 → BF-MWSJTA6Z1CKD | A real dependency, outside this initiative: it rewrites `_ops_morse_open` in ops/ops_menu.zsh and the same cases of tests/ops-morse.test.mjs |

No other pair of members writes a code, test or fixture file in common. Checked as near misses:

- tests/backlog-cli.test.mjs (BF-MWSO8QUCCWH9) and tests/backlog-lint.test.mjs (BF-MWSO8STOD5B6, T-MW3WXBALBVMJ) are different files.
- BF-MWSO8S3SEJC8 writes ops/morse.mjs, which BF-MWSJTA6Z1CKD only reads; BF-MWSO8T52KAJ7 writes ops/ops_menu.zsh.
- EN-MWSO8R43JSO6 writes ops/drain.mjs and BF-MWSO8SL4KCS9 ops/land.mjs. The loop that drains this initiative is the installed copy's, which a member's pull request does not change until the next `orbit update`.
- No member adds a test file, so none touches the review coverage maps.

docs are treated as rebase-tolerant, so they add no edge: BF-MWSO8RVYBVTR and T-MWGBNFVZNXAA edit different sections of docs/OPS-MENU.md (the Beam (Mirror) dispatch; Orbit's versions), and every other document has one editor among the members. Each changelog fragment is its own file.

What runs together: the drain launches most-unblocking first, then in mint order. T-MW3WXBALBVMJ and BF-MWSO8QUCCWH9 come first (one member waits on each), then T-MWGBNFVZNXAA, then BF-MWSO8QNFBKG2, which was minted first of the new ones so that it starts among the first four. It has a deadline: the current Router activation ends 2026-11-30T20:46:31Z and its renewal should have this fix installed, so if this drain is not started by about 2026-11-27, dispatch BF-MWSO8QNFBKG2 on its own. Eleven members are free at the start; BF-MWSO8STOD5B6 waits for two of them, and BF-MWSO8T52KAJ7 for a task outside.

BF-MWSO8T52KAJ7 is held until BF-MWSJTA6Z1CKD lands, and nothing depends on BF-MWSO8T52KAJ7. If that has not happened by the time the rest have landed, the drain ends with BF-MWSO8T52KAJ7 reported blocked (`unmet_dependencies`, outside the scope) and "Not complete", which is the expected end; run the same command again once BF-MWSJTA6Z1CKD is on main. Closing this initiative waits for that: every criterion above asks for all thirteen members.

BF-MWSO8SL4KCS9 and BF-MWSO8STOD5B6 are single observations. Each may end as "not reproducible", with its recorded attempts; a worker must not route one to the operator for want of a reproduction, and nothing depends on either. T-MWINU9DKL4C8 (done) is why: it required one and held a lane for about 15 hours.

## Left out on purpose

None of these is a member, and none is linked from this file:

- BF-MWSJTA6Z1CKD: the Morse console. Agent work, dispatched by the operator on its own ahead of the live Ghostty checks that wait on it.
- RS-MWSO8TE583KH: who may dispatch. A decision only the operator can make.
- BF-MWITONUOGFG9: the Codex trust guard's test fails on the Codex installed here, so it needs a Claude worker, not Codex.
- T-MWSLKL8D2YLQ: a drain that needs you under FOR YOU, minted by another session the same day; EN-MWSO8R43JSO6 adds nothing to it.
- T-MWBO8P55M6AP: set landing back to the lander. The operator's.
- BF-MW3DJIGHR527: a security change the operator reviews personally; never drained.

Agent decision (2026-11-23, yolo): BF-MWSO8STOD5B6 waits for both T-MW3WXBALBVMJ and BF-MWSO8QUCCWH9, and nothing waits for BF-MWSO8SL4KCS9 or BF-MWSO8STOD5B6. Why: the two single observations are the members most likely to end inconclusively, so they go after any member they share a file with and never hold one. Alternatives: let BF-MWSO8QUCCWH9 wait for BF-MWSO8STOD5B6 (rejected: an unfinished observation would then hold a defect with evidence); narrow BF-MWSO8STOD5B6 to the test file (rejected: the code path its probe failed on is in ops/backlog_cli.mjs).

Agent decision (2026-11-23, yolo): no edge puts BF-MWSO8QNFBKG2 first, though it has a deadline. Why: the drain already launches it among the first four, seven days ahead of the deadline, and an edge from an unrelated member would be for show and would hold that member if it failed. Alternatives: make every other member wait for it (rejected: one worker would idle); leave it out and have the operator dispatch it (rejected: the plan names it a member, and this file says what to do if the drain starts late).

`orbit backlog delivery-map EN-MWSO8TNH9C2U` shows the members' live status; this file keeps none.


## Outcome

All 13 declared members are DONE at HEAD. The table below preserves the merged PR and successful final-head ci-ok evidence recorded by the 2026-11-27 review. These are historical source-repository numbers, imported with initial source-available release 8dc50aa; they are not PR numbers in this repository. Historical Actions run 45114063141 returns HTTP 404 here, so those old run conclusions cannot be independently queried in this repository. Current closure CI evidence belongs in the reconciliation pull request.

| Member | Pull request | `ci-ok` run on its final head |
|---|---|---|
| T-MW3WXBALBVMJ | #1464 | 45114063141 |
| BF-MWSO8QUCCWH9 | #1465 | 45115311851 |
| T-MWGBNFVZNXAA | #1466 | 45119206002 |
| BF-MWSO8QNFBKG2 | #1467 | 45119857052 |
| EN-MWSO8R43JSO6 | #1468 | 45121442075 |
| BF-MWSO8RDK0FFH | #1469 | 45122596664 |
| BF-MWSO8RN3NURT | #1470 | 45124401193 |
| BF-MWSO8RVYBVTR | #1471 | 45127706102 |
| BF-MWSO8S3SEJC8 | #1472 | 45129691818 |
| BF-MWSO8SCJPW30 | #1474 | 45131938910 |
| BF-MWSO8SL4KCS9 | #1475 | 45135329227 |
| BF-MWSO8STOD5B6 | #1476 | 45136037468 |
| BF-MWSO8T52KAJ7 | #1478 | 45138464767 |

BF-MWSO8SL4KCS9 and BF-MWSO8STOD5B6 both ended with a deterministic reproduction and repair (ending a), as recorded in their task outcomes and the surviving land-shadow and backlog-lint regression tests. Neither was closed as not reproducible.
