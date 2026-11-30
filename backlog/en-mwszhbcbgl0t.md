---
id: EN-MWSZHBCBGL0T
title: "Bugs that reach adopting projects, and the CI they cost"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - BF-MWT3DF3DEQ3G
  - T-MW2AL9ESA57W
  - T-MWN0DTZNNNI8
  - T-MWQ5YKXK3JBU
  - BF-MWEN534LX6K8
  - BF-MWANZMAHN23H
  - BF-MWAO0WXAS31V
  - BF-MWAO0VMWZM6W
  - BF-MVULJC6PXPT1
  - T-MVZTP613F46M
  - T-MVZTP5WF8AWN
  - BF-MWEN52YWDK7D
  - T-MW2ALA3B5DYA
  - BF-MWAOLA0DDUFT
  - BF-MW22ND8Y5YV2
  - BF-MW1TUJOODN5Y
  - BF-MWAO0XFUSLCP
  - BF-MWEN526G3FJC
  - BF-MWSZH9NDLX6O
  - BF-MWSXI5C9MVYX
  - BF-MWSQT6O3DZ2C
  - BF-MWAO0XYJKHB7
  - BF-MWLPSYELY0DZ
  - BF-MWSXI5OMHE36
  - BF-MWSQT72BQ1J8
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every member is DONE (`orbit backlog delivery-map EN-MWSZHBCBGL0T` lists no open member), each landed through its own pull request whose final head passed the required `ci-ok` check, and this file's '## Outcome' section names each member's merged pull request and its ci-ok run. Review item: the check proves the statuses and that the section exists; that each named run was green is reviewed in the pull request that adds the section."
    check:
      command: "for f in bf-mwt3df3deq3g t-mw2al9esa57w t-mwn0dtznnni8 t-mwq5ykxk3jbu bf-mwen534lx6k8 bf-mwanzmahn23h bf-mwao0wxas31v bf-mwao0vmwzm6w bf-mvuljc6pxpt1 t-mvztp613f46m t-mvztp5wf8awn bf-mwen52ywdk7d t-mw2ala3b5dya bf-mwaola0dduft bf-mw22nd8y5yv2 bf-mw1tujoodn5y bf-mwao0xfuslcp bf-mwen526g3fjc bf-mwszh9ndlx6o bf-mwsxi5c9mvyx bf-mwsqt6o3dz2c bf-mwao0xyjkhb7 bf-mwlpsyely0dz bf-mwsxi5omhe36 bf-mwsqt72bq1j8; do grep -q '^status: DONE' backlog/$f.md || exit 1; done && s=$(sed -n '/^## Outcome/,$p' backlog/en-mwszhbcbgl0t.md) && test -n \"$s\" && for f in bf-mwt3df3deq3g t-mw2al9esa57w t-mwn0dtznnni8 t-mwq5ykxk3jbu bf-mwen534lx6k8 bf-mwanzmahn23h bf-mwao0wxas31v bf-mwao0vmwzm6w bf-mvuljc6pxpt1 t-mvztp613f46m t-mvztp5wf8awn bf-mwen52ywdk7d t-mw2ala3b5dya bf-mwaola0dduft bf-mw22nd8y5yv2 bf-mw1tujoodn5y bf-mwao0xfuslcp bf-mwen526g3fjc bf-mwszh9ndlx6o bf-mwsxi5c9mvyx bf-mwsqt6o3dz2c bf-mwao0xyjkhb7 bf-mwlpsyely0dz bf-mwsxi5omhe36 bf-mwsqt72bq1j8; do printf '%s\\n' \"$s\" | grep -qiE \"$f.*#[0-9]+\" || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The drain's view ends complete: `orbit drain EN-MWSZHBCBGL0T --check --json` names no missing member and reports every task in its scope `landed`."
    check:
      command: "bin/orbit drain EN-MWSZHBCBGL0T --check --json | node -e \"const j=JSON.parse(require('fs').readFileSync(0,'utf8'));process.exit(j.scope.missing.length===0&&j.tasks.length>0&&j.tasks.every(t=>t.state==='landed')?0:1)\""
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-accurate
    text: "A version tag follows the last member: once every member is DONE on main, a version tag (`YYYY.MM.DD-N`, docs/OPS-MENU.md, 'Orbit's versions') contains the commit that closed each of them. A scheduled run's tag serves; none is requested for this."
    check:
      command: "m='bf-mwt3df3deq3g t-mw2al9esa57w t-mwn0dtznnni8 t-mwq5ykxk3jbu bf-mwen534lx6k8 bf-mwanzmahn23h bf-mwao0wxas31v bf-mwao0vmwzm6w bf-mvuljc6pxpt1 t-mvztp613f46m t-mvztp5wf8awn bf-mwen52ywdk7d t-mw2ala3b5dya bf-mwaola0dduft bf-mw22nd8y5yv2 bf-mw1tujoodn5y bf-mwao0xfuslcp bf-mwen526g3fjc bf-mwszh9ndlx6o bf-mwsxi5c9mvyx bf-mwsqt6o3dz2c bf-mwao0xyjkhb7 bf-mwlpsyely0dz bf-mwsxi5omhe36 bf-mwsqt72bq1j8'; for f in $m; do grep -q '^status: DONE' backlog/$f.md || exit 1; done; git fetch -q --tags origin || exit 1; for f in $m; do c=$(git log -1 --format=%H origin/main -- backlog/$f.md); git tag --contains \"$c\" | grep -qE '^[0-9]{4}[.][0-9]{2}[.][0-9]{2}-[0-9]+$' || exit 1; done"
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
    - { kind: interface, ref: "orbit backlog delivery-map EN-MWSZHBCBGL0T" }
    - { kind: interface, ref: "gh pr view" }
  outputs:
    - { kind: path, ref: backlog/en-mwszhbcbgl0t.md, ac: [AC1, AC2, AC3] }
  effects:
    writes: [backlog/en-mwszhbcbgl0t.md]
  capabilities:
    required: [gh-api]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

