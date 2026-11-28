---
id: EN-MWRSKKN0XYKY
title: "Morse follow-ups: the agent-doable work"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 15
depends_on:
  - BF-MWOLXJ02K6PY
  - BF-MWOBYKDCKG41
  - BF-MWOCD1YRRRG0
  - BF-MWOLXM7X45WK
  - BF-MWOLXMWFKEW1
  - BF-MWOCD6SAEZ7Z
  - BF-MWN35U9WXXBP
  - EN-MWOCDAKU58DD
blocked_reason: null
created: 2026-11-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every member is DONE (`orbit backlog delivery-map EN-MWRSKKN0XYKY` lists no open member), each landed through its own pull request whose final head passed the required `ci-ok` check, and this file's '## Outcome' section names each member's merged pull request and its ci-ok run. Review item: the check proves the statuses and that the section exists; that each named run was green is reviewed in the pull request that adds the section."
    check:
      command: "for f in bf-mwolxj02k6py bf-mwobykdckg41 bf-mwocd1yrrrg0 bf-mwolxm7x45wk bf-mwolxmwfkew1 bf-mwocd6saez7z bf-mwn35u9wxxbp en-mwocdaku58dd; do grep -q '^status: DONE' backlog/$f.md || exit 1; done && grep -q '^## Outcome' backlog/en-mwrskkn0xyky.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The drain's view ends complete: `orbit drain EN-MWRSKKN0XYKY --check --json` names no missing member and reports every task in its scope `landed`."
    check:
      command: "bin/orbit drain EN-MWRSKKN0XYKY --check --json | node -e \"const j=JSON.parse(require('fs').readFileSync(0,'utf8'));process.exit(j.scope.missing.length===0&&j.tasks.length>0&&j.tasks.every(t=>t.state==='landed')?0:1)\""
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-accurate
    text: "A version tag follows the last member: once every member is DONE on main, a version tag (`YYYY.MM.DD-N`, docs/OPS-MENU.md, \"Orbit's versions\") contains the commit that closed each of them, so the newest eligible version carries all eight. The initiative has no single last member (lane A ends at BF-MWOCD1YRRRG0, lane B at BF-MWOLXMWFKEW1, and three members are free), so the check asks it of every member's file."
    check:
      command: "m='bf-mwolxj02k6py bf-mwobykdckg41 bf-mwocd1yrrrg0 bf-mwolxm7x45wk bf-mwolxmwfkew1 bf-mwocd6saez7z bf-mwn35u9wxxbp en-mwocdaku58dd'; for f in $m; do grep -q '^status: DONE' backlog/$f.md || exit 1; done; git fetch -q --tags origin || exit 1; for f in $m; do c=$(git log -1 --format=%H origin/main -- backlog/$f.md); git tag --contains \"$c\" | grep -qE '^[0-9]{4}[.][0-9]{2}[.][0-9]{2}-[0-9]+$' || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: suite-green
    text: "Every member is DONE and the whole suite passes on main; the push run on the last member's merge commit is the evidence."
    check:
      command: npm test
      expected_exit: 0
---

The open Morse follow-ups that an agent can do unattended, as one initiative an operator can drain on headless Codex (`orbit drain EN-MWRSKKN0XYKY --provider codex`).

