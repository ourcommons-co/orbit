---
id: EN-MWQ2ZKMTWCUI
title: "Router programme: the agent-doable work"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 50
depends_on:
  - T-MWKFJK3FB731
  - BF-MW33DDAQJSC8
  - BF-MWN35Z30QPNW
  - BF-MWOCD9EFRQXO
  - BF-MWOCD7X8IPKC
  - BF-MW33DBOAT759
  - T-MW33LMXRX82X
  - T-MWA9SW8PYMAF
  - T-MW30UAD8KCRF
  - EN-MW33DCECIYFS
  - BF-MWOCD5PE7MDU
  - BF-MWOCDBYN0GZH
  - T-MWINU9DKL4C8
  - T-MWITGRNSMIV7
  - EN-MW2S3LG99DUC
  - T-MW1EB25ZHDKA
  - DO-MWK1WPNSH7KX
  - RS-MWK1WPZ9N7WA
  - DO-MWK1WP8PG0OZ
  - BF-MWQ40OX17C2N
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every member is DONE (`orbit backlog delivery-map EN-MWQ2ZKMTWCUI` lists no open member), each landed through its own pull request whose final head passed the required `ci-ok` check, and this file's '## Outcome' section names each member's merged pull request and its ci-ok run. Review item: the check proves the statuses and that the section exists; that each named run was green is reviewed in the pull request that adds the section."
    check:
      command: "for f in t-mwkfjk3fb731 bf-mw33ddaqjsc8 bf-mwn35z30qpnw bf-mwocd9efrqxo bf-mwocd7x8ipkc bf-mw33dboat759 t-mw33lmxrx82x t-mwa9sw8pymaf t-mw30uad8kcrf en-mw33dceciyfs bf-mwocd5pe7mdu bf-mwocdbyn0gzh t-mwinu9dkl4c8 t-mwitgrnsmiv7 en-mw2s3lg99duc t-mw1eb25zhdka do-mwk1wpnsh7kx rs-mwk1wpz9n7wa do-mwk1wp8pg0oz; do grep -q '^status: DONE' backlog/$f.md || exit 1; done && grep -q '^## Outcome' backlog/en-mwq2zkmtwcui.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The drain's view ends complete: `orbit drain EN-MWQ2ZKMTWCUI --check --json` names no missing member and reports every task in its scope `landed`."
    check:
      command: "bin/orbit drain EN-MWQ2ZKMTWCUI --check --json | node -e \"const j=JSON.parse(require('fs').readFileSync(0,'utf8'));process.exit(j.scope.missing.length===0&&j.tasks.length>0&&j.tasks.every(t=>t.state==='landed')?0:1)\""
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-accurate
    text: "A version tag follows: once DO-MWK1WP8PG0OZ, the last member, is DONE on main, a version tag (`YYYY.MM.DD-N`, docs/OPS-MENU.md, \"Orbit's versions\") contains the commit that closed it."
    check:
      command: "grep -q '^status: DONE' backlog/do-mwk1wp8pg0oz.md && git fetch -q --tags origin && c=$(git log -1 --format=%H origin/main -- backlog/do-mwk1wp8pg0oz.md) && git tag --contains \"$c\" | grep -qE '^[0-9]{4}[.][0-9]{2}[.][0-9]{2}-[0-9]+$'"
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

The Router programme's remaining work that an agent can do unattended, as one initiative an operator can drain on headless Codex (`orbit drain EN-MWQ2ZKMTWCUI --provider codex`).

The Router runs at `router.mode: automatic` in Orbit's own repository, and the programme (CH-MW2S3PNR0GSW) still has open tasks. Some of them need the operator: a live qualification, an attended pane, paid probes, an undecided trigger. The nineteen below need none of that. They fix the launch path (a long task summary gets no decision, a misleading refusal for a missing file, a malformed decision file stopping a launch, an agent's own shell named as its own competitor), make the launch log and receipts say what actually ran, cap children at every launch, add a deliberate DeepSeek pick, fix two flaky tests that can each hold a version tag back, cover the report, a routed headless parent, managed writable children and Mirror qualification with tests, and bring the Router docs up to date. Each member's file holds its own scope; this initiative adds only the order.