**Every member is DONE: 25 of 25.** What is left is an Outcome section in this file and the close
(`node ops/backlog_cli.mjs done EN-MWSZHBCBGL0T`), in a backlog-only pull request. The review changes no status, so the
task stays TODO for whoever takes it; its points now say what is left: 1, not the sum of its members (53). A spec block was added.

The members, as the review read them on 2026-11-27 (the pull request that closed each, and the `ci-ok` run on
its final head, each a success). Check them before copying them into the Outcome:

| Member | Pull request | `ci-ok` run on its final head |
|---|---|---|
| BF-MWT3DF3DEQ3G | #1481 | 45154236862 |
| BF-MWEN534LX6K8 | #1483 | 45159407730 |
| BF-MWANZMAHN23H | #1484 | 45167334344 |
| BF-MWEN52YWDK7D | #1486 | 45173677931 |
| BF-MWAO0WXAS31V | #1487 | 45179715504 |
| BF-MW22ND8Y5YV2 | #1488 | 45186651978 |
| BF-MWAO0VMWZM6W | #1489 | 45193034104 |
| BF-MVULJC6PXPT1 | #1490 | 45202595256 |
| T-MVZTP613F46M | #1491 | 45209331842 |
| BF-MWSZH9NDLX6O | #1492 | 45215507986 |
| T-MVZTP5WF8AWN | #1493 | 45236045885 |
| BF-MWSXI5C9MVYX | #1494 | 45243582631 |
| T-MW2ALA3B5DYA | #1495 | 45248267554 |
| BF-MWAO0XFUSLCP | #1496 | 45253482440 |
| BF-MWEN526G3FJC | #1497 | 45262411377 |
| BF-MW1TUJOODN5Y | #1499 | 45270556479 |
| T-MW2AL9ESA57W | #1500 | 45275292548 |
| BF-MWAO0XYJKHB7 | #1501 | 45282569388 |
| BF-MWAOLA0DDUFT | #1502 | 45280717558 |
| T-MWN0DTZNNNI8 | #1503 | 45284904055 |
| T-MWQ5YKXK3JBU | #1504 | 45288809662 |
| BF-MWSQT6O3DZ2C | #1505 | 45290728985 |
| BF-MWSQT72BQ1J8 | #1506 | 45293697205 |
| BF-MWSXI5OMHE36 | #1508 | 45295703675 |
| BF-MWLPSYELY0DZ | #1515 | 45312474159 |

Five more tasks were folded into this initiative's drain and are DONE, but are named neither in `depends_on` nor
below: BF-MWT98AZAU16Q, BF-MWTFMEIHMRWH, BF-MWTVSZRV9P0Q, BF-MWT3P2XXOY5N and BF-MWTYRYXVW1II. The Outcome may
name them; their pull requests were not looked up. AC2 and AC3 assert landed state and pass today, as they should.

AC1 failed today only for the missing Outcome heading, and an empty heading would have satisfied it. It now
requires the section to name every member with its pull request number.

