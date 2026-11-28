# Cursor: p10-affected-loop

- Run: 2026-10-21-2-affected-loop-0-1. Last unit done: 7 (extra-map-merge-friendly).
- Unit 1: BF-MVHQWA9652XJ closed (#527): a `chain/launch.mjs` extra row for its run and readiness executors.
- Unit 2: T-MVHB6MHIH3OW closed (#530): 40 extra rows for the runtime files tests/operator-docs.test.mjs reads or
  imports, and its `unattributedSourcePaths` guard (runtime files only; docs/**, backlog/**, tests/**,
  experiments/** and top-level .md left out).
- Unit 3: BF-MVHPZWXCYKXP closed in its pull request. tests/fixtures/review-coverage-extra.json, current form, gains a
  row for every doc or brief (docs/**, chain/briefs/**, a top-level *.md) a suite test reads by path, and the three
  brief rows keep operator-docs first and append their other readers. A new R16 guard in
  tests/review-inventory.test.mjs (`unroutedDocReads`) fails on such a read neither map routes: a quoted path, one
  relative to the test, or a join from ROOT/root/REPO or import.meta.dirname; joins off any other base are a
  fixture's files. Nothing under ops/ changed, so the installed reader selects the doc readers in-stage.
- Unit 4: BF-MVGE7RU9ONX8 closed in its pull request. tests/ops-ui.test.mjs's PTY teardown probe is now top-level
  `sessionAbsent(pid, { kill, rows, uid })` with `waitSessionAbsent(pid, absent, tries)`: on EPERM it reads
  `ps -A -o pid=,pgid=,uid=` and counts the session alive only while a process of this user holds the id.
  Two `PTY teardown probe:` regressions (injected EPERM on a reused id; a live detached `sleep`) run under the
  task's `--test-name-pattern='PTY teardown'`.
- Unit 5: BF-MVHDYJIS5B1X closed in its pull request. tests/ops-ui.test.mjs's zshFixture and landingFixture share
  `groupTeardown(t, base)` (endGroups, then rmSync) and return `track(pid)`; the R1 no-terminal setsid run and the
  stranded-count test (it runs on landingFixture, now `detached: true`) track their zsh. Four `teardown:` tests (a
  writer left by a tracked zsh, a tracked pid already gone) run once per fixture (#538).
- Unit 6: BF-MVHDYJN6V8F4 closed in its pull request. ops/agents.zsh's last step sources `$OPS_TEST_STUBS` (unset
  outside tests); zshFixture writes its five stubs to `<base>/stubs.zsh` and names it there, so ops's loop, the
  builders' and fzf's re-sources keep them. A logging fake `claude` on the fixture's PATH is the detector; the
  `zshFixture stubs:` test (ops, then `_bg_sessions` in the same shell) fails deterministically on the old code.
- Unit 7: CH-MVHVEQ9A9D2D closed in its pull request. The extra rows now live in
  tests/fixtures/review-coverage-extra/*.json (docs, chain, ops, plugin, repository: the 126 rows plus a row per new
  file); ops/test_affected.mjs unions every file there with the single file, at the worktree and the fork point
  (`extraMaps` exported). The single tests/fixtures/review-coverage-extra.json is unchanged and frozen: the installed
  reader (cc922c5) keeps reading it, and R16 fails on a row of it the directory lacks or a row named twice in a file.
  A row added in the directory reaches a unit's `orbit test affected` only after the operator's `orbit update`.
- No map row, cursor or doc line outside the jev experiment may spell its directory path (tests/jev-retrieval.test.mjs fails any file that does).
- Left: none; the plan is complete. Dropped: none.
- Measuring which tests execute a file: a temporary probe line appended to a fixed /tmp file, each candidate test
  run alone, hits counted, the file restored. Write the probe line as JSON: tests/run.test.mjs patches
  fs.appendFileSync to JSON-parse every write.
- After the one-shell start, enter the new worktree with EnterWorktree (path), from the main checkout: that claims
  it, and edits in it are refused until then (Found line below).
- The plan says `mint: none`, narrower than the run grant's `mint: unattended`, so discoveries are recorded, not
  minted.
- Found: plugin/lib/launch-lock.mjs maps only to tests/start.test.mjs, but chain/launch.mjs runs its lockedCommand in every test that executes the wrapper (run, ready, program, program-dry-launch, chain-usage, design-map-study, chain-isolation), so a launch-lock change can pass the affected selection and fail those in CI.
- Found: tests/operator-docs.test.mjs asserts the text of test files (tests/program.test.mjs, tests/ready.test.mjs, tests/ops-chain-watch.test.mjs, tests/config.test.mjs, tests/scan.test.mjs), but a change to one selects only itself, so renaming a pinned test name fails operator-docs first in CI.
- Found: tests/operator-docs.test.mjs's "nothing under chain/ styles it" test walks every chain/**/*.mjs with readdirSync, a path the literal guard cannot see, so an escape added to an unrowed chain module fails it first in CI.
- Found: chain/briefs/AGENT.md's one-shell start runs `git worktree add "$WORKTREE" -b "$BRANCH"`, whose command text names neither the literal path nor the branch, so plugin/hooks/worktree-claim.mjs does not lock the new worktree and in yolo the rule-bypass guard refuses every edit in it until the agent enters it with EnterWorktree (path).
- Found: tests/jev-retrieval.test.mjs reads the text of every tracked file to keep the jev prototype unreferenced, but no map row selects it for a change outside the experiment, so a row or line spelling its path anywhere passes `orbit test affected` and fails first in CI (PR #530's first run).
- Found: tests/operator-docs.test.mjs checks the links and anchors of every docs/**/*.md and README.md through a readdirSync walk, so editing a heading or link in a doc no test reads by path selects nothing locally and a broken anchor fails first in CI; a row per walked doc would make every new doc fail the guard instead, so it wants a reader rule or a config-named docs test.
- Found: the R16 doc guard lives in tests/review-inventory.test.mjs, which a changed test file does not select, so a test that starts reading a doc without a row passes `orbit test affected` and fails first in CI unless the unit runs review-inventory (every p10 unit's plan checks do).
- Found: tests/ops-ui.test.mjs's PTY teardown probe (sessionAbsent) still counts a PID or group id reused by another process of the same user as the surviving session (kill answers success, and ps shows this uid), so on a busy machine that reuse fails the test after waitSessionAbsent's 2 s; matching the session's command (its marker) would close it.
- Found: zshFixture stubs five live-agent probes but not _agent_holds, so _wt_clean's _wt_probe (the menu's clean-up pane builds it) still runs the real ops/agent_holds.mjs on the fixture's main checkout under every ops test; adding it to the OPS_TEST_STUBS file would close it.
- Found: the single tests/fixtures/review-coverage-extra.json is frozen only for orbit test affected copies older than the extra-map directory; once every installed copy is past this unit's merge, delete it with its R16 frozen-copy test, its row and the coverageMaps entry in tests/operator-docs.test.mjs.
- Found: a new file in tests/fixtures/review-coverage-extra/ selects tests/review-inventory.test.mjs and tests/operator-docs.test.mjs (which read every extra map) only if its pull request adds a row for that file, so a malformed new file can pass orbit test affected and fail first in CI; a reader rule for the directory would close it.