## Members

Lane A, the launch path:

| # | Task | What it closes |
|---|---|---|
| A1 | [T-MWKFJK3FB731](t-mwkfjk3fb731.md) | A task summary over 4096 characters gets no routing decision while the chooser previews one |
| A2 | [BF-MW33DDAQJSC8](bf-mw33ddaqjsc8.md) | `orbit router request --dispatch` misreported a missing file: the regression test that remains |
| A3 | [BF-MWN35Z30QPNW](bf-mwn35z30qpnw.md) | A headless dispatch from an agent's own shell is cut, installed and then refused as competing work |
| A4 | [BF-MWOCD9EFRQXO](bf-mwocd9efrqxo.md) | The launch-log test runs the machine's `orbit` and races its detached ledger refresh |
| A5 | [BF-MWOCD7X8IPKC](bf-mwocd7x8ipkc.md) | A headless run Morse could not enroll is told it is enrolled |
| A6 | [BF-MW33DBOAT759](bf-mw33dboat759.md) | A malformed decision file and BATCH's launch: the wording that remains |
| A7 | [T-MW33LMXRX82X](t-mw33lmxrx82x.md) | The launch log's operator-exception labels: the docs that remain |
| A8 | [T-MWA9SW8PYMAF](t-mwa9sw8pymaf.md) | DeepSeek cannot be picked deliberately at the dispatch picker |
| A9 | [T-MW30UAD8KCRF](t-mw30uad8kcrf.md) | Interactive and headless launches put no cap on subagents |
| A10 | [EN-MW33DCECIYFS](en-mw33dceciyfs.md) | What the harness applied is observed at no interactive launch, and the durable-plan receipt is always `unknown` |

Lane B, report, children and ledger:

| # | Task | What it closes |
|---|---|---|
| B1 | [BF-MWOCD5PE7MDU](bf-mwocd5pe7mdu.md) | The transfer rehearsal's test fails whenever another rehearsal runs on the machine (flaky; can hold a version tag back) |
| B2 | [BF-MWOCDBYN0GZH](bf-mwocdbyn0gzh.md) | The backlog observer's startup wait gives up on a starting owner (flaky; can hold a version tag back) |
| B3 | [T-MWINU9DKL4C8](t-mwinu9dkl4c8.md) | The report's background ledger refresh never publishes in its test on macOS |
| B4 | [T-MWITGRNSMIV7](t-mwitgrnsmiv7.md) | No test runs a routed headless parent end to end |
| B5 | [EN-MW2S3LG99DUC](en-mw2s3lg99duc.md) | A managed writable child has no writer lease; docs/PROVIDERS.md has no child-run row |
| B6 | [T-MW1EB25ZHDKA](t-mw1eb25zhdka.md) | The unrestricted Mirror qualification evidence and ledger coverage |

Fillers, new files only:

| # | Task | What it closes |
|---|---|---|
| F1 | [DO-MWK1WPNSH7KX](do-mwk1wpnsh7kx.md) | No runbook for activating the Router in an adopter project (docs/ROUTER-ADOPTING.md) |
| F2 | [RS-MWK1WPZ9N7WA](rs-mwk1wpz9n7wa.md) | No comparison of routed and default launches (docs/research/router-routed-vs-default.md) |
| F3 | [BF-MWQ40OX17C2N](bf-mwq40ox17c2n.md) | The TypeSafe bounded request cannot be renewed without a code edit, and lapses 2026-12-09 |

BF-MWQ40OX17C2N was added on 2026-11-21 at the operator's word ("add it to the Phase 2 drain but it's not important, we can defer"): it shares no written file with another member (docs/ROUTER.md aside), so it waits only on RS-MWK1WPZ9N7WA to run late, and must land before 2026-12-09.