The open bugs an adopting project meets through Orbit's shared tools, with three that cost or protect the CI budget both draw on, as one initiative an operator can drain on headless Codex (`orbit drain EN-MWSZHBCBGL0T --provider codex --workers 1`).

On 2026-11-23 the operator set the priority: fix bugs and broken features, and otherwise keep GitHub Actions for an adopting project's pilot, Orbit work that also helps that project included. A member is here because the project's own Orbit config and the code say it meets the bug: the worktree and dispatch helpers, the guards, yolo's rules, BATCH, seedlings, UNBLOCK, `orbit update` and the Ops screens are the same for every project. Three are here on the operator's word instead: T-MWQ5YKXK3JBU (a decision that may cut CI), and the two Morse screens BF-MWSXI5C9MVYX and BF-MWSQT6O3DZ2C. Each member's file holds its own scope; this initiative adds only the order.

## Members

First:

| Task | What it closes |
|---|---|
| [BF-MWT3DF3DEQ3G](bf-mwt3df3deq3g.md) | A killed test leaves shells that loop for days and load the machine |

CI and its budget:

| Task | What it closes |
|---|---|
| [T-MW2AL9ESA57W](t-mw2al9esa57w.md) | A spent Actions budget on a later page of the billing answer is not read, so launches are not held |
| [T-MWN0DTZNNNI8](t-mwn0dtznnni8.md) | tests/run-update-freeze.test.mjs can hang a run |
| [T-MWQ5YKXK3JBU](t-mwq5ykxk3jbu.md) | The decision on main push runs that retest a tree a green pull request already tested |

Worktrees and dispatch (ops/agents.zsh):

| Task | What it closes |
|---|---|
| [BF-MWEN534LX6K8](bf-mwen534lx6k8.md) | A GitHub lookup on every refresh, past its one-minute cache |
| [BF-MWANZMAHN23H](bf-mwanzmahn23h.md) | Dispatch's continue misses the existing worktree when a field of the guard's reply is empty |
| [BF-MWAO0WXAS31V](bf-mwao0wxas31v.md) | A failed read that decides a hold or a dispatch discards its reason, and one fails open |
| [BF-MWAO0VMWZM6W](bf-mwao0vmwzm6w.md) | A worktree loses its task hold in the middle of a rebase |
| [BF-MVULJC6PXPT1](bf-mvuljc6pxpt1.md) | wt clean waits without a bound on the trash claim lock |
| [T-MVZTP613F46M](t-mvztp613f46m.md) | An ended Claude session keeps its worktree lock, so its row cannot be removed |
| [T-MVZTP5WF8AWN](t-mvztp5wf8awn.md) | wt clean leaves the Agent View row of every worktree it removes |

Guards and yolo (plugin/lib/rule-guard.mjs):

| Task | What it closes |
|---|---|
| [BF-MWEN52YWDK7D](bf-mwen52ywdk7d.md) | In yolo a session cannot remove a worktree it unlocked itself |
| [T-MW2ALA3B5DYA](t-mw2ala3b5dya.md) | Queueing a merge is refused while a required check has not reported |
| [BF-MWAOLA0DDUFT](bf-mwaola0dduft.md) | The refusal of a resumed subagent in its old worktree does not say why |

BATCH, seedlings, UNBLOCK and update:

| Task | What it closes |
|---|---|
| [BF-MW22ND8Y5YV2](bf-mw22nd8y5yv2.md) | A BATCH supervisor can take a healthy agent for a hung one |
| [BF-MW1TUJOODN5Y](bf-mw1tujoodn5y.md) | A seedling landing with nothing to land pushes and fails |
| [BF-MWAO0XFUSLCP](bf-mwao0xfuslcp.md) | UNBLOCK reuses a day-old branch and does not say it is behind |
| [BF-MWEN526G3FJC](bf-mwen526g3fjc.md) | orbit update warns about runs their program recorded as ended |

Screens:

| Task | What it closes |
|---|---|
| [BF-MWSZH9NDLX6O](bf-mwszh9ndlx6o.md) | A symbol the terminal draws two columns wide counts as one, so rows wrap and the console loses its header |
| [BF-MWSXI5C9MVYX](bf-mwsxi5c9mvyx.md) | The Morse question screen staircases, drops text and numbers its lines |
| [BF-MWSQT6O3DZ2C](bf-mwsqt6o3dz2c.md) | A terminal's reply closes the Morse picker |

Drains and Morse (added on 2026-11-23, when the project was found to use both):

