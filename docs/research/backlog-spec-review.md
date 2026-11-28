# Backlog specification review: every open task checked against its spec, criteria, routing and edges

Task DO-MWXCHUS4B5SB, 2026-11-27; the plan is [plans/backlog-spec-review.md](../plans/backlog-spec-review.md). The
review read every open task in Orbit's backlog at the head it was checked, against the code, tests and docs it
names. It wrote what was missing (a spec block, the Router's routing fields, criteria whose checks fail until the
work is done) and corrected what was wrong, in backlog-only pull requests of at most twenty task files. It
changed no task's status. A task that looked done or superseded was routed to the operator with its evidence, not
closed. Where the work had moved on, the task now says what is left.

This report covers 170 open tasks and the 43 dependency edges between two of them.

## What changed

| | Before (2026-11-27, at 06d49e15) | After (at the review's last batch) |
| --- | --- | --- |
| Open tasks | about 165 | 170 (tasks were minted meanwhile) |
| Open tasks with no spec block | 113 | 0 |
| Agent TODO tasks held by a missing spec block | 50 (137 points) | 0 |
| Agent TODO tasks launchable now | 48 (156 points) | 106 (363 points) |
| Agent TODO tasks waiting on an open prerequisite | 20 (85 points) | 23 (108 points) |
| Dependency edges between two open tasks | 37 | 43, each tested below; 3 added, none removed |

The points fell where they were wrong, not where work was cut: two initiatives whose members are all done carried
22 and 53 points, the sums of their members, and now carry 1 each, the work left.

The pull requests, in order: the design-map record checker fix that unblocked this task (#1569), the plan
(#1572), then the batches: 1 (#1574), 1b (#1576, the operator's answer on EN-MW3FCC6X1U3C), 2 (#1579), 3 (#1580),
4 (#1582), 5 (#1583), 6 (#1584), 7 (#1585) and 8 (#1586).

**What the review found most often.** Each is stated in the task it was found in.

- **Checks that pass with nothing done.** A whole existing test file run as the check; a `--test-name-pattern`
  that matches no test, which exits 0; `node --test` on a test file the task has not created yet, which the runner
  skips while it runs the others; a grep for one common word, which a placeholder satisfies; a grep that matched
  an existing test of another name; a check that read only that a record's keys exist. Each was replaced by a
  named test guarded by a grep, or an anchored line the record can carry only once the thing has happened.
- **Checks that cannot finish.** tests/ops-ui.test.mjs takes from three to over ten minutes on a loaded machine.
  A check that runs it whole cannot pass inside its bound and proves nothing about the new work; such checks now
  run their named test.
- **Work done by another route.** Seven tasks whose fix had landed in another pull request, or whose reason went
  with the retired programs, are routed to the operator as close candidates (below).
- **Premises that moved.** Programs retired on 2026-11-05 and Morse now launches unattended work; Morse gives
  every enrolled session an address; changelog entries are fragments; CI runs a pre-screen and no macOS on a pull
  request. Tasks written before these changes now say what they mean for them.
- **Routing fields.** Tier hints below frontier on tasks that write Router, hook, CI, installer or config files,
  or that are complex; `complexity: small` on tasks a cheap worker cannot prove offline; missing capabilities.
- **Decisions answered but not recorded.** RS-MWSO8TE583KH still carried the route its two questions had been
  answered under on 2026-11-26, so Morse would have refused it; the route was cleared.

## Ledger

One row per open task. "Batch" names the review pull requests that changed the task; "Checks at the final head"
is the result of running each open criterion's check directly at the review's last batch, apart from the
suite-green criteria (each task's own pull request supplies that evidence). fails-first means every open check
exits non-zero today, as it should before the work is done. passes-early names each check that exits 0 today and
why. A criterion already marked done is not run.

| ID | Status | Owner | Batch | What the review did | Checks at the final head |
| --- | --- | --- | --- | --- | --- |
| BF-MVRNPP1RHPUT | BLOCKED | agent | 5 (#1583) | spec added; AC1 requires a `Cause:` line and a second named test; points 2 to 3 | fails-first |
| BF-MVT5KLOACDTI | TODO | agent | 3 (#1580) | spec added; the remaining cause named; a deterministic test in place of three runs at load 30; title corrected; points 1 to 2 | fails-first |
| BF-MVUSUKMEAZY0 | TODO | agent | 7 (#1585) | small to ordinary; capabilities added | fails-first |
| BF-MVUTZYVQIA76 | TODO | agent | 8 (#1586) | capabilities added (node-tests, shell-zsh) | fails-first |
| BF-MVUYSFWSXNB5 | TODO | agent | 1 (#1574) | AC1 rewritten with a new named test and readyFile; capabilities added | fails-first |
| BF-MVUYYW0JIX5K | TODO | agent | 2 (#1579) | spec added; AC2 covers a tag; `grep` in place of `rg`; 900 s bound | fails-first |
| BF-MVWY0PMQAGD9 | DEFERRED | agent | 4 (#1582) | spec added; two named tests in place of whole-file runs | fails-first |
| BF-MW2VZTLJ070M | TODO | agent | 3 (#1580) | spec added; the two rule differences between the paths decided; whole-file runs after the guard | fails-first |
| BF-MW3DJISP8OAW | TODO | agent | 1 (#1574) | spec added (high, consequential, frontier); second named test for the worktree leak; TMPPREFIX finding met; landing left to the operator; points 3 to 5 | fails-first |
| BF-MW3DJJ51O5FS | TODO | agent | 2 (#1579) | spec added; new branch and pull request (its #1125 merged with the findings open); named tests; key variable corrected; points 3 to 5 | fails-first |
| BF-MW3DJJAYOZQ9 | TODO | agent | 2 (#1579) | spec added; new branch and pull request (#1128 merged); named tests; changelog fragment in place of an edit CI refuses; points 3 to 5 | fails-first |
| BF-MW3DJJNCI3M5 | TODO | agent | 2 (#1579) | spec added; new branch and pull request (#1129 merged); named tests; one finding already met; points 3 to 5 | fails-first |
| BF-MW3FI0Z4GTSO | TODO | agent | 2 (#1579) | spec added; four named tests (both checks passed before); points 2 to 3 | fails-first |
| BF-MWAO0VWN2PXJ | TODO | agent | 2 (#1579) | spec added; start-up race added as a second named test; points 2 to 3 | fails-first |
| BF-MWAO0YH8QP8H | TODO | agent | 2 (#1579) | spec added; test moved to the file that already tests this path; a trap for the fix noted | fails-first |
| BF-MWAO0YZMH4MC | TODO | agent | 2 (#1579) | spec added; AC3 made testable; AC5 and AC6 added for two items with no criterion; points 3 to 5 | fails-first |
| BF-MWAOFV7Z8OAT | TODO | agent | 2 (#1579) | spec added; a second file added to the write set; a stale paragraph flagged; title corrected | fails-first |
| BF-MWEN52QGNT8O | TODO | agent | 1 (#1574) | spec added (low, ordinary, standard); scope narrowed to confined lanes; AC2's test file is created by the task; dispatch-status part removed (EN-MWEN51TV9MXR has it) | fails-first |
| BF-MWEN652B2DJD | TODO | agent | 1 (#1574) | spec added (low, ordinary, standard); test moved to tests/brainstorm-brief.test.mjs | fails-first |
| BF-MWESTRQOJVVM | TODO | agent | 2 (#1579) | spec added; two named tests (both checks passed before); points 2 to 3 | fails-first |
| BF-MWEUHNVO3AVF | TODO | operator | 3 (#1580) | close candidate, routed: both criteria met by #1290 and #1503; spec added | passes-early: AC1 (met by #1290: a close candidate); AC2 (met by #1503: a close candidate) |
| BF-MWEUQWFZFIEG | TODO | agent | 2 (#1579) | spec added; a named test (the check passed before) | fails-first |
| BF-MWG794WH36RM | TODO | agent | 3 (#1580) | spec added; two named tests (both checks passed before) | fails-first |
| BF-MWG795346J41 | TODO | agent | 8 (#1586) | two whole-file ops-ui checks now name their tests; capabilities added | fails-first |
| BF-MWG7D4XQ1M07 | TODO | agent | 2 (#1579) | spec added, macOS-only; a paragraph owned by another task flagged; points 3 to 5 | fails-first |
| BF-MWG7D566WWFH | TODO | agent | 3 (#1580) | spec added; AC1's bound made concrete; AC3 added for the yield, which had no criterion | fails-first |
| BF-MWIM25ZUHNBS | TODO | operator | 3 (#1580) | close candidate, routed: superseded by #1503; spec added | passes-early: AC1 (met by #1503: a close candidate) |
| BF-MWITONUOGFG9 | TODO | agent | 7 (#1585) | small to ordinary; capabilities added | fails-first |
| BF-MWM0NUGTONU5 | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| BF-MWRSQZB0K6SP | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| BF-MWU26XM5KJM5 | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| BF-MWUB8O0GFVBJ | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| BF-MWX5K3P8YC17 | TODO | agent | 7 (#1585) | consequence low to high (it writes under lib/router/); small to ordinary; tier to frontier | fails-first |
| BF-MWX8KGJICQJU | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| BF-MWX9MNRAR3RJ | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | passes-early: AC2 (the leak did not reproduce in five runs here; AC1's named test carries the work); fails-first: AC1 |
| BF-MWXCEF9Z925D | TODO | agent | 1 (#1574) | AC1 names three tests with a count guard; socrates.mjs output; tier frontier | fails-first |
| BF-MWXCPRALNLO3 | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| BF-MWXLJTB63BL1 | TODO | agent | 3 (#1580) | spec added; AC2 labelled a guard | passes-early: AC2 (a guard, by design); fails-first: AC1 |
| BF-MWY97XUVF8WX | TODO | agent | 7 (#1585) | AC1 names its regressions (it passed today); tier hint to frontier | fails-first |
| BF-MWY9OKYAUTU5 | TODO | agent | 7 (#1585) | AC1's two name patterns already matched tests from #996; it now requires the new delayed-startup test | fails-first |
| BF-MWYBSBJVBYLC | TODO | agent | 8 (#1586) | tier hint standard to frontier (high consequence) | fails-first |
| CH-MV9F0FMXJBYP | DEFERRED | agent | 4 (#1582) | spec added; AC1 names a test; what is out of date stated; points 3 to 5 | fails-first |
| CH-MVHREO6SD9QN | BLOCKED | operator | 5 (#1583) | spec added; AC1 requires a recorded outcome line; may be superseded by the Mirror route | passes-early: AC2 (a precondition on the trial plan, which exists within its five units, by design); fails-first: AC1 |
| CH-MW3VR7PCL575 | TODO | agent | 2 (#1579) | spec added; checks can no longer pass on a missing test file; changelog fragment; one write verb kept | fails-first |
| CH-MWBIVADHBFA5 | TODO | operator | 5 (#1583) | spec added; AC2 requires a number from 1 to 49 | fails-first |
| CH-MWN3D3QS7S7C | BLOCKED | operator | 5 (#1583) | spec added; AC1 requires "passed" and a date, with `grep` in place of `rg` | fails-first |
| CH-MWR94V1L9GK4 | TODO | operator | 5 (#1583) | tier hint standard to frontier; what has moved since is stated | fails-first |
| CH-MWYB95RERCKA | TODO | agent | 8 (#1586) | tier hint standard to frontier (writes .github/workflows/test.yml) | fails-first |
| DO-MW1D2UR0XMZP | TODO | agent | 6 (#1584) | spec added; AC1 requires the decision in both documents, a reopen condition and the weights-hash fact | fails-first |
| DO-MWX9MNL721LO | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| DO-MWXCHUS4B5SB | TODO | agent | 1 (#1574) | this review: AC1 marked when the plan landed (#1572); closed by the pull request that adds this report | fails-first before this report existed; AC2 to AC9 pass with it, and AC10 is the closing pull request's ci-ok |
| DO-MWYB95HONJKK | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| EN-MW1D2UF82KQW | TODO | agent | 1 (#1574) | spec added (low, ordinary, standard); AC1 and AC3 named tests (both passed before); dispatch-shaped actuals and archived tasks; changelog fragment; points 4 to 5 | fails-first |
| EN-MW1D2UMZQP9U | TODO | agent | 7 (#1585) | AC1 names its test (it passed today); capabilities added | fails-first |
| EN-MW1E5UMS3FSL | TODO | agent | 3 (#1580) | spec added; named tests (AC3 passed before); the containment wording corrected; points 4 to 5 | fails-first |
| EN-MW1GTT08VOEV | TODO | agent | 1 (#1574) | spec added (low, complex, frontier); every check names a test; review items marked; changelog fragment; AC3 covers; points 5 to 8 | fails-first |
| EN-MW1GTTDN5FST | TODO | agent | 7 (#1585) | spec added; named tests; a changelog fragment required; Morse's MINT route stated | fails-first |
| EN-MW1GTUIR0VHO | TODO | agent | 7 (#1585) | spec added; each check names its own test; points 5 to 8; a conflict with NF-MWYB9589QOU9 stated | fails-first |
| EN-MW1GTUWDR4DW | TODO | agent | 3 (#1580) | spec added; what remains after later landings stated; landing left to the operator | fails-first |
| EN-MW3FCC6X1U3C | TODO | agent | 1 (#1574) | batch 1: routed with one question. Batch 1b (#1576): operator decided (task-id cohort at headless dispatch, 50 units); route cleared; rewritten with spec (low, complex, frontier), AC4 added, points 5 to 8, new title | fails-first |
| EN-MW4MLMJ02FTB | DEFERRED | agent | 4 (#1582) | spec added | fails-first |
| EN-MWBIJKL3KCMK | TODO | agent | 6 (#1584) | spec added; 19 of 21 members DONE, the last two the operator's | fails-first |
| EN-MWEN50VCZALS | TODO | agent | 1 (#1574) | spec added (high, complex, frontier); checks anchored on named tests; named config test; docs pin; code locations; points 5 to 8 | fails-first |
| EN-MWEN512Z6MB7 | TODO | agent | 1 (#1574) | spec added (low, complex, frontier); AC3 pins replaced (old ones passed); signal-end decision; edge added to EN-MWEN51ZEEU2R | fails-first |
| EN-MWEN51901J5P | TODO | agent | 1 (#1574) | spec added (low, consequential, frontier); view test named for AC3; line refs fixed | fails-first |
| EN-MWEN51E12LR1 | TODO | agent | 1 (#1574) | spec added (low, consequential, frontier); AC3 pins the listing command; line refs fixed | fails-first |
| EN-MWEN51J3RT79 | TODO | agent | 7 (#1585) | spec added; named tests instead of a whole file; the FOR YOU row pinned; points 5 to 8 | fails-first |
| EN-MWEN51TV9MXR | TODO | agent | 7 (#1585) | spec added; an unguarded named test guarded; AC3's grep already passed on another word; a changelog fragment required | fails-first |
| EN-MWEN51ZEEU2R | TODO | agent | 1 (#1574) | spec added (low, complex, frontier); second named test added to AC2's check; AC3 pins replaced; route probe defined; points 3 to 5 | fails-first |
| EN-MWEN53FDRT8P | TODO | agent | 6 (#1584) | spec added; 6 of 16 members DONE; one ordering the edges do not hold is stated | fails-first |
| EN-MWEWJOU7RHMJ | TODO | agent | 2 (#1579) | spec added; the record a background launch writes decided; AC5 added; points 3 to 5 | fails-first |
| EN-MWIJUK8KQQ50 | TODO | agent | 1 (#1574) | AC2 and AC3 anchored on evidence lines; spec added; points 8 to 3 | passes-early: AC1 (its results section exists; AC2 and AC3 carry the work); fails-first: AC2, AC3 |
| EN-MWK1WR8E289O | DEFERRED | agent | 4 (#1582) | kind, criteria and spec added | fails-first |
| EN-MWN36015LQNW | TODO | agent | 6 (#1584) | spec added; every member DONE; AC1 requires an Outcome that names each member's pull request | fails-first |
| EN-MWSO8TNH9C2U | TODO | agent | 6 (#1584) | spec added; every member DONE (13 of 13); AC1 requires an Outcome that names each member's pull request; points 22 to 1 | passes-early: AC2 (asserts that every member has landed: they have); AC3 (asserts that every member is in a version tag: they are); fails-first: AC1 |
| EN-MWSZHBCBGL0T | TODO | agent | 6 (#1584) | spec added; every member DONE (25 of 25); AC1 requires an Outcome that names each member's pull request; points 53 to 1 | passes-early: AC2 (asserts that every member has landed: they have); AC3 (asserts that every member is in a version tag: they are); fails-first: AC1 |
| EN-MWU26VYHTANH | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| EN-MWU26WAT7PC8 | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| EN-MWU26WOK2D8G | BLOCKED | agent | 8 (#1586) | complexity small to ordinary; still BLOCKED on Ghostty, word for word | fails-first |
| EN-MWU26WTU66A8 | TODO | agent | 7 (#1585) | consequence low to high (lib/adopt.mjs); tier to frontier | fails-first |
| EN-MWX9JP9EST01 | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| EN-MWX9MLTC7AZK | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | passes-early: AC2 (confirms the measurement script exists; the measurement is recorded in the pull request); fails-first: AC1 |
| EN-MWX9MLYYB9C8 | TODO | agent | 1 (#1574) | AC4 added (retained-memory tests); tier frontier | passes-early: AC1 (holds the existing tests unedited while the code changes, by design); AC2 (a review item: the measurement is recorded in the pull request); fails-first: AC4 |
| EN-MWX9MM5R4XFD | TODO | agent | 7 (#1585) | AC3 reads the measurement's samples instead of passing on any output | passes-early: AC1 (holds the existing tests unedited while the code changes, by design); fails-first: AC2, AC3 |
| EN-MWX9MMD2PPTS | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| EN-MWX9MMLK1GIH | TODO | agent | 7 (#1585) | tier hint to frontier (complex) | passes-early: AC1 (holds the existing tests unedited while the code changes, by design); AC3 (confirms the measurement script exists; the measurement is recorded in the pull request); fails-first: AC2 |
| EN-MWX9MMSK128U | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| EN-MWX9MND75W7H | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | fails-first |
| EN-MWYB7VFH1BHX | TODO | agent | 7 (#1585) | consequence low to high (`.orbit/config.json`, plugin/lib/config.mjs); tier to frontier | fails-first |
| EN-MWYBQFJRRI8X | TODO | agent | 8 (#1586) | tier hint standard to frontier (high, complex) | fails-first |
| NF-MVX0V9MXZ89H | TODO | operator | 5 (#1583) | spec added; AC3's false positive fixed; three out-of-date points stated | fails-first |
| NF-MVX7Z7BN2APZ | TODO | agent | 6 (#1584) | spec added; AC1 checks the file its text names; AC2 requires a pinned revision | fails-first |
| NF-MWAMERLQGTM2 | TODO | agent | 2 (#1579) | spec added; `--provider auto` decided; three named checks (all passed before); points 3 to 5 | fails-first |
| NF-MWLRX3HQYQ5Z | TODO | agent | 6 (#1584) | spec added; AC9 no longer passes with nothing done; points 5 to 8 | fails-first |
| NF-MWU26X3R2TV3 | TODO | agent | 8 (#1586) | tier hint standard to frontier (high, complex) | fails-first |
| NF-MWU26XEE22IT | TODO | agent | 8 (#1586) | tier hint standard to frontier; spec input names the remote-answer contract its edge stands for | fails-first |
| NF-MWX9MMZDD493 | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| NF-MWYB9589QOU9 | TODO | agent | 8 (#1586) | tier hint standard to frontier (writes bin/orbit, plugin/lib/config.mjs, .orbit/config.json) | fails-first |
| RS-MW1GTSV1HZL1 | TODO | agent | 6 (#1584) | spec added; three near-identical checks now each test their own criterion | fails-first |
| RS-MW1GTTRI4WX2 | TODO | agent | 6 (#1584) | spec added; the same; stale line references and a third input path stated | fails-first |
| RS-MW1GTU568YK7 | TODO | agent | 6 (#1584) | spec added; the same; Morse and the per-provider subagent state added as inputs | fails-first |
| RS-MWKKIC90WN1V | TODO | agent | 6 (#1584) | spec added; AC1 requires a verdict line and a held-out count; ends with the operator; points 3 to 5 | fails-first |
| RS-MWR94VEEHS5L | TODO | operator | 5 (#1583) | tier hint standard to frontier; versions to refresh stated | fails-first |
| RS-MWSO8TE583KH | TODO | agent | 6 (#1584) | spec added; stale route cleared; retitled to what is left; three loose checks tightened | fails-first |
| RS-MWSZPLI60RGP | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| RS-MWU26VSLVDHS | TODO | operator | 5 (#1583) | spec added; AC1 requires a 1.4 version and a full commit id | fails-first |
| RS-MWWUEGLYNN9L | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| T-MVG44YQFNNVZ | BLOCKED | agent | 4 (#1582) | spec added; a named test in place of a whole-file run; stale references flagged | fails-first |
| T-MVTP1SFJ014Q | TODO | agent | 3 (#1580) | spec added; AC3 moved to a file the Jev guard allows; counts refreshed | fails-first |
| T-MVUDZLMXLPOP | TODO | operator | 5 (#1583) | spec added; three open checks made to fail until the Claude half exists; points 8 to 5 | fails-first |
| T-MVULFARGQSIW | TODO | agent | 1 (#1574) | spec added (low, complex, frontier); test file corrected to tests/ops-einstein.test.mjs; yolo and non-yolo outcomes stated; points 2 to 3 | fails-first |
| T-MVUWA6LTM8DF | TODO | agent | 3 (#1580) | spec added; split into the worker's fix and the operator's live run; worker routes after the fix | fails-first |
| T-MVVZKNIS2F01 | IN_REVIEW | agent | 4 (#1582) | spec added; S1-CLOSURE added: the missing, additive piece | fails-first |
| T-MVVZKOB7KTH7 | DEFERRED | agent | 4 (#1582) | spec added; three checks made to fail until the work is done | fails-first |
| T-MVWC3LDYS546 | DEFERRED | agent | 4 (#1582) | spec added; three checks now require the continuation's own artefacts | fails-first |
| T-MVWG0O2H80PW | DEFERRED | agent | 4 (#1582) | spec added; named tests; the fix must be a versioned file | fails-first |
| T-MVWH9ZD52U86 | DEFERRED | agent | 4 (#1582) | spec added; a named test for each of two identical checks; unsafe fix point flagged; points 2 to 3 | fails-first |
| T-MVWYZZWNE2GZ | DEFERRED | operator | 4 (#1582) | close candidate, routed: done by #1010 and #1013; spec added | passes-early: AC-REGEX (done by #1010 and #1013: a close candidate) |
| T-MVX0D1M5ZR8L | DEFERRED | agent | 4 (#1582) | spec added; two named tests; stale line fixed; points 1 to 2 | fails-first |
| T-MVX0S2Z3WX97 | TODO | operator | 7 (#1585) | routed: partly superseded by #1221 and #1229, narrow or close; spec added; AC5 asks for a fragment | fails-first |
| T-MVX1DOVHF083 | TODO | agent | 6 (#1584) | spec added; AC6 no longer passes on zero paths; AC4's picture of CI is out of date | fails-first |
| T-MVZRQ5EPDPF5 | TODO | agent | 3 (#1580) | spec added; three named tests (three checks passed before); changelog fragment; points 2 to 3 | fails-first |
| T-MVZTP65OSH7B | TODO | agent | 2 (#1579) | spec added; resume form decided from the installed client; the routed launch added (AC4); AC5 added | fails-first |
| T-MVZTP6F5SCN1 | TODO | agent | 7 (#1585) | spec added; all four checks rewritten (two passed today; two used `rg`; one contradicted shipped tab titles) | fails-first |
| T-MW01MN0WF7C3 | TODO | agent | 3 (#1580) | spec added; narrowed, since files no longer move on close; AC4 made a review item; title corrected | fails-first |
| T-MW01MNX6XX1B | TODO | operator | 5 (#1583) | spec added; both checks tightened; most of its problem is gone since #1155 | fails-first |
| T-MW0M9CJ9YSMX | TODO | operator | 5 (#1583) | spec added; edge to EN-MW3FCC6X1U3C; AC1 requires a named test | fails-first |
| T-MW1GF0FHUC94 | TODO | agent | 3 (#1580) | spec added; four named tests and a docs phrase (five checks passed before); type set; points 3 to 5 | fails-first |
| T-MW1GF6V6T2MA | TODO | agent | 3 (#1580) | spec added; named tests in place of word greps; changelog fragment | fails-first |
| T-MW1GMTFSD3XN | TODO | agent | 3 (#1580) | spec added; named tests in place of weak greps | fails-first |
| T-MW1QPL9D683J | TODO | agent | 7 (#1585) | spec added; six checks tightened (one passed today, one passed once a handoff was started) | fails-first |
| T-MW1QPLDL0KH9 | TODO | agent | 7 (#1585) | three checks guarded (two passed today; one would pass once its prerequisite lands); tier hint to frontier | fails-first |
| T-MW1RBM0N7OXX | TODO | agent | 1 (#1574) | spec added (low, small, cheap); code location; live case confirmed | fails-first |
| T-MW1RBNUL8OPV | TODO | agent | 3 (#1580) | spec added; the notice's source decided; checks made to fail first | fails-first |
| T-MW1RBO3DWZX6 | TODO | agent | 3 (#1580) | spec added; four open details decided; AC4 added for REFRESH's record; title corrected; points 5 to 8 | fails-first |
| T-MW1RBOD2U316 | TODO | agent | 6 (#1584) | spec added; AC1 requires sections, a recommendation line and four links | fails-first |
| T-MW2AL9NSKO6T | TODO | agent | 3 (#1580) | spec added; a Reproduction line required, with "not reproducible" a stated outcome | fails-first |
| T-MW2B00DOWRNF | TODO | agent | 6 (#1584) | spec added; AC1 requires all twelve findings and a rate line; points 3 to 5 | fails-first |
| T-MW2BQAE134OL | TODO | operator | 2 (#1579) | close candidate, routed: superseded by the programs' retirement; spec added | fails-first |
| T-MW2WDMVWCOUE | TODO | agent | 6 (#1584) | spec added; narrowed and retitled, since Morse's session address exists; AC5 fixed | fails-first |
| T-MW30UA9DTRKH | TODO | agent | 8 (#1586) | tier hint standard to frontier (writes under plugin/hooks/; complex) | fails-first |
| T-MW30UALEB0FT | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |
| T-MW30UAPFFGWB | TODO | agent | 8 (#1586) | tier hint standard to frontier (writes under lib/router/; complex) | fails-first |
| T-MW3FISJT0JGS | TODO | agent | 2 (#1579) | spec added; second relocation variable covered; four named tests | fails-first |
| T-MW3FIT16GT1W | TODO | agent | 2 (#1579) | spec added; AC3 can no longer pass by skipping; named tests | fails-first |
| T-MW3FTIYHY4LE | TODO | operator | 3 (#1580) | close candidate, routed: its fix landed in #1208; spec added for what would remain | passes-early: AC1 (met by #1208: a close candidate) |
| T-MW3GIKFB57IW | TODO | agent | 4 (#1582) | spec added; rescoped to what #1566 left; title corrected; points 3 to 2 | passes-early: AC2 (a guard, by design); fails-first: AC1 |
| T-MW4MLLV7SP2A | DEFERRED | agent | 4 (#1582) | kind, criteria and spec added (it had none); points 1 to 5 | fails-first |
| T-MW4MLLYXYY77 | DEFERRED | agent | 4 (#1582) | kind, criteria and spec added; points 1 to 5 | fails-first |
| T-MW4MLM2IOHZU | DEFERRED | agent | 4 (#1582) | kind, criteria and spec added; points 1 to 5 | fails-first |
| T-MW4MLM7320C3 | DEFERRED | agent | 4 (#1582) | kind, criteria and spec added; its switch has been made (#1309), so it is now the record and the trigger's other clause; edge added | passes-early: AC2 (met by this review: every other open task now passes readiness); fails-first: AC1, AC3 |
| T-MW63KVBA41KD | DEFERRED | agent | 5 (#1583) | kind, criteria and spec added (it had none); points 1 to 3 | fails-first |
| T-MW8FZ4L6W088 | TODO | agent | 4 (#1582) | spec added; one case added (a task moved to the archive) | fails-first |
| T-MWB5SNJOIDUO | TODO | operator | 2 (#1579) | close candidate, routed: its fix landed in #1334; spec added for what would remain | passes-early: AC1 (met by #1334: a close candidate); AC2 (met by #1334: a close candidate) |
| T-MWBBK6AX3F91 | TODO | agent | 1 (#1574) | AC1 named test; AC2 pins must go; spec completed (ci-workflow, complex, frontier) | fails-first |
| T-MWBO8P55M6AP | TODO | operator | 5 (#1583) | spec added; its conditions are met and the decision is open | fails-first |
| T-MWD9GKITRZ32 | TODO | operator | 4 (#1582) | close candidate, routed: superseded by the programs' retirement; spec added | passes-early: AC1 (the reading it fixes is used only by retired programs: a close candidate) |
| T-MWEN53A00OFP | TODO | agent | 6 (#1584) | spec added; AC1 tightened and widened to the same claim in docs/OPS-MENU.md | fails-first |
| T-MWLJZGUDCMSB | TODO | agent | 6 (#1584) | spec added; AC2 requires a committed result, AC3 a verdict line | fails-first |
| T-MWLNU11QVDX4 | TODO | agent | - | in the first Morse grant handed to the operator: left alone (its spec block was already complete) | passes-early: AC1 (it runs two whole test files that pass today, and lint does not yet refuse a spec-less task; in the first Morse grant, so not edited (see In flight, left alone)); fails-first: AC2 |
| T-MWLQQKKD55W0 | TODO | agent | 8 (#1586) | tier hint standard to frontier (writes bin/orbit, ops/test_affected.mjs) | fails-first |
| T-MWM592452M7Z | TODO | operator | 5 (#1583) | AC1 runs the named test, not a file that takes over three minutes | fails-first |
| T-MWM6DSM1GN7T | TODO | agent | 7 (#1585) | spec added; a named test instead of a three-minute file; docs check widened | fails-first |
| T-MWMGMZT4GYLI | TODO | operator | 5 (#1583) | AC1 runs its named test, not a file that takes over three minutes | fails-first |
| T-MWMZ7FFU5VJK | TODO | operator | 5 (#1583) | spec added; a tracker with no work of its own: points 8 to 1 | fails-first |
| T-MWWVV68MWYOZ | TODO | operator | 5 (#1583) | no check changed; the recorded evidence has gone against AC1 | fails-first |
| T-MWX8IWO8PD3F | TODO | agent | 8 (#1586) | complexity small to ordinary (its check finds its test file by a search) | fails-first |
| T-MWXIVW7VC0S2 | TODO | agent | 8 (#1586) | tier hint standard to frontier (writes ops/router_dispatch_choice.mjs) | fails-first |
| T-MWY27TYFKW29 | TODO | agent | 4 (#1582) | spec added; a named test and the removal of a test title that pins the defect | fails-first |
| T-MWY9KF0B9GJ4 | TODO | agent | - | checked: spec block, routing fields and checks already right; no change | fails-first |

## Dependency edges

Every edge between two open tasks, tested by asking whether the later task's check can pass without the earlier
task's work. An ordering edge is kept where both tasks rewrite the same code and the order is part of the plan.
Write-set overlaps that are not prerequisites are named in the tasks, not added as edges: the two most important
are EN-MW1GTUIR0VHO and NF-MWYB9589QOU9 (the same function in ops/seedling_land.mjs), and EN-MWEN512Z6MB7 and
EN-MWEN51901J5P (both free once EN-MWEN50VCZALS lands, and both write ops/agents.zsh). Edges to DONE tasks were
kept as history.

- BF-MW3FI0Z4GTSO depends on BF-MW3DJISP8OAW: kept: it reuses the shared seedling preflight that task builds; the decision recorded with #1138 rejects a second one.
- CH-MW3VR7PCL575 depends on EN-MW3FCC6X1U3C: kept, with a new reason: the study still reads the program verbs this task deletes, so it lands after the study's cohort change, when it can see what the study still reads.
- DO-MWYB95HONJKK depends on NF-MWYB9589QOU9: kept: it documents when a session uses `orbit mint --from`, which that task builds.
- EN-MW1E5UMS3FSL depends on EN-MW1D2UF82KQW: kept: it fills the `readings:` list in the outcomes record that task creates.
- EN-MW1GTTDN5FST depends on EN-MW1GTT08VOEV: kept: the staged Seedling flow that task builds must exist before the MINT row is removed (a policy prerequisite).
- EN-MW1GTUIR0VHO depends on T-MVULFARGQSIW: kept: its second criterion tests the qualification import after that fix.
- EN-MW1GTUWDR4DW depends on RS-MW1GTSV1HZL1: kept: its first criterion implements the gate contract that research writes.
- EN-MW4MLMJ02FTB depends on T-MW4MLLV7SP2A: kept: a member of the initiative, whose check reads each member's status.
- EN-MW4MLMJ02FTB depends on T-MW4MLLYXYY77: kept: a member of the initiative, whose check reads each member's status.
- EN-MW4MLMJ02FTB depends on T-MW4MLM2IOHZU: kept: a member of the initiative, whose check reads each member's status.
- EN-MW4MLMJ02FTB depends on T-MW4MLM7320C3: kept: a member of the initiative, whose check reads each member's status.
- EN-MW4MLMJ02FTB depends on T-MW63KVBA41KD: kept: a member of the initiative, whose check reads each member's status.
- EN-MWBIJKL3KCMK depends on CH-MWBIVADHBFA5: kept: one of the initiative's last two members, read by its check.
- EN-MWBIJKL3KCMK depends on T-MWBO8P55M6AP: kept: one of the initiative's last two members, read by its check (WONTFIX also closes it).
- EN-MWEN512Z6MB7 depends on EN-MWEN50VCZALS: kept: it runs the unattended clean-up mode that task adds, and cannot be tested without it.
- EN-MWEN512Z6MB7 depends on EN-MWEN51ZEEU2R: added in batch 1 (#1574): both rewrite the drain's report-and-end block, and this one hooks the final report write that task introduces.
- EN-MWEN51901J5P depends on EN-MWEN50VCZALS: kept as an ordering edge: testable alone, but both rewrite the `_wt_clean` judging loop.
- EN-MWEN51E12LR1 depends on EN-MWEN51901J5P: kept as an ordering edge: both rewrite the same judging loop.
- EN-MWEN51J3RT79 depends on EN-MWEN51E12LR1: kept as an ordering edge: both rewrite `_wt_clean` and the same test file.
- EN-MWEN53FDRT8P depends on EN-MWEN50VCZALS: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on EN-MWEN512Z6MB7: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on EN-MWEN51901J5P: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on EN-MWEN51E12LR1: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on EN-MWEN51J3RT79: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on EN-MWEN51TV9MXR: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on EN-MWEN51ZEEU2R: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on BF-MWEN52QGNT8O: kept: a member of the initiative, whose check reads each member's status (a possible WONTFIX: see Close or merge candidates).
- EN-MWEN53FDRT8P depends on T-MWEN53A00OFP: kept: a member of the initiative, whose check reads each member's status.
- EN-MWEN53FDRT8P depends on BF-MWEN652B2DJD: kept: a member of the initiative, whose check reads each member's status.
- EN-MWU26VYHTANH depends on RS-MWU26VSLVDHS: kept: its design depends on what the live qualification records; the operator's decision of 2026-11-26 keeps that task its prerequisite.
- EN-MWU26WAT7PC8 depends on RS-MWU26VSLVDHS: kept: its design depends on what the live qualification records; the operator's decision of 2026-11-26 keeps that task its prerequisite.
- EN-MWU26WOK2D8G depends on EN-MWU26WAT7PC8: kept: it colours the tab groups that task creates (the operator's decision of 2026-11-26 settles those groups).
- EN-MWU26WTU66A8 depends on RS-MWU26VSLVDHS: kept: its design depends on what the live qualification records; the operator's decision of 2026-11-26 keeps that task its prerequisite.
- EN-MWX9MLTC7AZK depends on EN-MWX9JP9EST01: kept: it builds on the resident server module that task changes (its spec reads ops/design_map_resident.mjs from it).
- EN-MWYBQFJRRI8X depends on NF-MWYB9589QOU9: kept: it extends `orbit mint --from` and the shared landing module that task creates.
- NF-MWU26XEE22IT depends on NF-MWU26X3R2TV3: kept: it records phone answers through the remote-answer contract that task defines (the spec input naming it was added in batch 8).
- NF-MWYB9589QOU9 depends on EN-MWYB7VFH1BHX: kept: its local preflight runs the backlog lint, which that task extends with the generality scan.
- T-MW0M9CJ9YSMX depends on EN-MW3FCC6X1U3C: added in batch 5 (#1583): nothing can be enrolled until the cohort commands that task adds exist.
- T-MW1QPLDL0KH9 depends on T-MW1QPL9D683J: kept: it adds writes to the pane and view module that task creates.
- T-MW1RBO3DWZX6 depends on T-MW1RBM0N7OXX: kept as an ordering edge: both rewrite the same branch of REFRESH's piles.
- T-MW30UAPFFGWB depends on T-MW30UALEB0FT: kept: it reads the seat records that task writes.
- T-MW4MLM7320C3 depends on DO-MWXCHUS4B5SB: added in batch 4 (#1582): its criterion that every open task carries a spec depends on this review.
- T-MWMZ7FFU5VJK depends on CH-MWN3D3QS7S7C: kept: a milestone tracker whose third criterion reads that task's status and release line.

## Map entries applied

Each batch searched Orbit's project map and the design map before writing, and recorded what it applied in its
pull request's "Design map" record, checked by `orbit design-map check-pr`. The entries applied, by batch:

- `PHF6544F33946E5DAED194-S1-FILE_EXISTENCE_IS_NOT_READINESS` (batch 1, #1574): BF-MVUYSFWSXNB5 now says the readiness file is published atomically or gated on content.
- `PHD9A43CF2D5D16B24445D-S1-CREDENTIAL_PATHS_DENIED_EVERY_LAYER` (batch 1, #1574): BF-MWXCEF9Z925D's criterion names both the shell sandbox and the Read rules.
- `PHD36C6A99DF7E02166B2D-S1-CLEAN_UP_KEEPS_UNMERGED_WORKTREES` (batch 1, #1574): EN-MWEN51901J5P and EN-MWEN51E12LR1 are marked consequential because they relax this rule.
- `SDAE-14-DEPENDENCY_TEST_QUESTION` (batch 1, #1574): each edge kept or added says whether the later task can be tested without the earlier one.
- `MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA` (batch 1, #1574): each rewritten criterion names its observable and a check that fails without it.
- `MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA` (batch 1b, #1576): each criterion names its observable and a named test that fails without it.
- `PHB6C6989A4CE5F4547A55-S3-WRITABLE_SET_THREE_PLACES` (batch 2, #1579): BF-MW3DJJAYOZQ9 now says to build the new deny rules from the list the sandbox's denied writes come from.
- `PHB6C6989A4CE5F4547A55-S3-EDIT_GUARD_MUST_FAIL_CLOSED` (batch 2, #1579): BF-MW3DJJAYOZQ9 ties the agent-guard finding to it.
- `PHFEBACE6E87F476AB619E-S1-SIGNAL_LISTENERS_DEFER_LOCKED_EXIT` (batch 2, #1579): BF-MWAO0YZMH4MC's interrupt fix follows the once-per-process listener convention.
- `PH0511E39733006AE446A8-S1-SHARED_DAY_WORKTREE_CUTTER` (batch 2, #1579): BF-MWAO0YZMH4MC puts the missing-folder message in the shared helper.
- `PHDC24048CD0169EC402E6-S1-GH_RATE_LIMIT_CACHED_SIXTY_SECONDS` (batch 2, #1579): BF-MW3DJJNCI3M5 names it as the precedent for the door's cache.
- `PHD9A43CF2D5D16B24445D-S1-CREDENTIAL_PATHS_DENIED_EVERY_LAYER` (batch 2, #1579): T-MW3FISJT0JGS and T-MW3FIT16GT1W require the shell wall, the Read rules and the Codex profile together.
- `SDAE-14-DEPENDENCY_TEST_QUESTION` (batch 2, #1579): each edge kept says whether the later task can be tested without the earlier one.
- `PHBEAC8533B14AD8CD12B4-S1-DEADLINE_ENV_OVERRIDE_FOR_FAILURE_MODE` (batch 3, #1580): BF-MVT5KLOACDTI keeps the driver's deadline override shorten-only.
- `PH9B6134DEE444EB287C14-S1-NEW_FILE_WITHOUT_ROW_SKIPS_SELECTION` (batch 3, #1580): T-MVTP1SFJ014Q says to add a row naming the new coverage map file.
- `PHB91278CA8AE6B0A304CC-S1-OSACOMPILE_ON_MACOS_TESTS` (batch 3, #1580): T-MVUWA6LTM8DF compiles both generated scripts on macOS as well as refusing them in the stand-in.
- `PH09D7AA7F5D02C1484D21-S1-CANCELLATION_FIXTURES_USE_HANDSHAKE` (batch 4, #1582): T-MVX0D1M5ZR8L requires a handshake and a release gate, never a fixed sleep.
- `PH8A44EC40700231D5F14F-S1-DOCS_MEASURED_CI_NOT_MANDATORY_VM` (batch 4, #1582): CH-MV9F0FMXJBYP's docs criterion is told to label self-hosted infrastructure as proposed.
- `SDAE-14-DEPENDENCY_TEST_QUESTION` (batch 4, #1582): the one edge added is there because the later task's check cannot pass without the earlier one.
- `MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA` (batch 4, #1582): each new criterion names its observable and a check that fails without it.
- `PH605FC91C181A3B6A1D0B-S1-MERGE_QUEUE_ASSUMPTION_UNVERIFIED` (batch 5, #1583): T-MW01MNX6XX1B's note states what the ruleset on `main` holds today before any estimate that assumes a queue.
- `PH3B65EB2EA23D0C3D857C-S1-CONTROLLED_SIGNAL_REPRODUCTION_NODE_VERS` (batch 5, #1583): BF-MVRNPP1RHPUT's criterion allows a forced reproduction of the named signal.
- `PHCF86BCBC8DC0C63A66E0-S2-DISPATCH_STAYS_WITH_OPERATOR` (batch 5, #1583): the unminted members are reported to the operator; nothing is queued or dispatched.
- `PH78CEFFA9A80DD5BB9FE8-S1-ORDERING_WAIT_BECOMES_DEPENDENCY` (batch 5, #1583): T-MW0M9CJ9YSMX's wait on the cohort commands is now an edge.
- `PH64562A8763574F95733D-S1-ARCHIVE_CLOSED_BACKLOG_ITEMS` (batch 6, #1584): each all-done initiative's check now requires the Outcome section that closing writes.
- `PH5BFE2548557EC76EEA5A-S1-ZSH_PARSE_SILENT_SKIP_LINUX` (batch 6, #1584): T-MWEN53A00OFP's check requires the template to say CI installs zsh.
- `PH5E48C693AC04C6E5B823-S1-HYBRID_GATE_TRIGGERED_RESULT` (batch 6, #1584): RS-MWKKIC90WN1V is told to pre-register its reading and threshold before the held-out run.
- `MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA` (batch 6, #1584): each new check names a line or a test the work can only carry once done.
- `PH20CB41380F9A3E48DE29-S1-NAMED_PTY_TEARDOWN_REGRESSION_CASES` (batch 7, #1585): the rewritten checks select their named cases with a name pattern guarded by a grep.
- `PH09D7AA7F5D02C1484D21-S1-HANDSHAKE_OVER_TIMED_STUB_WINDOW` (batch 7, #1585): BF-MWY9OKYAUTU5's new criterion asks for controlled delayed startup, not a longer deadline.
- `SDAE-14-DEPENDENCY_TEST_QUESTION` (batch 8, #1586): NF-MWU26XEE22IT's edge was kept because its work records into the contract its prerequisite defines, and its spec now names that input.
- `MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA` (batch 8, #1586): BF-MWG795346J41's two checks now name a test the work can only add once done.

Consulted and recorded as not applicable:

- `PH564677042B5392A45E80-S2-COMPLETED_DEPS_NOT_OPERATOR_HOLD` (batch 1, #1574): T-MW1RBM0N7OXX already states this rule; only its spec was added.
- `PHC737BD763DBF06637D28-S1-PLANNER_BRIEF_OMITS_MAP` (batch 1b, #1576): it concerns a program planner's brief, which this task leaves alone.
- `PH24971C351EF997696370-S1-LINK_CHECK_FOLLOWS_ARCHIVE` (batch 3, #1580): it describes files moving to the archive on close, which no longer happens; T-MW01MN0WF7C3 is narrowed for that reason.
- `PH669C0C08DD0EA7202FC8-S1-TASK_FILE_CHANGE_ONLY_BY_LIFECYCLE_OPS` (batch 3, #1580): this review is the operator's commission to rewrite task files.
- `PHF0DE889DB6BBECE8A0D0-S1-KEEP_LEGACY_T_IDS_NO_MIGRATION` (batch 4, #1582): it concerns id prefixes; no id is changed here.
- `PH7E2C622F22A813DA7D03-S1-FOUND_WORK_LIMITS_VIA_MINT_SLOTS` (batch 6, #1584): it caps mints through a program's slots, and programs are retired; RS-MW1GTSV1HZL1's note marks them legacy.
- `PH2379D87320FD9411746F-S1-NO_IMPLEMENTATION_TASKS_MINTED_IN_DESIGN` (batch 7, #1585): it concerns design tasks; nothing here is one.

## Close or merge candidates

None of these was closed: the review changes no status. Each names its evidence; the decision is the operator's.

**Routed to the operator as close candidates** (each carries `route: product` with the evidence):

- **T-MWB5SNJOIDUO**: the fix landed in #1334 (`_wt_take` keeps another launcher's reservation); both checks pass
  today. Close as done, or keep as a one-point test pin.
- **T-MW3FTIYHY4LE**: the fix landed in #1208; its check passes today. Close as done, or keep as a two-point test
  pin.
- **BF-MWEUHNVO3AVF**: both criteria were met by BF-MWHWB8UY03O6 (#1290) and T-MWN0DTZNNNI8 (#1503); both checks
  pass today. Close as superseded.
- **BF-MWIM25ZUHNBS**: the hang was found and fixed by T-MWN0DTZNNNI8 (#1503), and full macOS runs finish since.
  Close as superseded, or keep the one-point residual (an unbounded wait, which overlaps BF-MWX9MNRAR3RJ).
- **T-MW2BQAE134OL**: it fixes a program boundary's settle; programs retired on 2026-11-05, none is unfinished
  here, and CH-MW3VR7PCL575 removes the settle verb. Close, or keep for adopters still running programs.
- **T-MWD9GKITRZ32**: it fixes a reading only programs use. Close, or keep for adopters still running programs.
- **T-MVWYZZWNE2GZ** (DEFERRED): done by another route; #1010 and #1013 taught the static scanner that a literal
  regex initialiser needs no exemption, and its check passes today. Close as done.
- **T-MVX0S2Z3WX97**: #1221 and #1229 put DeepSeek, Beam, Jev and the Router's paid budget in TOKENS; what is left
  is an OpenRouter account read and Beam usage from Mirror's store, and OpenRouter is no longer a default door.
  Narrow it to that, or close it.

**The operator's own tasks that may close** (their evidence is in each task):

- **CH-MVHREO6SD9QN** (BLOCKED): its Codex-door Beam trial looks superseded by Beam's native route through Mirror,
  which the operator admitted as a standing lane; the probe its unblock route (a) names assumes an endpoint that
  is not documented.
- **T-MWWVV68MWYOZ**: the recorded evidence on agy 1.5.17 and 1.5.18 goes against AC1 (the terminal writes outside
  the worktree), and the adapter already refuses workspace mode with a test. Close on the negative result, or
  keep it open for a new candidate.
- **T-MW01MNX6XX1B**: most of the problem it trials a merge queue for has gone since T-MW4MLJH39HEM (#1155):
  catch-up merges fell from 45 in nine days to 5. A queue trial also excludes T-MWBO8P55M6AP (below).
- **T-MWBO8P55M6AP**: its conditions are met; returning landing to the lander needs the lander kept running,
  which nothing in Morse does. Its AC2 already accepts a recorded decision to decline.

**An agent task that may close:** BF-MWEN52QGNT8O guards against a failure EN-MWSZHBCBGL0T's drain did not see
across thirteen Codex workers, each of which left a valid record. Its initiative, EN-MWEN53FDRT8P, accepts WONTFIX.

**Closable by an agent, with nothing left but the close:** EN-MWN36015LQNW (8 of 8 members DONE),
EN-MWSO8TNH9C2U (13 of 13) and EN-MWSZHBCBGL0T (25 of 25). Each task now carries the table of its members' pull
requests and `ci-ok` runs; its Outcome section and `done` are a few minutes' work.

**Merge candidates:** none. No two open tasks were found doing the same work. T-MW2WDMVWCOUE was narrowed,
since Morse's session address answers part of it.

## In flight, left alone

The ten tasks of the first Morse grant handed to the operator on 2026-11-27. The rule was that the review edits
a task only while Morse cannot launch it, and these ten could be launched the moment the operator issues that
grant. Each already had a complete spec block when the grant was prepared. They were not rewritten; their checks
were run with the rest.

- BF-MWU26XM5KJM5
- BF-MWX8KGJICQJU
- BF-MWXCPRALNLO3
- EN-MWX9MMD2PPTS
- EN-MWX9MND75W7H
- DO-MWX9MNL721LO
- BF-MWRSQZB0K6SP
- EN-MWX9MMSK128U
- T-MWLNU11QVDX4
- BF-MWX9MNRAR3RJ

Three facts for the run, none edited, since the tasks are in the grant:

- **BF-MWXCPRALNLO3 has no tier hint**, the one open task without the full set of routing fields, and it pairs
  `consequence: high` with `complexity: small`, which the review's rule never allows (a small task is one a cheap
  worker may take). Its writes are on no severity list. The Router reads these fields when it picks a model.

- **T-MWLNU11QVDX4's first check passes with nothing done.** It runs tests/backlog-lint.test.mjs and
  tests/backlog-spec.test.mjs whole, and both pass today, though lint does not yet refuse a spec-less task (only
  dispatch does). A worker could land it with that criterion unproven. Before the grant is issued, either name
  its test in the check (a one-file backlog change), or tell the worker to add and name one; or leave it out of
  the wave.
- BF-MWX9MNRAR3RJ's text cites BF-MW3DJISP8OAW where the evidence it means is in BF-MWEUHNVO3AVF,
  BF-MWHWB8UY03O6, BF-MWIM25ZUHNBS and T-MWN0DTZNNNI8. Its second check passes today (the leak did not reproduce in
  five runs); its first, a named test, carries the work.

Not a task: the worktree of the headless run that first took this review, with its unpushed route commit, was
not touched; it can be removed once this lands.

## Needs the operator

### Unanswered: one question each

- **CH-MVHREO6SD9QN**: close as superseded by the Mirror route, or give a new go and fund the re-probe?
- **CH-MWBIVADHBFA5**: will a dedicated or rebuildable Mac be registered as the owned macOS runner, with the
  repository variable set?
- **CH-MWN3D3QS7S7C** (BLOCKED): after an agent mints and lands T-MWMZ7FFU5VJK's two missing members, install the
  release on the adopter machine and run the pilot there.
- **CH-MWR94V1L9GK4**: when can a quiet window (Morse and drains paused) be held for the Brotli upgrade, planned
  with RS-MWR94VEEHS5L's ICU change?
- **NF-MVX0V9MXZ89H**: which of the library's 13 sources are in (three were added on 2026-11-26), and is the
  build's spend authorised on the map's writing machine?
- **RS-MWR94VEEHS5L**: when can the quiet windows its last criterion needs be held?
- **RS-MWU26VSLVDHS**: the live Ghostty 1.4 run at the machine, which three EN-MWU26 tasks wait on.
- **T-MW01MNX6XX1B**: trial a merge queue at all, given #1155 and that it excludes the lander?
- **T-MW0M9CJ9YSMX**: once EN-MW3FCC6X1U3C lands, which 50 tasks form the study's cohort? Enrolling freezes a
  write-once assignment.
- **T-MWBO8P55M6AP**: return landing to the lander and keep it running, or decline?
- **T-MVUDZLMXLPOP**: Claude Code's Markdown cannot render the agreed carrier; wait for a fix, pick another
  carrier, or close the Claude half?
- **T-MWM592452M7Z** and **T-MWMGMZT4GYLI**: the live runs in a real Ghostty window.
- **T-MWWVV68MWYOZ**: close on the negative result, or keep it open for a new candidate?
- **T-MWMZ7FFU5VJK**: may the bounded-workspace qualification's paid native probes run, once its member is minted?
- **T-MVX0S2Z3WX97**: narrow it to the OpenRouter read and Mirror's store, or close it?
- **T-MWB5SNJOIDUO**, **T-MW3FTIYHY4LE**, **BF-MWEUHNVO3AVF**, **BF-MWIM25ZUHNBS**, **T-MW2BQAE134OL**,
  **T-MWD9GKITRZ32** and **T-MVWYZZWNE2GZ**: close or keep, as above.
- **BF-MVRNPP1RHPUT** (BLOCKED): does CI run 45301839949 (a SIGABRT and a glibc `malloc` assertion in a sibling
  test, on Ubuntu) meet the block's condition? If it does, the task moves to TODO.
- **EN-MWK1WR8E289O** (DEFERRED): its trigger looks mostly met on this machine's records; move it to TODO?
- **T-MVVZKNIS2F01** (IN_REVIEW): accept the external evidence as closing its pending gates?
- **T-MVWC3LDYS546** (DEFERRED): the study that would have used its repairs is parked; re-point it at the library
  or decline it?
- **T-MVWG0O2H80PW** and **T-MVWH9ZD52U86** (DEFERRED): each waits for a CI-red failure in code CI does not run, a
  condition that cannot be met; take them up, or leave them deferred?
- **BF-MWEN52QGNT8O**: keep, or WONTFIX on the drain's evidence?

### A step only the operator can take, inside agent work

An agent can do the rest of each of these; the task says where it stops.

- **BF-MW3DJISP8OAW**, **BF-MW3DJJ51O5FS**, **BF-MW3DJJAYOZQ9**, **BF-MW3DJJNCI3M5**, **BF-MW3FI0Z4GTSO**,
  **T-MW3FISJT0JGS** and **T-MW3FIT16GT1W**: the operator reviews each pull request personally before it merges.
  The worker gets its checks green and routes the task to the operator instead of merging.
- **T-MVUWA6LTM8DF**: its second criterion repeats a live qualification in a real Ghostty window with Automation
  permission.
- **EN-MW1GTUWDR4DW**: it changes the standing grant's mint terms (batches/STANDING-GRANT.md), which take the
  operator's words.
- **RS-MWKKIC90WN1V**: the support labels, the Jev key and approval for the paid held-out run. An agent prepares
  the cases and the offline replay, then routes it.
- **T-MW1QPL9D683J**: an attended Claude session with a browser, for its Claude Design step (the operator's
  decision of 2026-11-04). Waiving Claude Design, as one earlier handoff did, would make it unattended.
  T-MW1QPLDL0KH9 waits on it.
- **T-MW2B00DOWRNF**: it can run only where the private run folder of the D5 study is readable.
- **NF-MWLRX3HQYQ5Z**: one probe needs remote login switched on, which "no network or router changes" does not
  clearly cover; the task tells a worker to record it as not run.
- **T-MVVZKOB7KTH7** (DEFERRED): two of its criteria wait for the operator's disposition of the study.
- **CH-MV9F0FMXJBYP** (DEFERRED): if it is taken up, three things in it are out of date and need the operator's
  word first.

### Outside any task

- **The first Morse grant.** Morse is running, but no grant has been issued since the plan, so nothing has been
  launched. The ten tasks above are the wave the plan proposed.
- **The Router activation expires at 2026-11-30T22:04Z.** Renew it, and re-evidence the Reflection bound, before
  then.
- **`orbit update`**, once a version tag carries the fixes the run lands; the installed copy reports itself
  behind.
- Found while reviewing, not verified further: `orbit router gate show` reports three gates as gaps while the
  machine's activation record excepts them, which disagrees with docs/ROUTER.md.

## Method and limits

The procedure, the rubric and the routing rules are the plan's. Two arrangements were the operator's, on
2026-11-27. The review ran in an interactive session as the task's single agent, with read-only subagents
gathering evidence; their findings were checked against the code before they went into a task. And it edited a
task only while Morse could not launch it; because the first grant was never issued, that left only the ten tasks
above. One claim of the review's own was wrong and was corrected before commit: a note said BF-MWY9OKYAUTU5's
named tests did not exist, when #996 had added them a month earlier.

Each check was run directly, not through `orbit backlog lint --run-checks`, so that a check the time bound ended
is told apart from one that failed: the test runner exits 1 on the kill, which reads as a failure. Two such
results were caught. One, run again with no bound, passed; the other's check was replaced by a named test. The
tool now reports a timed-out check separately.

Not verified: whether each task's text matches every fact in the code at a later head; the review read each task
at the head named in its review note. Write sets are what the tasks declare, and overlaps between them were
named but not enforced: nothing in Orbit checks them at launch.