Last:

| # | Task | What it closes |
|---|---|---|
| L | [DO-MWK1WP8PG0OZ](do-mwk1wp8pg0oz.md) | The Router docs' lines that still describe a fixed or shadow-first Router |

## Order of work

`orbit drain` runs two workers and does not check file overlap between the runs it launches together; it does honour `depends_on` (a member is free only when every dependency is DONE). So the order is written as `depends_on` edges, each for sequencing only: no member needs an earlier member's behaviour unless its own file says so.

1. **Within a lane**, each member depends on the one before it: A1 → A2 → … → A10, B1 → … → B6, F1 → F2. Lane A's members nearly all write ops/router.mjs, ops/dispatch_headless.mjs, ops/agents.zsh or the same router test files.
2. **Across lanes**, three edges, wherever a member of one lane writes a file a member of the other writes (from each member's `spec.effects.writes`):

   | Edge (member → dependency) | Shared files |
   |---|---|
   | B5 EN-MW2S3LG99DUC → A3 BF-MWN35Z30QPNW | ops/router.mjs, which A1, A2 and A3 write (A1 and A2 come in through A3) |
   | B6 T-MW1EB25ZHDKA → A6 BF-MW33DBOAT759 | tests/router-launch-sites.test.mjs (A6); lib/router/eligibility.mjs and tests/router-eligibility.test.mjs (A3, through A6) |
   | A10 EN-MW33DCECIYFS → B6 T-MW1EB25ZHDKA | tests/router-launch-sites.test.mjs (B6); lib/router/launch.mjs (B5, through B6); lib/router/report.mjs and tests/router-report.test.mjs (B3, through B6) |

   Each edge points the way that keeps both lane orders, and none closes a cycle: the later member waits on the earlier one.
3. **The last member**, DO-MWK1WP8PG0OZ, depends on every other member. It reconciles docs/ROUTER.md's stale lines, and nearly every member edits docs/ROUTER.md. In particular B6 and it both change the "Launch sites" text at the Mirror line ("Mirror (no qualified adapter)"), and both write docs/plans/model-routing.md.

docs/ROUTER.md is otherwise treated as rebase-tolerant: members edit their own sections of it, and a member that lands after another rebases before its pull request, so it adds no edge. docs/OPS-MENU.md (A3, A8) and docs/PROVIDERS.md (B5, B6) are each shared within one lane only, which its chain already orders. Each changelog fragment and each `tests/fixtures/review-coverage-extra/` map is its own file.

What runs together: the drain launches most-unblocking first, so its first two launches are A1 and B1, the lane heads. B1 to B4 run beside lane A's first members; B5 waits for A3, B6 for A6, and A10 for B6, so A7 to A9 run beside B6. F1 and F2 take a worker whenever one is free. B1 and B2 head lane B because each is a flaky test that can hold a version tag back: landing them first keeps the tags after the other members coming.

## Left out on purpose

None of these is a member, and none is linked from this file:

- BF-MW3DJIGHR527: the operator reviews it personally.
- T-MW8JQAKLWJ1P: a live qualification, the operator's.
- T-MW1QPL9D683J and T-MW1QPLDL0KH9: they need an attended ROUTER pane.
- T-MWMZ7FFU5VJK: paid Beam probes.
- EN-MWIJUK8KQQ50: it needs a live routed parent.
- T-MW30UALEB0FT and T-MW30UAPFFGWB: the review seat's trigger is undecided, and they may need CI credentials.
- T-MW30UA9DTRKH: "agreed in principle, not committed".
- BF-MWITONUOGFG9: it needs Claude, not Codex, and is dispatched separately.
- CH-MW2S3PNR0GSW: the programme itself.

Agent decision (2026-11-21, yolo): three cross-lane edges, the fewest that order every shared file, rather than one edge per pair of members that share one. Why: every other pair is already ordered through a lane chain (the table says which), and fewer edges keep the plan readable. Alternatives: an edge for every pair (rejected: the same order, written several times over); run lane B entirely after lane A (rejected: B1 to B4 share nothing with lane A, and the flaky-test fixes would wait behind ten tasks).

`orbit backlog delivery-map EN-MWQ2ZKMTWCUI` shows the members' live status; this file keeps none.

## Outcome

Drained on headless Codex from 2026-11-21T09:00Z to 2026-11-22T07:47Z, in two sittings: the drain's report ends
"Complete: every task in scope landed" (20 members and 4 tasks its workers minted, 24 landed, none blocked or failed).
Each member's merged pull request, its final head and the `ci-ok` run that passed on that head:

| Member | Pull request | Final head | ci-ok run |
|---|---|---|---|
| T-MWKFJK3FB731 | #1414 | f84f8167 | 44888937117 |
| BF-MW33DDAQJSC8 | #1417 | 3b021c6a | 44891365614 |
| BF-MWN35Z30QPNW | #1418 | 0e79ef04 | 44893232996 |
| BF-MWOCD9EFRQXO | #1421 | d2150143 | 44896420642 |
| BF-MWOCD7X8IPKC | #1423 | 8075cbef | 44898288595 |
| BF-MW33DBOAT759 | #1426 | 0a74cedf | 44902100990 |
| T-MW33LMXRX82X | #1429 | 5634a433 | 44905259584 |
| T-MWA9SW8PYMAF | #1431 | 23e08d8e | 44909488026 |
| T-MW30UAD8KCRF | #1433 | ad8ff012 | 44978424168 |
| EN-MW33DCECIYFS | #1440 | 1359bf6e | 44991567366 |
| BF-MWOCD5PE7MDU | #1415 | 1778fb53 | 44889460389 |
| BF-MWOCDBYN0GZH | #1425 | 8be2b54f | 44901507694 |
| T-MWINU9DKL4C8 | #1427, closed by #1434 | 638c4e95 | 44904577707 |
| T-MWITGRNSMIV7 | #1436 | c62fdb9a | 44980998882 |
| EN-MW2S3LG99DUC | #1437 | 2cfccbdc | 44984570453 |
| T-MW1EB25ZHDKA | #1439 | 5046dfa9 | 44987050903 |
| DO-MWK1WPNSH7KX | #1416 | a5f26659 | 44891405794 |
| RS-MWK1WPZ9N7WA | #1419 | c47b0a54 | 44893376169 |
| BF-MWQ40OX17C2N | #1420 | 92ac6d5a | 44895903990 |
| DO-MWK1WP8PG0OZ | #1441 | c08b0326 | 44996704724 |

Folded in by the drain (minted by its workers, not members): BF-MWQ7YYZDWMFX (#1422, run 44897370316),
BF-MWQAEE81DIFL (#1430, run 44905848492), BF-MWQAOU2YFPOF (#1432, run 44912248791) and BF-MWRHO0TUW1MT (#1442, run
44998381018).

- The push run on the last member's merge commit (f969501f, DO-MWK1WP8PG0OZ) passed the suite: run 44997374006.
- Version 2026.11.22-2 (commit 1718a637, full macOS run 45019546588) contains every member's merge.
- Two pull requests needed a hand: #1415 and #1427 were pinned `ready-to-land` by their workers with no lander running
  under `landing.authority: agents`, and the supervising session merged each at its pinned head (BF-MWQBKRR9BC0O fixed
  the grant wording that caused it). T-MWINU9DKL4C8 did not reproduce; the operator closed it as not reproducible
  with AC1 revised (#1434).
- Routing during the drain: 13 of 24 launches were routed. Five got no decision for the summary-length defect that
  T-MWKFJK3FB731 then fixed, one timed out the 5-second dispatch bound, and five ran the fixed launch as
  `build-unqualified` after Codex updated itself to 0.171.0 (requalified 2026-11-22, T-MW8JQAKLWJ1P).