| Task | What it closes |
|---|---|
| [BF-MWLPSYELY0DZ](bf-mwlpsyely0dz.md) | Ops DRAIN keeps saying needs you after an ended drain's leftovers have landed |
| [BF-MWSXI5OMHE36](bf-mwsxi5omhe36.md) | A worker's note reaches the operator as a decision |
| [BF-MWSQT72BQ1J8](bf-mwsqt72bq1j8.md) | A transfer's status is painted over before it can be read |

Last:

| Task | What it closes |
|---|---|
| [BF-MWAO0XYJKHB7](bf-mwao0xyjkhb7.md) | A failed child process is reported with an empty reason (16 source files) |

## Order of work

`orbit drain` does not check file overlap; it honours `depends_on`. So each edge is for sequencing only, one for each pair of members whose `spec.effects.writes` share a source or test file, less those another edge already orders.

| Member | After | Shared files |
|---|---|---|
| BF-MWEN534LX6K8 | BF-MWT3DF3DEQ3G | tests/ops-tooling.test.mjs, and tests/ops-worktrees.test.mjs and tests/for-you.test.mjs for the members behind it |
| BF-MWSXI5C9MVYX | BF-MWT3DF3DEQ3G | tests/morse-console.test.mjs |
| BF-MWANZMAHN23H, BF-MWAO0WXAS31V, BF-MWAO0VMWZM6W, BF-MVULJC6PXPT1 | the one before it, BF-MWEN534LX6K8 first | ops/agents.zsh |
| BF-MWSZH9NDLX6O | BF-MWEN534LX6K8 | tests/ops-tooling.test.mjs |
| T-MVZTP613F46M | BF-MWAO0WXAS31V | tests/ops-backlog.test.mjs |
| T-MVZTP613F46M | BF-MWEN52YWDK7D | plugin/lib/worktree-owner.mjs |
| T-MVZTP613F46M | BF-MW22ND8Y5YV2 | tests/fixtures/review-coverage.json, docs/REVIEW.md |
| T-MVZTP5WF8AWN | BF-MVULJC6PXPT1, BF-MWSZH9NDLX6O, T-MVZTP613F46M | ops/agents.zsh, tests/ops-worktrees.test.mjs, tests/ops-tooling.test.mjs; the lock's release is better there before the row's removal |
| T-MW2ALA3B5DYA, BF-MWAOLA0DDUFT | BF-MWEN52YWDK7D, then in that order | plugin/lib/rule-guard.mjs, plugin/lib/autonomy.mjs and their tests |
| BF-MWSQT6O3DZ2C | BF-MWSXI5C9MVYX | ops/morse_terminal.mjs, ops/morse_console.mjs, tests/morse-operator.test.mjs |
| BF-MWSQT72BQ1J8 | BF-MWSXI5C9MVYX | ops/ops_menu.zsh, tests/ops-morse.test.mjs |
| BF-MWAO0XYJKHB7 | T-MVZTP5WF8AWN, BF-MWAO0XFUSLCP | tests/fixtures/review-coverage.json, docs/REVIEW.md, ops/unblock.mjs; it is the widest, so it runs late |

BF-MWT3DF3DEQ3G was added on 2026-11-23 at the operator's word, to land first: until it does, each killed run of a member's tests can leave more of the shells that loaded the machine and held the last drain's launches.

docs/OPS-MENU.md and docs/DRAIN.md are treated as rebase-tolerant, so they add no edge: members edit their own sections. docs/README.md is T-MWQ5YKXK3JBU's alone here.

Start it only when the drain of EN-MWSO8TNH9C2U has ended: that initiative's BF-MWSO8T52KAJ7 writes ops/ops_menu.zsh and tests/ops-morse.test.mjs, as BF-MWSXI5C9MVYX does. One worker is enough and keeps the project's one-drain, two-worker grant clear.

## Left out on purpose

None of these is a member, and none is linked from this file:

