# CI cost of red and re-run attempts: Orbit `test.yml`, 2026-10-13 to 2026-10-24

Source: `gh run list (1,000 runs)` (1000 runs, 2026-10-13T01:07:37Z to 2026-10-24T17:51:52Z); per-attempt jobs and failed-job logs from the GitHub API, in `runs.json` (103 runs) and `baseline.json` (60 runs). Minutes are job wall-clock minutes (completed_at minus started_at), not billed minutes (GitHub rounds each job up to a whole minute and bills macOS at a higher rate).

## Baseline (successful first attempts)

Sample: first-attempt successful runs, 30 evenly spaced pull_request runs and 30 evenly spaced push runs (index floor(i*N/30)), oldest first; pools 471 PR and 426 push runs.

Full matrix: 29 sampled runs (22 PR, 7 push).

| Job (full matrix) | n | median min | p90 min |
|---|---|---|---|
| scope | 29 | 0.2 | 0.2 |
| test (ubuntu-latest, 1) | 29 | 7.4 | 10.2 |
| test (ubuntu-latest, 2) | 29 | 7.7 | 11.4 |
| test (ubuntu-latest, 3) | 16 | 6.0 | 6.9 |
| test-macos | 18 | 6.3 | 7.2 |
| ci-ok | 29 | 0.1 | 0.1 |
| all jobs of a run (runner-minutes) | 29 | 26.5 | 31.6 |

| Path | n (PR / push) | median created-to-ci-ok min | p90 | median runner-min per run |
|---|---|---|---|---|
| full-matrix | 29 (22 / 7) | 9.7 | 12.5 | 26.5 |
| backlog-only | 9 (5 / 4) | 0.9 | 1.1 | 0.8 |
| reuse-verified | 15 (0 / 15) | 0.5 | 0.5 | 0.3 |
| other | 7 (3 / 4) | 14.4 | 18.2 | 19.7 |

## Red, cancelled and re-run runs

Outcome classes: `flake` = a red attempt followed by a green attempt of the same run (same commit, no change); `fix-round` = the run ended red and a later run on the same branch has a new headSha; `cancelled` = cancelled while a newer run with a new headSha on the same branch was created before its last job ended (+2 min); `cancelled-by-rerun` = a cancelled attempt followed by a re-run attempt of the same run, or a run cancelled when a re-run attempt of another run on its branch started (within 3 min); `red-unresolved` = red with no later run on a new sha and no later green on the branch inside the window; `main-red` = a push to main with a red attempt (the runs that followed on main are listed); `unclassified` = none of these, with the facts.