Morse runs at stage `transfer` in Orbit's own repository, and its first real transfer (EN-MWK1WQUCI4XH's evidence) and the reviews around it left eight open tasks that need no operator: no live terminal check, no attended session, no decision still open. Six fix Morse itself: a resumed Claude session that cannot authenticate from its own shell, a transfer that an attach aborts, a release that a status-line refresh refuses, a stop that a starting host outlives, an update and a status that misreport a host whose process could not be checked, and a brief that offers `orbit morse propose-mint` to sessions Morse never enrolled. Two were found by Morse work and are not Morse code: the drain and the lander die unrecorded when their terminal closes (the Morse host's own fix left these siblings), and nothing catches a test fixture commit with no author identity before CI fails on it (a Morse probe test met it). Each member's file holds its own scope; this initiative adds only the order.

## Members

Lane A, ops/morse.mjs:

| # | Task | What it closes |
|---|---|---|
| A1 | [BF-MWOLXJ02K6PY](bf-mwolxj02k6py.md) | A resumed Claude session's shell authenticates as the incarnation its resume retired, and a shell with no Morse variables finds no credential |
| A2 | [BF-MWOBYKDCKG41](bf-mwobykdckg41.md) | A stop issued before the owned host registers does not cancel the launch: the host comes up after the stop was acknowledged |
| A3 | [BF-MWOCD1YRRRG0](bf-mwocd1yrrrg0.md) | `orbit update` says nothing about a Morse host whose process it could not check, and `orbit status` says that host ended |

Lane B, lib/morse/transfer.mjs:

| # | Task | What it closes |
|---|---|---|
| B1 | [BF-MWOLXM7X45WK](bf-mwolxm7x45wk.md) | Attaching to a session asked to release aborts its transfer: the lock the same session re-took at a new pid reads as changed |
| B2 | [BF-MWOLXMWFKEW1](bf-mwolxmwfkew1.md) | A short-lived status-line command, counted as a writer, refuses a release or a pause probe |

Free, each writing files no other member writes (docs/MORSE.md aside):

| # | Task | What it closes |
|---|---|---|
| F1 | [BF-MWN35U9WXXBP](bf-mwn35u9wxxbp.md) | `orbit drain` and `orbit land` end with no report, and the lander with its lease held, when their terminal closes |
| F2 | [BF-MWOCD6SAEZ7Z](bf-mwocd6saez7z.md) | Task briefs offer `orbit morse propose-mint` to an interactive Codex session and a Mirror run, which Morse does not enroll |
| F3 | [EN-MWOCDAKU58DD](en-mwocdaku58dd.md) | No static-safety rule refuses a test fixture commit that names no author identity of its own |

## Order of work

`orbit drain` runs two workers and does not check file overlap between the runs it launches together; it does honour `depends_on` (a member is free only when every dependency is DONE). So the order is written as `depends_on` edges, each for sequencing only: no member needs an earlier member's behaviour.

Three edges, from each member's `spec.effects.writes` and the files its body names:

| Edge (member → dependency) | Shared files |
|---|---|
| A2 BF-MWOBYKDCKG41 → A1 BF-MWOLXJ02K6PY | ops/morse.mjs (A1: `credential()`; A2: the owned host's start and stop) |
| A3 BF-MWOCD1YRRRG0 → A2 BF-MWOBYKDCKG41 | ops/morse.mjs (A3: `printStatus`), which A1 also writes before it; A3 reads lib/morse/host.mjs, which A2 writes |
| B2 BF-MWOLXMWFKEW1 → B1 BF-MWOLXM7X45WK | lib/morse/transfer.mjs (B1: `releaseTransfer`'s lock move; B2: `writersIn`); neighbouring paragraphs of docs/MORSE.md's 'Transfers'; B2's AC2 runs tests/morse-transfer.test.mjs, which B1 edits |

No edge crosses the lanes, and none reaches a free member. Checked against the code on origin/main at 1718a637:

- **A and B.** Lane A writes ops/morse.mjs, lib/morse/session.mjs, service.mjs and host.mjs, lib/status.mjs and the tests morse-credential (new), morse-service, update and orbit-status; lane B writes lib/morse/transfer.mjs and the tests morse-transfer and morse-writer-settle (new). A1's new test releases a transfer and its AC2 runs tests/morse-transfer.test.mjs, but it edits neither that file nor lib/morse/transfer.mjs. The helpers both lanes lean on are exported already (`operatorSession` and `owner`, plugin/lib/worktree-owner.mjs), so neither edits that file.
- **F1 and F3.** tests/drain.test.mjs (F1) runs tests/fixtures/drain/agent-stub.mjs (F3) through the drain fixture's `orbit` stand-in, and neither task edits the other's file: F1 adds a case that sends SIGHUP to the loop an existing case builds, and F3 adds one comment to the stand-in, whose text no test reads.
- **F2.** ops/task_brief.mjs and tests/morse-launch.test.mjs are its alone.
- **New test files.** A1 and B2 each add a test file, and a new test file is registered only in a map of its own under `tests/fixtures/review-coverage-extra/` (tests/review-inventory.test.mjs).

docs/MORSE.md is treated as rebase-tolerant, so it adds no edge: five members edit it, each a different passage ('Sessions' for A1, the host's stop and start for A2, whose file names no passage, 'Mint proposals' for F2, and two paragraphs of 'Transfers' for B1 and B2, which lane B orders), and a member that lands after another rebases before its pull request. Each changelog fragment is its own file.

What runs together: the drain launches most-unblocking first, then in mint order, so its first two launches are A1 (two members wait on it) and B1 (one). Five members are free at the start: A1, B1, F1, F2 and F3. A2 waits for A1, A3 for A2 and B2 for B1; F1, F2 and F3 take a worker whenever one is free. Lane A is the longest chain, three landings in a row. A1 heads it because it is the largest member and the one a real transfer needs first; A3 is last because it reads what A2 writes.

A member that waits starts from the code the earlier one left, so the line numbers its file cites (origin/main's when it was minted) will have moved: find the code by the names beside them.

F1 edits ops/drain.mjs and ops/land.mjs, the loops that a drain of this initiative runs on. The running loop is the installed copy's, which a member's pull request does not change until the next `orbit update`.

## Left out on purpose

None of these is a member, and none is linked from this file:

- BF-MWITONUOGFG9: the Codex trust guard's test fails on the installed Codex 0.171.0, so it needs a Claude worker, not Codex, and is dispatched separately.
- T-MWM592452M7Z and T-MWMGMZT4GYLI: live Ghostty checks only the operator can make.
- BF-MW3DJIGHR527: the operator reviews it personally.

Agent decision (2026-11-22, yolo): EN-MWOCDAKU58DD is free, with no edge to BF-MWN35U9WXXBP or to the members that add or edit a test file. Why: it shares no written file with any member, and its new rule reads every source under tests/ only in a way the other members already satisfy: tests/static-safety.test.mjs is in the pull-request pre-screen's floor (`PRESCREEN_FLOOR`, ops/test_affected.mjs), so every member's pull request runs the rules of its own base, and CI gives git no author identity (EN-MWOCDAKU58DD, "What is there today"), so a fixture commit that names none already fails the pull request that adds it. Alternatives: chain it after BF-MWN35U9WXXBP (rejected: the drain tests run the stand-in agent but neither task edits the other's file); run it last, after every member that writes a test file (rejected: one more landing on the end of the longest chain, to cover a commit that could only reach main by passing CI with an identity the rule does not recognise).

Agent decision (2026-11-22, yolo): ops/morse.mjs orders lane A as a chain, while docs/MORSE.md orders nothing. Why: the three lane A members edit three functions of one command file (546 lines) and A1 its imports, where a rebase can conflict and the drain has no step that checks overlap; the docs edits are separate passages that rebase cleanly. Alternatives: treat ops/morse.mjs as rebase-tolerant too (rejected: the saving is one landing's wait, and a conflict costs a headless worker a repair round); chain every member that edits docs/MORSE.md (rejected: it would put the two lanes and BF-MWOCD6SAEZ7Z in one line of six for no shared passage).

`orbit backlog delivery-map EN-MWRSKKN0XYKY` shows the members' live status; this file keeps none.

## Outcome

Drained on headless Codex on 2026-11-22 from 21:43Z to 23:35Z in one sitting: the drain's report ends "Complete: every
task in scope landed" (8 members, none folded in, none blocked or failed, each on its first attempt). All eight
launches were routed (three on gpt-6-astra high, five on gpt-6.1-sol medium). Each member's merged pull request, its
final head and the `ci-ok` run that passed on that head:

| Member | Pull request | Final head | ci-ok run |
|---|---|---|---|
| BF-MWOLXJ02K6PY | #1449 | 54ccf7e4 | 45074755333 |
| BF-MWOBYKDCKG41 | #1451 | 5f4fc0f6 | 45077834529 |
| BF-MWOCD1YRRRG0 | #1453 | 6d4f0561 | 45080819272 |
| BF-MWOLXM7X45WK | #1448 | 63d31f24 | 45074737704 |
| BF-MWOLXMWFKEW1 | #1455 | 47a28965 | 45082979226 |
| BF-MWOCD6SAEZ7Z | #1452 | 4daa0d6d | 45078588535 |
| BF-MWN35U9WXXBP | #1450 | 05da39e0 | 45076710000 |
| EN-MWOCDAKU58DD | #1454 | d7e82be7 | 45082319304 |

- The push run on the last member's merge commit (385205c3, BF-MWOLXMWFKEW1) passed the suite: run 45083986040.
- Version 2026.11.23-1 (commit 385205c3, full macOS run 45084151780) contains every member's merge. The full run was
  requested before that push run had finished, so the version step first read "its push run's ci-ok is unreadable"
  and cut nothing; re-running the version step once the push run was green cut the tag.
- Found by the workers and not minted (the drain's grant mints only what the initiative needs): Morse's notOperator
  check attributes an enrolled shell from ORBIT_MORSE_TOKEN alone; `ops/mirror_dispatch.mjs` and `orbit einstein run`
  have foreground runs whose cancellation on terminal close is unverified; a backlog-lint SIGINT check failed once
  locally and passed in isolation.