- Do not reach a project with its own backlog CLI and REFRESH script: BF-MW2VZTLJ070M, BF-MWAO0VWN2PXJ, BF-MWAOFV7Z8OAT, BF-MWEUQWFZFIEG, BF-MWG7D4XQ1M07, BF-MWG7D566WWFH, T-MW1F5PVE5ZHM (the shared observer and index); BF-MWAO0YH8QP8H, BF-MWAO0YZMH4MC, T-MW1RBM0N7OXX (REFRESH); T-MWLNU11QVDX4 (requireSpec).
- Einstein, Mirror and programs, not yet judged against the project's use of them: BF-MVUYYW0JIX5K, BF-MWM0NUGTONU5, T-MW1GMTFSD3XN, T-MVULFARGQSIW, T-MW2BQAE134OL; and BF-MWEN652B2DJD (Orbit's own mints).
- BF-MWEN52QGNT8O: not seen, as each of the 13 Codex workers of EN-MWSO8TNH9C2U's drain left a valid record. T-MWB5SNJOIDUO: `_wt_untake` releases only what its shell reserved since ce9acb45. T-MW3W8O4LV17O: BF-MWLPSYELY0DZ closes it.
- The operator's: BF-MW3DJIGHR527, BF-MW3DJISP8OAW, BF-MW3DJJ51O5FS, BF-MW3DJJAYOZQ9, BF-MW3DJJNCI3M5, BF-MW3FI0Z4GTSO, T-MW3FISJT0JGS, T-MW3FIT16GT1W (security reviews), T-MVUWA6LTM8DF (a live terminal).
- T-MVZTP65OSH7B reaches an adopting project but rests on unverified client behaviour; BF-MWITONUOGFG9 needs Claude, not Codex.
- Orbit's own tests and tooling: the PTY and timing cases, T-MVTP1SFJ014Q, T-MW8FZ4L6W088, BF-MWRSQZB0K6SP.
- RS-MWSZPLI60RGP, split from BF-MW1TUJOODN5Y: an investigation.

Agent decision (2026-11-23, yolo): an edge for each shared source or test file and none for priority. Why: a member that fails twice blocks what depends on it, so an edge without a shared file costs safety for nothing. Alternatives: put the budget fix before everything (rejected: its failure would block unrelated members); one chain of all members (rejected: the same, and no second worker could ever help).
Agent decision (2026-11-23, yolo): the bugs that cannot reach an adopting project stay out even where they are ready. Why: the operator reserved the CI budget. Alternatives: every ready bug (rejected: spends the budget on Orbit alone); only the CI tasks (rejected: the operator asked for every bug that reaches the project).

`orbit backlog delivery-map EN-MWSZHBCBGL0T` shows the members' live status; this file keeps none.


## Outcome

All 25 declared members are DONE at HEAD. The table below preserves the merged PR and successful final-head ci-ok evidence recorded by the 2026-11-27 review. These are historical source-repository numbers, imported with initial source-available release 8dc50aa; they are not PR numbers in this repository. Historical Actions run 45114063141 returns HTTP 404 here, so those old run conclusions cannot be independently queried in this repository. Current closure CI evidence belongs in the reconciliation pull request.

| Member | Pull request | `ci-ok` run on its final head |
|---|---|---|
| BF-MWT3DF3DEQ3G | #1481 | 45154236862 |
| BF-MWEN534LX6K8 | #1483 | 45159407730 |
| BF-MWANZMAHN23H | #1484 | 45167334344 |
| BF-MWEN52YWDK7D | #1486 | 45173677931 |
| BF-MWAO0WXAS31V | #1487 | 45179715504 |
| BF-MW22ND8Y5YV2 | #1488 | 45186651978 |
| BF-MWAO0VMWZM6W | #1489 | 45193034104 |
| BF-MVULJC6PXPT1 | #1490 | 45202595256 |
| T-MVZTP613F46M | #1491 | 45209331842 |
| BF-MWSZH9NDLX6O | #1492 | 45215507986 |
| T-MVZTP5WF8AWN | #1493 | 45236045885 |
| BF-MWSXI5C9MVYX | #1494 | 45243582631 |
| T-MW2ALA3B5DYA | #1495 | 45248267554 |
| BF-MWAO0XFUSLCP | #1496 | 45253482440 |
| BF-MWEN526G3FJC | #1497 | 45262411377 |
| BF-MW1TUJOODN5Y | #1499 | 45270556479 |
| T-MW2AL9ESA57W | #1500 | 45275292548 |
| BF-MWAO0XYJKHB7 | #1501 | 45282569388 |
| BF-MWAOLA0DDUFT | #1502 | 45280717558 |
| T-MWN0DTZNNNI8 | #1503 | 45284904055 |
| T-MWQ5YKXK3JBU | #1504 | 45288809662 |
| BF-MWSQT6O3DZ2C | #1505 | 45290728985 |
| BF-MWSQT72BQ1J8 | #1506 | 45293697205 |
| BF-MWSXI5OMHE36 | #1508 | 45295703675 |
| BF-MWLPSYELY0DZ | #1515 | 45312474159 |