| Run | Created (UTC) | Event | Branch (PR) | Attempts | Failed jobs | Failing test files and tests | Outcome | Non-green runner-min |
|---|---|---|---|---|---|---|---|---|
| 38335747273 | 10-13 02:12 | PR | feat/p3-socrates-einstein-2-unit-1 (#245) | 1 (cancelled) | - | - | cancelled by 38335814903 | 3.2 |
| 38336655240 | 10-13 02:23 | push | main (#246) | 1 (failure) | test (macos-latest | install.test.mjs: "Ctrl-C stops a long install command and removes its progress buffers" | main-red; next on main: 38336832687 cancelled, 38337017327 cancelled, 38337631230 success | 19.9 |
| 38336832687 | 10-13 02:25 | push | main (#245) | 1 (cancelled) | - | - | cancelled by 38337017327 | 0.0 |
| 38337017327 | 10-13 02:28 | push | main (#248) | 1 (cancelled) | - | - | cancelled by 38337631230 | 0.0 |
| 38345075131 | 10-13 04:09 | PR | feat/p3-socrates-einstein-2-unit-2 (#249) | 1 (cancelled) | - | - | cancelled by 38345123336 | 2.1 |
| 38353840642 | 10-13 05:54 | PR | feat/p3-socrates-einstein-2-unit-3 (#252) | 1 (cancelled) | test (macos-latest | operator-docs.test.mjs: "operator docs have valid local Markdown targets and anchors" | cancelled by 38354443350 | 11.7 |
| 38354443350 | 10-13 06:01 | PR | feat/p3-socrates-einstein-2-unit-3 (#252) | 1 (failure) | test (macos-latest | run.test.mjs: "member pending boundary waits only for the preceding unit, expires ..." | fix-round | 15.8 |
| 38364600102 | 10-13 07:44 | push | main (#256) | 2 (success → cancelled) | - | - | cancelled by 38365412696 | 0.0 |
| 38373909415 | 10-13 09:06 | PR | feat/p3-socrates-einstein-2-unit-5 (#260) | 1 (cancelled) | - | - | cancelled by 38373934411 | 1.7 |
| 38373934411 | 10-13 09:06 | PR | feat/p3-socrates-einstein-2-unit-5 (#260) | 1 (failure) | test (macos-latest, test (ubuntu-latest | operator-docs.test.mjs: "operator docs have valid local Markdown targets and anchors" | fix-round | 18.4 |
| 38381948028 | 10-13 10:14 | push | main (#261) | 1 (failure) | test (ubuntu-latest | backlog-map-render.test.mjs: "rendering a 200-task generated backlog (facts, table, flow and Merm..." | main-red; next on main: 38382448845 success, 38383725134 success, 38393696869 success | 17.5 |
| 38393782997 | 10-13 11:57 | PR | feat/p3-socrates-einstein-2-unit-7 (#264) | 1 (cancelled) | - | - | cancelled by 38394355047 | 10.7 |
| 38411965651 | 10-13 14:16 | PR | feat/p3-socrates-einstein-3-unit-1 (#269) | 1 (failure) | test (ubuntu-latest, test (macos-latest | review-inventory.test.mjs: "R16: every tracked runtime file is reviewed and mapped to an existi..." | red-unresolved | 19.4 |
| 38422890684 | 10-13 15:32 | PR | feat/p3-socrates-einstein-3-unit-2 (#272) | 1 (cancelled) | - | - | cancelled by 38423156132 | 5.7 |
| 38423156132 | 10-13 15:33 | PR | feat/p3-socrates-einstein-3-unit-2 (#272) | 1 (cancelled) | - | - | cancelled by 38424635241 | 16.6 |
| 38424635241 | 10-13 15:44 | PR | feat/p3-socrates-einstein-3-unit-2 (#272) | 1 (cancelled) | - | - | cancelled by 38424778417 | 0.0 |
| 38432073225 | 10-13 16:37 | PR | feat/p3-socrates-einstein-3-unit-3 (#274) | 1 (cancelled) | - | - | cancelled by 38433227648 | 15.4 |
| 38435706855 | 10-13 17:04 | PR | chore/program-2026-10-11-3-boundary (#275) | 1 (cancelled) | - | - | cancelled by 38435765167 | 3.4 |
| 38462071465 | 10-13 20:20 | push | main (#279) | 1 (failure) | test (macos-latest | ops-ui.test.mjs: "/bin/bash SIGINT" | main-red; next on main: 38462396550 success, 38465817433 success, 38465926862 cancelled | 17.7 |
| 38465926862 | 10-13 20:49 | push | main (#282) | 1 (cancelled) | - | - | cancelled by 38466290584 | 0.0 |
| 38466038438 | 10-13 20:50 | PR | worktree-chore+dedupe-green-base-gate (#283) | 1 (cancelled) | - | - | cancelled by 38466080869 | 0.1 |
| 38484719678 | 10-13 23:31 | push | main (#287) | 1 (failure) | test (macos-latest | ops-ui.test.mjs: "zsh SIGINT" | main-red; next on main: 38488165918 failure, 38489911086 success, 38501365570 success | 17.8 |
| 38488165918 | 10-14 00:05 | push | main (#288) | 1 (failure) | test (macos-latest | ops-ui.test.mjs: "/bin/bash SIGINT" | main-red; next on main: 38489911086 success, 38501365570 success, 38502701466 success | 20.4 |
| 38505304428 | 10-14 03:15 | PR | worktree-base-verdict (#293) | 1 (cancelled) | test (macos-latest | review-inventory.test.mjs: "R16: every tracked runtime file is reviewed and mapped to an existi..." | cancelled by 38506083513 | 16.4 |
| 38524322723 | 10-14 06:47 | push | main (#294) | 1 (failure) | test (macos-latest | install.test.mjs: "Ctrl-C stops a long install command and removes its progress buffers" | main-red; next on main: 38524709382 success, 38527582906 success, 38535567553 success | 21.6 |
| 38534542631 | 10-14 08:21 | PR | feat/en-mv7qzuixsks1-en-mv7qzuw9ufo5-knowledge (#297) | 1 (cancelled) | - | - | cancelled by 38535550203 | 14.9 |
| 38551136169 | 10-14 10:39 | PR | feat/en-mv7vmkga8tvn-nf-mv7vmkktybf4 (#303) | 1 (cancelled) | test (macos-latest | review-inventory.test.mjs: "R16: every tracked runtime file is reviewed and mapped to an existi..." | cancelled by 38552150877 | 15.4 |
| 38551294844 | 10-14 10:41 | PR | feat/ch-mv7i005zyosr-shard-the-ubuntu-test-job-and-aggregate (#302) | 1 (cancelled) | ubuntu-1, test (macos-latest, all | scan.test.mjs: "Orbit holds nothing project-specific or secret: no denylisted name,..." | cancelled by 38551710701 | 4.9 |
| 38552150877 | 10-14 10:48 | PR | feat/en-mv7vmkga8tvn-nf-mv7vmkktybf4 (#303) | 1 (cancelled) | - | - | cancelled by 38553161346 | 15.5 |
| 38553085050 | 10-14 10:56 | PR | feat/ch-mv7i005zyosr-shard-the-ubuntu-test-job-and-aggregate (#302) | 1 (cancelled) | ci-ok only | - | cancelled by 38553856264 | 19.8 |
| 38553636001 | 10-14 11:01 | PR | feat/rs-mv7qzunagbtt-retrieval-evaluation-of-the-design-map-o (#304) | 1 (cancelled) | test (macos-latest | operator-docs.test.mjs: "operator docs have valid local Markdown targets and anchors" | cancelled by 38554755416 | 16.2 |
| 38562206003 | 10-14 12:13 | PR | feat/nf-mv7vmktf037z-design-map-intake-for-ietf-rfcs-requirem (#309) | 1 (failure) | test (macos-latest, all, ubuntu-1 | review-inventory.test.mjs: "R16: every tracked runtime file is reviewed and mapped to an existi..." | fix-round | 20.3 |
| 38574312700 | 10-14 13:44 | PR | feat/en-mv847s0ofngi-hybrid-design-map-search-answers-in-unde (#320) | 1 (cancelled) | ci-ok only | - | cancelled by 38574795495 | 12.1 |
| 38576289709 | 10-14 13:57 | PR | feat/en-mv847s0ofngi-hybrid-design-map-search-answers-in-unde (#320) | 1 (cancelled) | ci-ok only | - | cancelled by 38576417173 | 4.8 |
| 38585243622 | 10-14 14:58 | PR | feat/bf-mv82d6415ks5-make-github-headroom-cache-tests-indepen (#325) | 1 (cancelled) | ubuntu-1, test (macos-latest, all | scan.test.mjs: "Orbit holds nothing project-specific or secret: no denylisted name,..." | cancelled by 38585639081 | 4.9 |
| 38585649094 | 10-14 15:01 | PR | feat/t-mv7zkadk45gl-make-cached-preview-elapsed-time-asserti (#326) | 1 (cancelled) | test (macos-latest, all, ubuntu-1 | scan.test.mjs: "Orbit holds nothing project-specific or secret: no denylisted name,..." | cancelled by 38586146822 | 5.0 |
| 38588385120 | 10-14 15:20 | PR | feat/nf-mv84m45mc0vh-confine-query-embedding-before-enabling (#328) | 1 (cancelled) | ci-ok only | - | cancelled by 38589216783 | 18.2 |
| 38589216783 | 10-14 15:25 | PR | feat/nf-mv84m45mc0vh-confine-query-embedding-before-enabling (#328) | 1 (failure) | ubuntu-2 | design-map-mcp.test.mjs: "confined MCP finds a paraphrase absent from BM25 and filters domain...", "actual encoder subprocess cannot read sources or map, write model/m...", "failed confined inference falls back and subsequent lexical/get req..." +3 | fix-round | 22.2 |
| 38591661490 | 10-14 15:42 | PR | feat/nf-mv84m45mc0vh-confine-query-embedding-before-enabling (#328) | 1 (cancelled) | ci-ok only | - | cancelled by 38591737709 | 4.7 |
| 38591737709 | 10-14 15:42 | PR | feat/nf-mv84m45mc0vh-confine-query-embedding-before-enabling (#328) | 1 (failure) | ubuntu-2 | design-map-mcp.test.mjs: "confined MCP finds a paraphrase absent from BM25 and filters domain...", "actual encoder subprocess cannot read sources or map, write model/m...", "failed confined inference falls back and subsequent lexical/get req..." +4 | fix-round | 25.5 |
| 38594765464 | 10-14 16:03 | PR | feat/nf-mv84m45mc0vh-confine-query-embedding-before-enabling (#328) | 1 (failure) | test (macos-latest, all | install.test.mjs: "Ctrl-C stops a long install command and removes its progress buffers" | red-unresolved | 25.3 |
| 38643930643 | 10-14 21:55 | push | main (#339) | 1 (failure) | test (macos-latest, all | run.test.mjs: "member pending boundary waits only for the preceding unit, expires ..." | main-red; next on main: 38645935904 success, 38650050379 success, 38651494243 success | 25.8 |
| 38658720308 | 10-15 00:12 | PR | chore/mint-brainstorm-einstein-2026-10-15-verification-gaps-bf (#346) | 1 (failure) | ubuntu-2, test (macos-latest, all | operator-docs.test.mjs: "operator docs have valid local Markdown targets and anchors" | fix-round | 26.5 |
| 38658994221 | 10-15 00:15 | PR | worktree-project-knowledge-map (#347) | 1 (failure) | test (macos-latest, all, ubuntu-1 | design-map-faithfulness.test.mjs: "paired snapshots reproduce selection from the frozen processed popu..." | fix-round | 25.2 |
| 38659095911 | 10-15 00:16 | push | main (#344) | 1 (failure) | ubuntu-2, test (macos-latest, all | operator-docs.test.mjs: "operator docs have valid local Markdown targets and anchors"; install.test.mjs: "Ctrl-C stops a long install command and removes its progress buffers" | main-red; next on main: 38662476712 success, 38663795491 success, 38666518203 success | 25.5 |
| 38661216222 | 10-15 00:38 | PR | worktree-einstein-live (#348) | 1 (failure) | ubuntu-2, test (macos-latest, all | operator-docs.test.mjs: "operator docs have valid local Markdown targets and anchors" | fix-round | 27.0 |
| 38704568701 | 10-15 08:17 | PR | chore/program-2026-10-15-1-boundary (#383) | 2 (failure → success) | a1: test (macos-latest, all | a1 install.test.mjs: "Ctrl-C stops a long install command and removes its progress buffers" | flake | 26.3 |
| 38744730285 | 10-15 13:40 | PR | feat/bf-mv8zqsslt7lf-clean-up-s-preview-prints-shell-errors-f (#374) | 1 (cancelled) | ci-ok only | - | cancelled by 38744777225 | 4.7 |
| 38844654205 | 10-16 03:16 | PR | docs/relocate-validation-runbook (#386) | 1 (failure) | test (macos-latest, all, ubuntu-2 | operator-docs.test.mjs: "the audience index links every top-level guide and appendix, and gu..." | fix-round | 26.0 |
| 38859645986 | 10-16 06:09 | PR | feat/en-mv9fdo59o055-one-full-test-suite-at-a-time-per-machin (#389) | 1 (failure) | test (macos-latest, all | ops-load.test.mjs: "load run serialises concurrent callers across directories, prioriti..." | fix-round | 29.3 |
| 38871265822 | 10-16 08:04 | PR | feat/ch-mv9f0fmrn54s-macos-runs-on-main-pushes-and-merge-grou (#391) | 1 (failure) | ubuntu-2 | ops-worktrees.test.mjs: "preview ages survive a vanishing worktree: _wt_times prints - field..." | fix-round | 21.6 |
| 39001493041 | 10-17 04:09 | push | main (#397) | 1 (failure) | test-macos | ops-load.test.mjs: "load run serialises concurrent callers across directories, prioriti..." | main-red; next on main: 39003857497 success, 39009350500 success, 39014435115 success | 22.8 |
| 39196077979 | 10-19 03:44 | PR | feat/ch-mvemuce0j54r-program-tests-reach-init-and-rebase-in-p (#418) | 1 (failure) | ubuntu-1 | design-map.test.mjs: "tests/design-map.test.mjs" | fix-round | 28.0 |
| 39197767409 | 10-19 04:05 | PR | feat/bf-mvemuci6skga-the-tested-tree-record-takes-its-base-fr (#420) | 1 (failure) | ubuntu-1, ubuntu-2, test-macos | design-map.test.mjs: "tests/design-map.test.mjs"; design-map-mcp.test.mjs: "tests/design-map-mcp.test.mjs"; ops-ui.test.mjs: "BACKLOG PTY driver negative control exits within its deadline when ..." | fix-round | 30.5 |
| 39198928341 | 10-19 04:19 | PR | feat/bf-mvemuci6skga-the-tested-tree-record-takes-its-base-fr (#420) | 1 (failure) | test-macos | ops-ui.test.mjs: "BACKLOG PTY driver negative control exits within its deadline when ..." | fix-round | 29.2 |
| 39199741714 | 10-19 04:29 | push | main (#418) | 1 (failure) | test-macos | design-map-mcp.test.mjs: "tests/design-map-mcp.test.mjs"; ops-ui.test.mjs: "BACKLOG PTY driver negative control exits within its deadline when ..." | main-red; next on main: 39200938624 success, 39206307612 success, 39206439015 success | 29.0 |
| 39204447696 | 10-19 05:25 | PR | feat/ch-mven9tdhonja-refresh-the-ci-timing-snapshot-from-a-ru (#421) | 2 (failure → success) | a1: ubuntu-2 | a1 design-map-mcp.test.mjs: "tests/design-map-mcp.test.mjs" | flake | 25.2 |
| 39206579134 | 10-19 05:50 | PR | feat/bf-mv99in272tue-a-yolo-program-boundary-cannot-write-the (#423) | 2 (failure → success) | a1: test-macos | a1 ops-ui.test.mjs: "BACKLOG PTY driver negative control exits within its deadline when ..." | flake | 26.2 |
| 39212977040 | 10-19 06:57 | PR | feat/t-mverdq0by13u-backlog-pty-negative-control-killed-mid (#426) | 1 (failure) | ubuntu-2 | ops-ui.test.mjs: "BACKLOG PTY driver negative control accepts refusal when all output..." | fix-round | 27.4 |
| 39240024638 | 10-19 10:47 | PR | feat/en-mveuzha0ngl4-program-dry-runs-reach-run-mjs-in-proces (#431) | 1 (failure) | ubuntu-1, test-macos | program.test.mjs: "program dry timeout cleans up an active supervisor and its stub wor..." | fix-round | 20.3 |
| 39263349214 | 10-19 13:48 | PR | feat/ch-mvf6odmfxrv3-refresh-ci-timings-after-the-ceiling-guard (#438) | 1 (cancelled) | ci-ok only | - | cancelled by 39263466039 | 6.3 |
| 39263466039 | 10-19 13:49 | PR | feat/ch-mvf6odmfxrv3-refresh-ci-timings-after-the-ceiling-guard (#438) | 2 (failure → success) | a1: ubuntu-3 | a1 ops-backlog.test.mjs: "view writes nothing: the data path calls only read-only backlog que..." | flake | 23.8 |
| 39268647848 | 10-19 14:24 | PR | feat/bf-mvf5w26g1lbn-backlog-only-ci-skips-suite-tests-that-read (#440) | 2 (failure → success) | a1: ubuntu-1 | a1 ops-ui.test.mjs: "mint not landed: delayed readiness preserves every idle MINT title ..." | flake | 22.5 |
| 39361281833 | 10-20 02:52 | PR | chore/program-2026-10-20-1-boundary (#456) | 1 (cancelled) | ci-ok only | - | cancelled by 39361327294 | 0.7 |
| 39369271316 | 10-20 04:22 | PR | feat/p7-fixtures-unit-4 (#458) | 1 (cancelled) | ci-ok only | - | cancelled by 39369371794 | 6.3 |
| 39389541175 | 10-20 07:53 | PR | chore/program-2026-10-20-1-stage-end (#466) | 1 (cancelled) | test-macos, ubuntu-1 | scan.test.mjs: "Orbit holds nothing project-specific or secret: no denylisted name,..." | cancelled by 39389801915 | 7.0 |
| 39427993749 | 10-20 13:09 | PR | feat/p8-ci-levers-unit-6 (#482) | 1 (failure) | ubuntu-3, test-macos | operator-docs.test.mjs: "gate-reachability study: its claim checks hold and its figures come..." | fix-round | 23.9 |
| 39433114740 | 10-20 13:45 | PR | manager-mint-claim-check-map (#484) | 1 (cancelled) | ci-ok only | - | cancelled by 39433261241 | 1.0 |
| 39514873109 | 10-20 23:25 | PR | feat/bf-mvgq727rulme-orbit-test-affected-misses-the-docs-test (#490) | 1 (failure) | test-macos | ops-ui.test.mjs: "result line: after an action the reopened header carries its line; ..." | fix-round | 22.9 |
| 39520316521 | 10-21 00:16 | PR | feat/bf-mvgl13kiylqa-program-check-local-and-supervise-dry-ru (#494) | 1 (failure) | test-macos, ubuntu-1 | backlog-cli.test.mjs: "Orbit's own config adopts its built-in backlog, and Orbit's backlog..." | fix-round | 21.7 |
| 39536084521 | 10-21 02:59 | PR | feat/p9-turnaround-unit-1 (#499) | 2 (failure → failure) | a1: test-macos; a2: test-macos | a1 ops-ui.test.mjs: "result line: after an action the reopened header carries its line; ...", "terminal row: the row and esc return to the shell, and _ops_run app..."; a2 ops-ui.test.mjs: "result line: after an action the reopened header carries its line; ...", "LOAD real menu builds the local preview and row and Enter opens the..." | fix-round | 48.2 |
| 39545500290 | 10-21 04:42 | PR | feat/p9-turnaround-unit-5 (#504) | 1 (failure) | test-macos, ubuntu-1 | program-dry-launch.test.mjs: "ordinary dry launch calls run main in its own process, publishes be..." | fix-round | 24.1 |
| 39585120670 | 10-21 10:30 | PR | chore/program-2026-10-21-1 (#532) | 1 (failure) | ubuntu-3, test-macos | operator-docs.test.mjs: "operator docs have valid local Markdown targets and anchors" | fix-round | 24.2 |
| 39585905179 | 10-21 10:37 | PR | feat/p10-affected-loop-unit-2 (#530) | 1 (failure) | test-macos, ubuntu-1 | jev-retrieval.test.mjs: "the prototype is manual only: nothing outside the experiment and it..." | fix-round | 25.1 |
| 39601917163 | 10-21 12:43 | PR | chore/program-2026-10-21-2-boundary (#542) | 1 (cancelled) | ci-ok only | - | cancelled by 39601963815 | 5.5 |
| 39601963815 | 10-21 12:44 | PR | chore/program-2026-10-21-2-boundary (#542) | 1 (cancelled) | ubuntu-1 | scan.test.mjs: "Orbit holds nothing project-specific or secret: no denylisted name,..." | cancelled by 39602717374 | 13.1 |
| 39607617411 | 10-21 13:23 | PR | feat/p11-throughput-unit-1 (#543) | 2 (failure → success) | a1: test-macos | a1 ops-load.test.mjs: "load run final caller retains ownership when release cannot read th..." | flake | 24.1 |
| 39618570627 | 10-21 14:38 | PR | feat/p11-throughput-unit-3 (#546) | 1 (failure) | ubuntu-3, test-macos | review-inventory.test.mjs: "R16: every doc or brief a test reads by path selects that test" | fix-round | 24.8 |
| 39644169816 | 10-21 17:28 | PR | feat/p11-routing-unit-2 (#554) | 1 (failure) | ubuntu-1, test-macos | chain-env-isolation.test.mjs: "every test file that loads chain/run.mjs or chain/program*.mjs clea..." | fix-round | 23.9 |
| 39654423656 | 10-21 18:37 | PR | feat/p11-routing-unit-4 (#556) | 1 (failure) | test-macos, ubuntu-1 | ops-load.test.mjs: "load run final caller retains ownership when release cannot read th..."; static-safety.test.mjs: "shell execution needs a same-line safety-allow comment with a reason" | fix-round | 23.6 |
| 39655767048 | 10-21 18:46 | PR | feat/p11-routing-unit-4 (#556) | 1 (cancelled) | ci-ok only | - | cancelled by 39655846107 | 6.2 |
| 39690923859 | 10-21 23:04 | PR | chore/program-2026-10-21-3-boundary (#576) | 2 (failure → success) | a1: test-macos | a1 ops-load.test.mjs: "load run final caller retains ownership when release cannot read th..." | flake | 23.0 |
| 39698619913 | 10-22 00:15 | PR | feat/p11-runtime-fixes-unit-4 (#575) | 1 (failure) | test-macos, ubuntu-3 | program-spec.test.mjs: "the playbook table has a row for every pre-flight code and stop cod..." | fix-round | 26.5 |
| 39705148039 | 10-22 01:20 | PR | feat/beam-trial-door (#578) | 1 (failure) | ubuntu-1, test-macos | headroom.test.mjs: "EN-MVHRENGU7JFE: meteredCaveat names the harness whose model rows n..." | fix-round | 25.1 |
| 39708118916 | 10-22 01:51 | PR | feat/beam-trial-door (#578) | 1 (cancelled) | ci-ok only | - | cancelled by 39708601488 | 21.3 |
| 39863465660 | 10-22 22:14 | PR | worktree-ch-owner-agent (#585) | 1 (cancelled) | backlog | backlog: Process completed with exit code 1. | cancelled by 39863519926 | 0.4 |
| 39865269306 | 10-22 22:28 | PR | worktree-program-grant-widen (#588) | 1 (failure) | ubuntu-1, test-macos | batch-briefs.test.mjs: "the program grant pins Orbit's appetite and its wording says every ..." | fix-round | 28.9 |
| 39868694573 | 10-22 22:58 | PR | feat/en-mv8s57dimhfw-design-map-merge-sets-aside-units-its-pu (#590) | 1 (failure) | test-macos, ubuntu-2 | review-inventory.test.mjs: "R16: every tracked runtime file is reviewed and mapped to an existi..." | fix-round | 29.8 |
| 39877615040 | 10-23 00:21 | PR | feat/nf-mv8uwcmr8zo6-land-a-seedling-s-minted-tasks-on-the-ho (#594) | 1 (cancelled) | ci-ok only | - | cancelled by 39878281423 | 26.4 |
| 39879342956 | 10-23 00:38 | PR | feat/nf-mv3iafk5fx90-add-a-text-wordmark-and-a-mark-for-orbit (#595) | 1 (failure) | test-macos, ubuntu-3 | ops-chain-watch.test.mjs: "renders live runs as a grid: with the menu open, a live run's tile ..." | fix-round | 28.0 |
| 39923417958 | 10-23 08:15 | PR | feat/p12-bf-seedling-unit-4 (#615) | 1 (failure) | test-macos, ubuntu-2 | templates.test.mjs: "custom backlog briefs and bugfix dispatch retain the baseline apart..." | fix-round | 28.7 |
| 39939036491 | 10-23 10:25 | PR | feat/p12-bf-chain-unit-3 (#619) | 1 (failure) | ubuntu-3, ubuntu-2, test-macos, ubuntu-1 | hooks.test.mjs: "operations-list hook: the installed copy named in ~/.zshrc gives th..."; worktree-claim.test.mjs: "one-shell receipts preserve symlink/.. semantics instead of claimin..."; worktree-owner.test.mjs: "treeAt sees through a symlinked spelling", "real: a deep missing tail, `..` through a symlink, a nonexistent root"; design-map-retrieval.test.mjs: "frozen artifacts reproduce every metric and report claim without ac..."; installed-behind.test.mjs: "CLI reports installed copy current, N behind its default branch, lo...", "read-only checks do not change the stamp, including when origin cha..."; ops-backlog.test.mjs: "the preview draws from the cached list rows, and falls back to the ...", "stranded tag: a task only on an unlanded branch shows in All open t...", "view writes nothing: the data path calls only read-only backlog que..." +2; scan.test.mjs: "Orbit holds nothing project-specific or secret: no denylisted name,..."; adopt.test.mjs: "update --check answers for the installed tools from another checkou...", "an operator update clears the cached warning without another fetch", "update --check: kind warnings are per project, read-only and do not..."; design-map-repair.test.mjs: "grades each entry against its cited window, edits field by field in...", "the rubric refuses an emptied field and an added claim, and applies...", "an entry whose citation names a file that does not resolve is never..." +6; installed-copy.test.mjs: "the installed copy is the folder ~/.zshrc's Orbit block or Claude's...", "where: inside the installed copy (even a file not made yet), anothe...", "orbit update refuses while the installed copy has changes of its own" +2; static-safety.test.mjs: "tests/static-safety.test.mjs"; program-state.test.mjs | fix-round | 28.9 |
| 39952173996 | 10-23 12:17 | PR | feat/p12-affected-loop-unit-2 (#624) | 2 (failure → success) | a1: test-macos | a1 ops-load.test.mjs: "load run final caller retains ownership when release cannot read th..." | flake | 28.9 |
| 40019634568 | 10-23 20:29 | PR | feat/p12-program-runtime-unit-6 (#644) | 1 (cancelled) | ci-ok only | - | cancelled by 40019764961 | 6.3 |
| 40028989023 | 10-23 21:44 | PR | feat/p12-program-runtime-unit-8 (#646) | 1 (failure) | test-macos | ops-ui.test.mjs: "mint not landed: a refresh reading during the MERGED write preserve..." | fix-round | 33.4 |
| 40047650745 | 10-24 00:59 | PR | feat/p12-briefs-tooling-unit-1 (#655) | 1 (failure) | test-macos, ubuntu-2 | backlog-lint.test.mjs: "R16: a backlog change selects the backlog lint test, which fails a ...", "tests/backlog-lint.test.mjs"; ops-test-affected.test.mjs | fix-round | 32.2 |
| 40064344157 | 10-24 04:57 | PR | feat/p12-design-map-unit-1 (#667) | 1 (failure) | ubuntu-2, test-macos | program-brief.test.mjs: "program map pointer is optional, validated even without domains, an..." | fix-round | 29.2 |
| 40065311672 | 10-24 05:11 | PR | feat/p12-design-map-unit-1 (#667) | 1 (failure) | test-macos, ubuntu-2, ubuntu-1 | ops-tooling.test.mjs: "PROGRAMS program planning reaches Claude through the tab wrapper an..."; templates.test.mjs: "custom backlog briefs and bugfix dispatch retain the baseline apart..." | fix-round | 28.0 |
| 40075661133 | 10-24 07:49 | PR | feat/p12-design-map-unit-6 (#672) | 1 (cancelled) | test-macos | review-inventory.test.mjs: "R16: every doc or brief a test reads by path selects that test" | cancelled by 40076293419 | 32.8 |
| 40084826808 | 10-24 10:10 | PR | feat/p12-design-map-unit-10 (#676) | 1 (failure) | test-macos, ubuntu-1 | review-inventory.test.mjs: "R16: every doc or brief a test reads by path selects that test" | fix-round | 34.4 |
| 40098749240 | 10-24 13:34 | PR | feat/p12-ops-features-unit-6 (#683) | 1 (failure) | ubuntu-1 | tab-speech.test.mjs: "two watchers that cue at the same moment speak one after the other,..." | fix-round | 34.8 |
| 40106111407 | 10-24 15:15 | PR | feat/p12-project-map-unit-2 (#686) | 1 (failure) | test-macos, ubuntu-1 | design-map-dev.test.mjs: "lexical rankings and hand-written identifier probes independently r...", "embedding-text rankings independently reproduce metrics, recovery, ...", "fusion artifact independently recomputes grid, domain, cutoff and o..." +1 | fix-round | 33.6 |
| 40111674842 | 10-24 16:27 | PR | feat/p12-project-map-unit-3 (#687) | 1 (failure) | ubuntu-3, test-macos | load-forecast.test.mjs: "R4: a check writer that receives SIGTERM inside the locked section ...", "R4: a check writer that receives SIGINT inside the locked section r...", "R4: a check writer that receives SIGHUP inside the locked section r..." +1 | fix-round | 36.8 |

## Totals

Non-green attempts: 104 (of 113 attempts in 103 runs), 1937.2 runner-minutes in all, of which 295.6 on test-macos. For scale: the window's 1,000 runs at the baseline medians.

### Runner-minutes of non-green attempts by outcome class

| Outcome | Runs | Non-green attempts | Runner-min | of which test-macos |
|---|---|---|---|---|
| flake | 8 | 8 | 199.7 | 46.4 |
| fix-round | 41 | 42 | 1113.8 | 201.9 |
| cancelled | 42 | 42 | 361.2 | 31.7 |
| cancelled-by-rerun | 0 | 0 | 0.0 | 0.0 |
| red-unresolved | 2 | 2 | 44.6 | 0.0 |
| main-red | 10 | 10 | 217.9 | 15.5 |
| unclassified | 0 | 0 | 0.0 | 0.0 |
| **all** | 103 | 104 | 1937.2 | 295.6 |

### Runner-minutes of non-green attempts by failing test file

Each red attempt's runner-minutes are counted in full against every test file that failed in it, so the column sums to more than the total when one attempt failed several files. Cancelled attempts have no failing file.

| Failing test file | Red attempts | Runs | Runner-min | Outcomes (attempts) |
|---|---|---|---|---|
| tests/ops-ui.test.mjs | 13 | 12 | 325.1 | main-red 4, fix-round 7, flake 2 |
| (cancelled attempt, no failure) | 32 | 32 | 234.0 | cancelled 32 |
| tests/operator-docs.test.mjs | 9 | 9 | 199.4 | cancelled 2, fix-round 6, main-red 1 |
| tests/review-inventory.test.mjs | 8 | 8 | 193.2 | red-unresolved 1, cancelled 3, fix-round 4 |
| tests/ops-load.test.mjs | 6 | 6 | 151.7 | fix-round 2, main-red 1, flake 3 |
| tests/design-map-mcp.test.mjs | 5 | 5 | 132.3 | fix-round 3, main-red 1, flake 1 |
| tests/install.test.mjs | 5 | 5 | 118.5 | main-red 3, red-unresolved 1, flake 1 |
| tests/scan.test.mjs | 6 | 6 | 63.6 | cancelled 5, fix-round 1 |
| tests/design-map.test.mjs | 2 | 2 | 58.5 | fix-round 2 |
| tests/templates.test.mjs | 2 | 2 | 56.6 | fix-round 2 |
| tests/ops-backlog.test.mjs | 2 | 2 | 52.7 | flake 1, fix-round 1 |
| tests/static-safety.test.mjs | 2 | 2 | 52.5 | fix-round 2 |
| tests/run.test.mjs | 2 | 2 | 41.6 | fix-round 1, main-red 1 |
| tests/load-forecast.test.mjs | 1 | 1 | 36.8 | fix-round 1 |
| tests/tab-speech.test.mjs | 1 | 1 | 34.8 | fix-round 1 |
| tests/design-map-dev.test.mjs | 1 | 1 | 33.6 | fix-round 1 |
| tests/backlog-lint.test.mjs | 1 | 1 | 32.2 | fix-round 1 |
| tests/ops-test-affected.test.mjs | 1 | 1 | 32.2 | fix-round 1 |
| tests/program-brief.test.mjs | 1 | 1 | 29.2 | fix-round 1 |
| tests/hooks.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/worktree-claim.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/worktree-owner.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/design-map-retrieval.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/installed-behind.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/program-state.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/adopt.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/design-map-repair.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/installed-copy.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/batch-briefs.test.mjs | 1 | 1 | 28.9 | fix-round 1 |
| tests/ops-chain-watch.test.mjs | 1 | 1 | 28.0 | fix-round 1 |
| tests/ops-tooling.test.mjs | 1 | 1 | 28.0 | fix-round 1 |
| tests/program-spec.test.mjs | 1 | 1 | 26.5 | fix-round 1 |
| tests/design-map-faithfulness.test.mjs | 1 | 1 | 25.2 | fix-round 1 |
| tests/jev-retrieval.test.mjs | 1 | 1 | 25.1 | fix-round 1 |
| tests/headroom.test.mjs | 1 | 1 | 25.1 | fix-round 1 |
| tests/program-dry-launch.test.mjs | 1 | 1 | 24.1 | fix-round 1 |
| tests/chain-env-isolation.test.mjs | 1 | 1 | 23.9 | fix-round 1 |
| tests/backlog-cli.test.mjs | 1 | 1 | 21.7 | fix-round 1 |
| tests/ops-worktrees.test.mjs | 1 | 1 | 21.6 | fix-round 1 |
| tests/program.test.mjs | 1 | 1 | 20.3 | fix-round 1 |
| tests/backlog-map-render.test.mjs | 1 | 1 | 17.5 | main-red 1 |

### Counts

- Flakes (a red attempt followed by a green attempt of the same run): **8** runs (38704568701, 39204447696, 39206579134, 39263466039, 39268647848, 39607617411, 39690923859, 39952173996).
- Fix-rounds (red run followed by a run on a new headSha on the same branch): **41**.
- Cancellations: **42** runs ended cancelled (42 superseded by a push, 0 cancelled-by-rerun, 0 unclassified); 42 cancelled attempts in all.
- Re-runs (attempt > 1): **10** runs.

| ISO week | Runs in window | flake | fix-round | cancelled | cancelled-by-rerun | red-unresolved | main-red | unclassified | Non-green runner-min |
|---|---|---|---|---|---|---|---|---|---|
| 2026-W42 | 398 | 1 | 11 | 29 | 0 | 2 | 9 | 0 | 745.6 |
| 2026-W43 | 602 | 7 | 30 | 13 | 0 | 0 | 1 | 0 | 1191.6 |

PR runs red on their first attempt: **51 of 560 (9.1%)**; a further 38 (6.8%) were cancelled on the first attempt. Of the 522 PR runs whose first attempt finished, 9.8% were red.

### Known flakes

| Known flake | Failing occurrences (test x job x attempt) | Runs | Attempts | Runs and outcome |
|---|---|---|---|---|
| BF-MVFC51PRDC2J ops-backlog `view writes nothing` | 3 | 2 | 2 | 39263466039 flake (ubuntu-3); 39939036491 fix-round (ubuntu-2,test-macos) |
| T-MVI5X8OOE3AN ops-load `final caller retains ownership ...` | 4 | 4 | 4 | 39607617411 flake (test-macos); 39654423656 fix-round (test-macos); 39690923859 flake (test-macos); 39952173996 flake (test-macos) |
| tests/ops-ui.test.mjs (any test) | 15 | 12 | 13 | 38462071465 main-red (test (macos-latest); 38484719678 main-red (test (macos-latest); 38488165918 main-red (test (macos-latest); 39197767409 fix-round (test-macos); 39198928341 fix-round (test-macos); 39199741714 main-red (test-macos); 39206579134 flake (test-macos); 39212977040 fix-round (ubuntu-2); 39268647848 flake (ubuntu-1); 39514873109 fix-round (test-macos); 39536084521 fix-round (test-macos); 40028989023 fix-round (test-macos) |

ops-ui failures in detail:

- 38462071465/a1 test (macos-latest: "/bin/bash SIGINT" (cancelled command continued mutating)
- 38484719678/a1 test (macos-latest: "zsh SIGINT" (cancelled command continued mutating)
- 38488165918/a1 test (macos-latest: "/bin/bash SIGINT" (cancelled command continued mutating)
- 39197767409/a1 test-macos: "BACKLOG PTY driver negative control exits within its deadline when killed mid-fo" (the failure JSON precedes the exit)
- 39198928341/a1 test-macos: "BACKLOG PTY driver negative control exits within its deadline when killed mid-fo" (the failure JSON precedes the exit)
- 39199741714/a1 test-macos: "BACKLOG PTY driver negative control exits within its deadline when killed mid-fo" (the failure JSON precedes the exit)
- 39206579134/a1 test-macos: "BACKLOG PTY driver negative control exits within its deadline when killed mid-fo" (the failure JSON precedes the exit)
- 39212977040/a1 ubuntu-2: "BACKLOG PTY driver negative control accepts refusal when all output arrives befo" (the ordering must not depend on scheduler load)
- 39268647848/a1 ubuntu-1: "mint not landed: delayed readiness preserves every idle MINT title transition" (merged: done, though origin/staging has not been fetched)
- 39514873109/a1 test-macos: "result line: after an action the reopened header carries its line; a fresh ops h" ("ENOTEMPTY: directory not empty, rmdir '<tmp>)
- 39536084521/a1 test-macos: "result line: after an action the reopened header carries its line; a fresh ops h" (kill EPERM)
- 39536084521/a1 test-macos: "terminal row: the row and esc return to the shell, and _ops_run appends each act" (kill EPERM)
- 39536084521/a2 test-macos: "result line: after an action the reopened header carries its line; a fresh ops h" (kill EPERM)
- 39536084521/a2 test-macos: "LOAD real menu builds the local preview and row and Enter opens the full-screen " (kill EPERM)
- 40028989023/a1 test-macos: "mint not landed: a refresh reading during the MERGED write preserves the delayed" (1 title change(s) so far: []; helper calls: none)

### Every failing test (by file and name, across all red attempts)

| Test file | Test | Occurrences (job x attempt) | Runs | Jobs | First error |
|---|---|---|---|---|---|
| tests/operator-docs.test.mjs | operator docs have valid local Markdown targets and anchors | 12 | 7 | test (macos-latest, test (ubuntu-latest, ubuntu-2, test (macos-latest, all, ubuntu-3, test-macos | "ENOENT: no such file or directory, stat '<runner>/work/orbit/orbit/backlog |
| tests/scan.test.mjs | Orbit holds nothing project-specific or secret: no denylisted name, home folder or secret in any file | 10 | 6 | ubuntu-1, test (macos-latest, all, test-macos, ubuntu-2 | remove these (the scan names the file and line, never the word): |
| tests/review-inventory.test.mjs | R16: every tracked runtime file is reviewed and mapped to an existing test | 8 | 5 | test (ubuntu-latest, test (macos-latest, test (macos-latest, all, ubuntu-1, test-macos, ubuntu-2 | new runtime files need a review and execution test |
| tests/install.test.mjs | Ctrl-C stops a long install command and removes its progress buffers | 5 | 5 | test (macos-latest, test (macos-latest, all | the install command kept mutating after Ctrl-C |
| tests/ops-ui.test.mjs | BACKLOG PTY driver negative control exits within its deadline when killed mid-fork with the o echo unread | 4 | 4 | test-macos | the failure JSON precedes the exit |
| tests/ops-load.test.mjs | load run final caller retains ownership when release cannot read the process table | 4 | 4 | test-macos | timed out: surviving descendant starts |
| tests/review-inventory.test.mjs | R16: every doc or brief a test reads by path selects that test | 5 | 3 | ubuntu-3, test-macos, ubuntu-1 | add each test to its doc's row in a file in tests/fixtures/review-coverage-extra |
| tests/design-map-mcp.test.mjs | tests/design-map-mcp.test.mjs | 3 | 3 | ubuntu-2, test-macos | test failed |
| tests/ops-backlog.test.mjs | view writes nothing: the data path calls only read-only backlog queries and leaves the fixture tree unchanged | 3 | 2 | ubuntu-3, ubuntu-2, test-macos | the fixture tree is unchanged (files, contents and mtimes) |
| tests/ops-ui.test.mjs | result line: after an action the reopened header carries its line; a fresh ops has none (delayed action) | 3 | 2 | test-macos | "ENOTEMPTY: directory not empty, rmdir '<tmp> |
| tests/run.test.mjs | member pending boundary waits only for the preceding unit, expires after fifteen minutes, and --wait polls to  | 2 | 2 | test (macos-latest, test (macos-latest, all | "Cannot read properties of undefined (reading 'text')" |
| tests/ops-ui.test.mjs | /bin/bash SIGINT | 2 | 2 | test (macos-latest | cancelled command continued mutating |
| tests/design-map-mcp.test.mjs | confined MCP finds a paraphrase absent from BM25 and filters domains before limiting | 2 | 2 | ubuntu-2 | Expected values to be strictly equal: |
| tests/design-map-mcp.test.mjs | actual encoder subprocess cannot read sources or map, write model/map/outside scratch, or use TCP/UDP | 2 | 2 | ubuntu-2 | Expected values to be strictly equal: |
| tests/design-map-mcp.test.mjs | failed confined inference falls back and subsequent lexical/get requests succeed | 2 | 2 | ubuntu-2 | The input did not match the regular expression /fixture inference failure/. Inpu |
| tests/design-map-mcp.test.mjs | confined child and scratch are removed on EOF | 2 | 2 | ubuntu-2 | file://<runner>/work/orbit/orbit/ops/design_map_resident.mjs:42 |
| tests/design-map-mcp.test.mjs | confined child and scratch are removed on SIGTERM | 2 | 2 | ubuntu-2 | "ENOENT: no such file or directory, stat '/tmp/orbit-encoder-t5jYrK'" |
| tests/design-map-mcp.test.mjs | confined child and scratch are removed on restricted scratch | 2 | 2 | ubuntu-2 | file://<runner>/work/orbit/orbit/ops/design_map_resident.mjs:42 |
| tests/ops-load.test.mjs | load run serialises concurrent callers across directories, prioritises queued programs, and lowers side nicene | 2 | 2 | test (macos-latest, all, test-macos | The expression evaluated to a falsy value: |
| tests/design-map.test.mjs | tests/design-map.test.mjs | 2 | 2 | ubuntu-1 | test failed |
| tests/design-map-faithfulness.test.mjs | paired snapshots reproduce selection from the frozen processed population and preserve source windows | 2 | 1 | test (macos-latest, all, ubuntu-1 | Expected values to be strictly equal: |
| tests/operator-docs.test.mjs | the audience index links every top-level guide and appendix, and guides link back | 2 | 1 | test (macos-latest, all, ubuntu-2 | plans/: link and reading purpose |
| tests/program.test.mjs | program dry timeout cleans up an active supervisor and its stub workers | 2 | 1 | ubuntu-1, test-macos | Expected values to be strictly equal: |
| tests/operator-docs.test.mjs | gate-reachability study: its claim checks hold and its figures come from its recorded runs | 2 | 1 | ubuntu-3, test-macos | grep -o '"run_id": 39255978401' tests/fixtures/ci-timings.json |
| tests/backlog-cli.test.mjs | Orbit's own config adopts its built-in backlog, and Orbit's backlog is well formed | 2 | 1 | test-macos, ubuntu-1 | backlog/archive/bf-mvgl13kiylqa.md: Agent decision (2026-10-21): at least two di |
| tests/program-dry-launch.test.mjs | ordinary dry launch calls run main in its own process, publishes before ack and skips shell polling | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly deep-equal: |
| tests/jev-retrieval.test.mjs | the prototype is manual only: nothing outside the experiment and its tests refers to it | 2 | 1 | test-macos, ubuntu-1 | no command routing, brief, memory or chain file uses the experiment |
| tests/chain-env-isolation.test.mjs | every test file that loads chain/run.mjs or chain/program*.mjs clears CHAIN_* before it does | 2 | 1 | ubuntu-1, test-macos | Expected values to be strictly deep-equal: |
| tests/static-safety.test.mjs | shell execution needs a same-line safety-allow comment with a reason | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly deep-equal: |
| tests/program-spec.test.mjs | the playbook table has a row for every pre-flight code and stop code as they stand | 2 | 1 | test-macos, ubuntu-3 | start.mjs codes were read |
| tests/headroom.test.mjs | EN-MVHRENGU7JFE: meteredCaveat names the harness whose model rows name a provider, and nothing for one that se | 2 | 1 | ubuntu-1, test-macos | The input did not match the regular expression /^Codex windows are the account's |
| tests/batch-briefs.test.mjs | the program grant pins Orbit's appetite and its wording says every term's value | 2 | 1 | ubuntu-1, test-macos | Expected values to be strictly deep-equal: |
| tests/ops-chain-watch.test.mjs | renders live runs as a grid: with the menu open, a live run's tile appears in the PROGRAMS pane by itself and  | 2 | 1 | test-macos, ubuntu-3 | no live run: the row is plain; the header never changes |
| tests/ops-chain-watch.test.mjs | renders live runs as a grid: with the menu open, a live run's tile appears in the PROGRAMS pane by itself and  | 2 | 1 | test-macos, ubuntu-3 | no live run: the row is plain; the header never changes |
| tests/templates.test.mjs | custom backlog briefs and bugfix dispatch retain the baseline apart from memory, role, found-work, lesson, aff | 2 | 1 | test-macos, ubuntu-2 | Expected values to be strictly deep-equal: |
| tests/hooks.test.mjs | operations-list hook: the installed copy named in ~/.zshrc gives the reference its real path | 2 | 1 | ubuntu-3, test-macos | The expression evaluated to a falsy value: |
| tests/worktree-claim.test.mjs | one-shell receipts preserve symlink/.. semantics instead of claiming the concurrent lexical path | 2 | 1 | ubuntu-3, test-macos | the lexical path belongs to the concurrent creator |
| tests/worktree-owner.test.mjs | treeAt sees through a symlinked spelling | 2 | 1 | ubuntu-3, test-macos | Expected values to be strictly equal: |
| tests/worktree-owner.test.mjs | real: a deep missing tail, `..` through a symlink, a nonexistent root | 2 | 1 | ubuntu-3, test-macos | missing file: the physical parent, not the lexical one |
| tests/design-map-retrieval.test.mjs | frozen artifacts reproduce every metric and report claim without access to the private corpus | 2 | 1 | ubuntu-2, test-macos | tests/design-map-retrieval.test.mjs reads unnamed task rs-muy1i3r9sntp; add the  |
| tests/installed-behind.test.mjs | CLI reports installed copy current, N behind its default branch, local commits and tracked changes | 2 | 1 | ubuntu-2, test-macos | Expected values to be strictly equal: |
| tests/installed-behind.test.mjs | read-only checks do not change the stamp, including when origin changes or disappears | 2 | 1 | ubuntu-2, test-macos | "ENOENT: no such file or directory, scandir '/tmp/orbit-behind-czaZE8<home>/.cach |
| tests/ops-backlog.test.mjs | the preview draws from the cached list rows, and falls back to the CLI's show <id> for a row with no summary o | 2 | 1 | ubuntu-2, test-macos | Expected values to be strictly equal: |
| tests/ops-backlog.test.mjs | stranded tag: a task only on an unlanded branch shows in All open tagged stranded, from stranded_tasks.mjs, ne | 2 | 1 | ubuntu-2, test-macos | backlog_view: scripts/backlog.sh list --actionable --json failed (1) |
| tests/ops-backlog.test.mjs | in-flight progress: the live scan reads each held task's marks from its worktree over main's, a row with no wo | 2 | 1 | ubuntu-2, test-macos | Expected values to be strictly equal: |
| tests/ops-backlog.test.mjs | batch claims: a live run's units not yet ended claim their scope.tasks; a finished run, an ended unit, a pool  | 2 | 1 | ubuntu-2, test-macos | Expected values to be strictly equal: |
| tests/design-map-repair.test.mjs | grades each entry against its cited window, edits field by field in a copy and never writes the source map | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/design-map-repair.test.mjs | the rubric refuses an emptied field and an added claim, and applies the rest of the revision | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/design-map-repair.test.mjs | an entry whose citation names a file that does not resolve is never sent, revised or dropped, and is listed | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/design-map-repair.test.mjs | resume skips codes with a result in any batch record, the first run script's included, and retries codes missi | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/design-map-repair.test.mjs | a reply that grades the claim faithful but revises it is kept unverified | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/design-map-repair.test.mjs | a result row in the log marks its code graded, as after a run killed before its batch record | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/design-map-repair.test.mjs | the copy must be another folder under every spelling, and one run holds it at a time | 2 | 1 | test-macos, ubuntu-1 | The input did not match the regular expression /separate copy/. Input: |
| tests/design-map-repair.test.mjs | the usage gate stops starting batches at --usage-stop, and an unreadable reading stops the run | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/design-map-repair.test.mjs | an exhausted provider window stops the run like the usage gate; the batch is retried by the next run | 2 | 1 | test-macos, ubuntu-1 | realpathSync.native is not a function |
| tests/installed-copy.test.mjs | the installed copy is the folder ~/.zshrc's Orbit block or Claude's orbit marketplace names | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly deep-equal: |
| tests/installed-copy.test.mjs | where: inside the installed copy (even a file not made yet), another copy, or nothing installed | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly deep-equal: |
| tests/installed-copy.test.mjs | orbit update refuses while the installed copy has changes of its own | 2 | 1 | test-macos, ubuntu-1 | an untracked file is not a change to the tools |
| tests/installed-copy.test.mjs | SessionStart warns in every repository from the shared cache and never fetches on the hook path | 2 | 1 | test-macos, ubuntu-1 | Unexpected end of JSON input |
| tests/installed-copy.test.mjs | SessionStart returns immediately on a cold cache and refreshes in a detached worker | 2 | 1 | test-macos, ubuntu-1 | the detached refresh populated the shared cache |
| tests/static-safety.test.mjs | tests/static-safety.test.mjs | 2 | 1 | test-macos, ubuntu-1 | test failed |
| tests/backlog-lint.test.mjs | R16: a backlog change selects the backlog lint test, which fails a wrapped decision line and passes it joined | 2 | 1 | test-macos, ubuntu-2 | The input did not match the regular expression /at least two distinct alternativ |
| tests/backlog-lint.test.mjs | tests/backlog-lint.test.mjs | 2 | 1 | test-macos, ubuntu-2 | test failed |
| tests/program-brief.test.mjs | program map pointer is optional, validated even without domains, and contains no snippet | 2 | 1 | ubuntu-2, test-macos | planning entry content with the design map is 16436 of the 16400 budget |
| tests/ops-tooling.test.mjs | PROGRAMS program planning reaches Claude through the tab wrapper and reserves its worktree once | 2 | 1 | test-macos, ubuntu-1 | The input did not match the regular expression /Planning entry: reserve program  |
| tests/templates.test.mjs | custom backlog briefs and bugfix dispatch retain the baseline apart from memory, role, found-work, lesson, aff | 2 | 1 | test-macos, ubuntu-2 | Expected values to be strictly deep-equal: |
| tests/design-map-dev.test.mjs | lexical rankings and hand-written identifier probes independently reproduce the report | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly equal: |
| tests/design-map-dev.test.mjs | embedding-text rankings independently reproduce metrics, recovery, size and latency claims | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly equal: |
| tests/design-map-dev.test.mjs | fusion artifact independently recomputes grid, domain, cutoff and once-only held-out confirmation | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly equal: |
| tests/design-map-dev.test.mjs | rerank input artifact recomputes fixed candidates, quality, recall and confined timings | 2 | 1 | test-macos, ubuntu-1 | Expected values to be strictly equal: |
| tests/load-forecast.test.mjs | R4: a check writer that receives SIGTERM inside the locked section releases the lock | 2 | 1 | ubuntu-3, test-macos | writer reached the locked section |
| tests/load-forecast.test.mjs | R4: a check writer that receives SIGINT inside the locked section releases the lock | 2 | 1 | ubuntu-3, test-macos | writer reached the locked section |
| tests/load-forecast.test.mjs | R4: a check writer that receives SIGHUP inside the locked section releases the lock | 2 | 1 | ubuntu-3, test-macos | writer reached the locked section |
| tests/load-forecast.test.mjs | R4: a --pane writer that receives SIGTERM inside the locked section releases the lock | 2 | 1 | ubuntu-3, test-macos | writer reached the locked section |
| tests/backlog-map-render.test.mjs | rendering a 200-task generated backlog (facts, table, flow and Mermaid) takes under 20 ms | 1 | 1 | test (ubuntu-latest | best of ten took 22.0 ms (35.9, 22.0, 31.9, 29.3, 25.4, 27.4, 23.7, 30.8, 29.8,  |
| tests/ops-ui.test.mjs | zsh SIGINT | 1 | 1 | test (macos-latest | cancelled command continued mutating |
| tests/design-map-mcp.test.mjs | confined encoder cannot read parent process arguments or environment | 1 | 1 | ubuntu-2 | Expected values to be strictly equal: |
| tests/ops-worktrees.test.mjs | preview ages survive a vanishing worktree: _wt_times prints - fields and nothing on stderr when the folder goe | 1 | 1 | ubuntu-2 | gone after merge-base --is-ancestor: edited and commit were read; the merge look |
| tests/ops-ui.test.mjs | BACKLOG PTY driver negative control accepts refusal when all output arrives before o is sent | 1 | 1 | ubuntu-2 | the ordering must not depend on scheduler load |
| tests/ops-ui.test.mjs | mint not landed: delayed readiness preserves every idle MINT title transition | 1 | 1 | ubuntu-1 | merged: done, though origin/staging has not been fetched |
| tests/ops-ui.test.mjs | terminal row: the row and esc return to the shell, and _ops_run appends each action to the activity log | 1 | 1 | test-macos | kill EPERM |
| tests/ops-ui.test.mjs | LOAD real menu builds the local preview and row and Enter opens the full-screen pane | 1 | 1 | test-macos | kill EPERM |
| tests/adopt.test.mjs | update --check answers for the installed tools from another checkout using only the shared cache | 1 | 1 | test-macos | Expected values to be strictly equal: |
| tests/adopt.test.mjs | an operator update clears the cached warning without another fetch | 1 | 1 | test-macos | Expected values to be strictly equal: |
| tests/adopt.test.mjs | update --check: kind warnings are per project, read-only and do not stop later steps | 1 | 1 | test-macos | manual  pull          Orbit update status unknown (no fresh successful cached ch |
| tests/ops-ui.test.mjs | mint not landed: a refresh reading during the MERGED write preserves the delayed title sequence | 1 | 1 | test-macos | 1 title change(s) so far: []; helper calls: none |
| tests/tab-speech.test.mjs | two watchers that cue at the same moment speak one after the other, through a lock under the Orbit state folde | 1 | 1 | ubuntu-1 | the lock is released |

## Collection notes

Failed-job logs fetched: 187 (187 ok, 0 expired, 0 other errors). Attempts whose jobs could not be fetched: 0. API calls made by collect.mjs (cumulative, cached afterwards): 360 REST, 72 GraphQL (gh pr list).
