---
id: BF-MWLPZ9H1HE7F
title: A session owns the unheld worktree it starts in, and a launched yolo session never creates a second one
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: plugin/hooks/worktree-claim.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: plugin/hooks/worktree-isolation-guard.sh }
  outputs:
    - { kind: path, ref: tests/worktree-claim.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/rule-guard.test.mjs, ac: [AC3, AC4] }
    - { kind: path, ref: docs/PROVIDERS.md, ac: [AC5] }
    - { kind: path, ref: changelog.d/bf-mwlpz9h1he7f.md, ac: [AC5] }
  effects:
    writes:
      - plugin/hooks/worktree-claim.mjs
      - plugin/hooks/worktree-isolation-guard.sh
      - plugin/lib/rule-guard.mjs
      - plugin/hooks/rule-bypass-guard.mjs
      - plugin/lib/autonomy.mjs
      - tests/hooks/worktree-isolation-guard.test.sh
      - tests/worktree-claim.test.mjs
      - tests/rule-guard.test.mjs
      - docs/PROVIDERS.md
      - docs/superpowers/specs/2026-10-06-yolo-mode-design.md
      - changelog.d/bf-mwlpz9h1he7f.md
      - backlog/bf-mwlpz9h1he7f.md
    changes: [plugin-hook]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: high
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A Claude session that starts with its cwd inside a linked worktree nobody holds (no lock, or a launch reservation older than 10 minutes) owns it: the claim hook at SessionStart locks it `orbit:session=<id>@<pid>`, in yolo and outside it, and in yolo the rule guard then allows that session's first Edit and `git commit` there. Nothing else is claimed: the main checkout, a foreign lock, a transfer lock, a live session's lock and an older lock without a pid stay as they are, and of two sessions that start in one unheld worktree only one gets the lock while the other is refused as in another session's worktree. tests/worktree-claim.test.mjs proves it in the test 'SessionStart claims an unheld worktree the session starts in', which fails on the code before the fix."
    check:
      command: "grep -q 'SessionStart claims an unheld worktree the session starts in' tests/worktree-claim.test.mjs && node --test --test-name-pattern='SessionStart claims an unheld worktree the session starts in' tests/worktree-claim.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "At SessionStart in an unheld linked worktree, plugin/hooks/worktree-isolation-guard.sh prints the 'works in its own worktree ... Work here.' line, whichever of it and the claim hook runs first, and no longer the launch notice that tells the session to create its own worktree with EnterWorktree. A worktree another live session holds, or one under a foreign lock, keeps today's launch notice. tests/worktree-claim.test.mjs proves it in the test 'SessionStart in an unheld worktree is told to work here, not to create another', which fails on the code before the fix."
    check:
      command: "grep -q 'SessionStart in an unheld worktree is told to work here, not to create another' tests/worktree-claim.test.mjs && node --test --test-name-pattern='is told to work here, not to create another' tests/worktree-claim.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "The backstop for a start claim that did not happen: in a yolo repository, when the rule guard refuses a write (Edit, Write, or a committing git command) inside the worktree the session itself started in because that worktree is still unlocked, the message says the session does not own the worktree it was launched in, says not to create another worktree or branch, and says to stop and route the task to the operator. It does not contain `(EnterWorktree)`. The refusal for any other unlocked worktree, and for the main checkout, keeps today's text. tests/rule-guard.test.mjs proves it in the test 'yolo: a refusal in the session's own start worktree says stop, not EnterWorktree', which fails on the code before the fix."
    check:
      command: "grep -q \"yolo: a refusal in the session's own start worktree says stop, not EnterWorktree\" tests/rule-guard.test.mjs && node --test --test-name-pattern='own start worktree says stop, not EnterWorktree' tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: regression-test
    text: "In a yolo repository, `EnterWorktree` with `name` (create) from a session that started inside a linked worktree is refused by the rule guard, whether that worktree is the session's own, reserved or unlocked, with a message that says a session launched in a worktree does not create another and routes to the operator. `EnterWorktree` by name from a session that started in the main checkout is still allowed, `EnterWorktree` with `path` is judged as today, and nothing changes outside yolo. tests/rule-guard.test.mjs proves the refusal and the three unchanged cases in the test 'yolo: a session started in a linked worktree may not create another by name', which fails on the code before the fix."
    check:
      command: "grep -q 'yolo: a session started in a linked worktree may not create another by name' tests/rule-guard.test.mjs && node --test --test-name-pattern='may not create another by name' tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: regression-test
    text: "The new rule is written down. docs/PROVIDERS.md says, in the words 'claims the worktree it starts in', that a Claude session claims the worktree it starts in when nobody holds it, so a launcher outside Orbit's shell wrappers needs only to start the agent with its cwd in the worktree, and that Codex and Mirror run no hooks and still need a launcher's lock. The ownership table in docs/superpowers/specs/2026-10-06-yolo-mode-design.md section 2 gains the row. Rule 7 of the yolo rules (plugin/lib/autonomy.mjs) reads 'the one you were launched in' and says a session launched in a worktree does not create another. changelog.d/bf-mwlpz9h1he7f.md has one bullet saying what changes at the next `orbit update`."
    check:
      command: "test -f changelog.d/bf-mwlpz9h1he7f.md && grep -q 'claims the worktree it starts in' docs/PROVIDERS.md && grep -q 'the one you were launched in' plugin/lib/autonomy.mjs"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a20322-3da0-7172-a6ee-4d764ee9ab59, usage: { input: 99591, cache_read: 1890048, output: 13022 }, context_pct: 46.3 }
---

A yolo session that a launcher outside Orbit starts in a worktree is refused every write there, and Orbit's own
words then steer it into making a second worktree and branch its launcher never sees. Make starting in a worktree
nobody holds enough to own it, and stop a launched session from forking.

## What happened (2026-11-18, an adopted project in yolo)

The project's dispatcher (a Node script) cut a linked worktree and ran `claude -p` in it with `spawnSync`. It did not
reserve the worktree, because only Orbit's own launchers do. Six sessions over three tasks all met the same refusal
at their first write:

    BLOCKED: <worktree> is a worktree no session owns: in yolo, work only in one you created (EnterWorktree)

Each then called `EnterWorktree`. What followed depended on the shell's current directory:

| Session | cwd at `EnterWorktree(path)` | Result |
|---|---|---|
| task 1, attempts 1 to 3 | worktree root | Claude Code refused ("is the current working directory"); lane gave up, no fix |
| task 2 | a subdirectory | entered; the claim hook locked it; edits worked |
| task 3, attempt 1 | worktree root | refused; then `EnterWorktree(name)` created a second worktree and branch, and the whole fix was committed there |
| task 3, attempt 2 | a subdirectory | entered and claimed; the fix was written a second time |

The dispatcher graded its own untouched worktree, so task 3's first fix was thrown away and paid for twice. This
is not a regression: the refusal rule and the claim hook predate the incident, and the same refusal appeared before
and after that day's `orbit update`.

## It kept happening (2026-11-18 to 2026-11-21)

**Reported downstream (2026-11-21).** An agent in the same project sent a handoff, which this section records but
does not re-read. Its transcripts are on another machine. The refusal above met the project's dispatch lanes,
worktrees `<main>/.claude/worktrees/dispatch-t-<id>` started as `claude -p` (entrypoint `sdk-cli`), on four tasks:
three on 2026-11-18 (one first attempt stopped and left no files; one task had three sessions, one of which never
entered its worktree) and one on 2026-11-20. That last one was session `62a81928-0543-4d29-9908-3483ad2830a0`,
started 04:19:49Z. Its brief carried a relaunch note saying the worktree had "no git worktree lock (no orbit:launch
reservation, no session lock)" and that attempt 1 committed nothing. Counting transcripts with the refusal by file
date gave 7 on 11-18, 1 on 11-19, 4 on 11-20 and 1 on 11-21, some of them not dispatch lanes. Lanes that recovered
called `EnterWorktree` with `path` set to their own worktree, got "Entered worktree at ..." with no approval prompt,
and the same edit then worked. That project has since told its lanes to do this once when the first edit is refused.

The handoff assumed Orbit's launcher reserves the worktree (`_wt_take` and `_wt_reserve` in ops/agents.zsh write
`orbit:launch=<ms>`), the claim hook turns that into `orbit:session=<id>@<pid>` at SessionStart, and a reservation
older than `LAUNCH_WINDOW_MS` (10 minutes, plugin/lib/worktree-owner.mjs) reads as stale. It offered three untested
causes:
1. A relaunch into an existing worktree did not reserve it again.
2. The session started more than 10 minutes after the reservation.
3. The SessionStart claim lost a race, or the machine lacked ce9acb45 (T-MWER8SVF7PY4, atomic lock hand-over).

**Refuted (2026-11-21, read in the code).** None of the three applies, because no Orbit launcher runs on that path.
The project's own dispatcher, as it stands on its integration branch (last changed 2026-11-19), does three things:
- names the worktree `.claude/worktrees/dispatch-<task id, lowercased>`;
- creates it with a wrapper that only runs `git worktree add` and installs dependencies;
- runs `claude -p --permission-mode acceptEdits` there through `spawnSync`.

Neither file writes a worktree lock. Orbit never names a worktree `dispatch-<id>` (searched ops/, plugin/, bin/ and
lib/), and `_wt_take` is called only from Orbit's own launch paths in ops/agents.zsh. So these worktrees are never
locked:
- The claim hook leaves an unlocked worktree alone (root cause 1 below), and `place()` refuses the first write
  (root cause 3).
- Causes 2 and 3 both need a launch lock that existed; cause 1 needs a launcher that reserves in the first place.
- The relaunch note's finding (no reservation, no session lock) is what this predicts.
- ce9acb45 (first in tag 2026.11.18-1) is beside the point.

These are the incident in "What happened", still recurring because this task has not landed.

**What it means for this task.**
- Scope is unchanged. Start-claims (AC1) fixes these lanes with no change to that dispatcher.
- The downstream fallback (call `EnterWorktree` on your own path when refused) disagrees with AC3's backstop text
  (stop and route, no `EnterWorktree`). After this lands the claim happens at SessionStart, so the refusal should
  not fire for those lanes. The pull request says, as an adopter note, that the project can drop its fallback once
  `orbit update` reaches it, and that its lanes otherwise get conflicting advice if the backstop fires.
- Orbit's own brief needs no fallback. "Already isolated: do not call EnterWorktree" in ops/task_brief.mjs line 55
  is only given to a session that an Orbit launcher started, which has reserved the worktree. With start-claims a
  stale reservation is claimed too.

## Root cause (read in the code)

1. plugin/hooks/worktree-claim.mjs (lines 41 to 44) claims the start worktree at SessionStart only when it carries
   a launch reservation or a claimable session lock: `kind === "launch" || (kind === "session" && standing(...) ===
   "own")`. An unlocked one is left alone on purpose, and tests/worktree-claim.test.mjs pins that ("an unlocked
   worktree is not claimed at SessionStart"). So ownership depends on a step every launcher must know to perform.
2. That rule is inconsistent. A session starting in a worktree whose last owner has ended already claims it. One
   that was never locked is no riskier, and `claim()` in plugin/lib/worktree-owner.mjs already accepts `unlocked`
   and decides inside the transition lock, so two starters cannot both win.
3. `place()` in plugin/lib/rule-guard.mjs (line 195) refuses a yolo write in an `unlocked` worktree with text that
   names `EnterWorktree` as the route. For a session standing in that very worktree this reads as an instruction.
4. `judge()` in plugin/lib/rule-guard.mjs (line 388) looks at `EnterWorktree` only when it has `path`. The `name`
   form, which creates a worktree, is never judged.
5. plugin/hooks/worktree-isolation-guard.sh tells a session launched in a worktree it does not own to "create your
   own (EnterWorktree, or the project's own worktree script)": the same advice, one step earlier.

Hypothesis to confirm with the first failing test: a SessionStart with cwd in an unlocked linked worktree leaves it
unlocked, and in yolo `judge()` then returns the line-195 text for an Edit there and null for `EnterWorktree` with
`name`. If any of these is not so, investigate again before changing code.

## What to build

- **Start-claims.** In the claim hook's SessionStart branch, also claim when the start worktree's owner kind is
  `unlocked` (which includes a stale launch reservation). `claim()` needs no change. Reverse the pinned assertion in
  the existing successor test and update the hook's header comment.
- **Isolation guard.** Treat an unheld start worktree as the session's own, as it already treats a launch
  reservation, so its line agrees with the claim whichever hook runs first.
- **Backstop refusal.** When a write is still refused as `unlocked` inside the session's own start worktree (the
  claim hook never blocks, so it can fail silently), use the message AC3 describes. The hook input's `cwd` moves
  with the shell, so take the start worktree from `CLAUDE_PROJECT_DIR` (plugin/hooks/rule-bypass-guard.mjs line 14
  reads it as a fallback) or a record made at SessionStart; confirm which is stable under `claude -p` first.
- **No second worktree.** In yolo, refuse `EnterWorktree` with `name` from a session that started in a linked
  worktree. A session that started in the main checkout still creates its worktree this way.
- **Docs, rule 7 and the changelog fragment**, as AC5 says.

`standing()`, `owner()`, `reserve()` and the guard's decision for every other path are unchanged. Launch
reservations keep working: they still hold a worktree between its creation and the session's start.

What this gives up: in yolo, a session started in an unlocked worktree that a hookless agent or a person is using
now takes it, where today it is refused. Outside yolo that session can already write there. Say so in the pull
request.

## Decisions

Operator decision (2026-11-18): this task carries the guard fixes the operator named (the reworded refusal, refusing `EnterWorktree` by name from a session launched inside a worktree) and the SessionStart notice, as one task.

Operator decision (2026-11-18): start-claims. A Claude session owns the unheld worktree it starts in, with no step required of its launcher. This replaces an earlier answer the same day ("reservation only", with a public `orbit wt reserve` and `release`), after the operator asked for a first-principles look: where a session starts is chosen by its launcher and seen directly at SessionStart, the reserve-first protocol has caused repeated incidents (stuck and stale launch locks, double reservation), and agents that launch their own agents should not have to learn it. The raw `orbit wt reserve` and `release` commands are not published.

Operator decision (2026-11-18): hand-offs that start-claims cannot cover (a worktree a live parent session holds, and Codex and Mirror, which run no hooks) go to a second task, T-MWLQQKKD55W0, `orbit wt run`.

Agent decision (2026-11-18, yolo): the adopter's own changes (tell the agent in its brief not to create a worktree, detect a stray branch before grading) are left to that project's backlog. Why: Orbit names no project, and with this task landed that dispatcher needs no reservation step. Alternatives: add criteria here for the adopter's script (rejected: it is not in this repository and no check here could run against it); hold this task until the adopter changes (rejected: Orbit's change lands first, in a form that works with the project as it is).

Agent decision (2026-11-18, yolo): AC2, AC3 and AC5 were written by the minting agent. Why: the operator chose the design and scope, and yolo rule 3 has the agent write missing criteria. Alternatives: ask the operator for each criterion (rejected: they follow from the answers already given); fold all three into AC1 (rejected: each has its own test and can fail alone).

Agent decision (2026-11-21, yolo): the 2026-11-18 to 2026-11-21 dispatch-lane reports go into this task as evidence, criteria unchanged, and AC3's backstop text stays as the operator chose it. Why: the reports have the same launcher and cause as this task's incident, and start-claims already removes the refusal for them. Alternatives: mint a separate task for a "missing launch lock" (rejected: no Orbit launcher is on that path, so it would duplicate this one); change AC3 to recommend `EnterWorktree` on the session's own path, to match the downstream fallback (rejected: that reverses an operator decision, and with start-claims the backstop should seldom fire).

## Tests

Write each named test first and run it against the parent commit to see it fail.

- tests/worktree-claim.test.mjs, with `lanes()` and `hook()`: SessionStart in `l.free` and in a worktree locked
  `orbit:launch=<11 minutes ago>` (claimed); in the main checkout, under a foreign lock, an `orbit:transfer=` lock, a
  live session's lock and a pid-less lock (unchanged); two SessionStarts with different session ids in one unheld
  worktree (one lock; the other session's Edit is refused as another session's worktree). Then the end-to-end case
  beside 'AGENT.md one-shell start ...': with yolo on, the guard allows the first Edit after the claim. For AC2, run
  the isolation guard on the same fixtures, before and after the claim hook.
- tests/rule-guard.test.mjs, with `guard()` and its unlocked worktree `free`: a context whose start worktree is
  `free` and still unlocked (AC3: Edit, Write and `git commit`; an Edit in another unlocked worktree and in the main
  checkout keep today's text), and the `EnterWorktree` `name` cases (AC4: refused from the session's own, a reserved
  and an unlocked start worktree; allowed from the main checkout; `path` unchanged; all allowed with yolo off).

`shellcheck -S warning plugin/hooks/worktree-isolation-guard.sh` after editing it.

## Related

- T-MWLQQKKD55W0, `orbit wt run`, the hand-off command. Independent; either may land first.
- BF-MWAOLA0DDUFT edits the same refusal line and rule 7 for a finished subagent's worktree. Not a prerequisite;
  whichever lands second keeps the other's sentence.
- BF-MWEN52YWDK7D (removing a worktree the session unlocked) and T-MVZTP613F46M (releasing the session lock when
  the session ends) touch the same guard and lock. Independent.
- Open, not for this task: why Claude Code refuses `EnterWorktree(path)` only when the cwd is the worktree root.

## Reproduction and root-cause evidence (2026-11-22)

Hypothesis before the fix: SessionStart's eligibility check skips `unlocked`, although `claim()` already
arbitrates it atomically. The isolation notice assumes an external launcher cannot confer ownership, while
`place()` recommends EnterWorktree and `judge()` never checks its name form. The confirming observation is an
unlocked start tree after SessionStart, the old create-your-own notice, the old Edit refusal and an allowed
EnterWorktree(name); any successful claim or refused name form on the parent would refute this diagnosis.

With only the regression tests changed, ran:
`node --test --test-name-pattern='SessionStart claims an unheld|is told to work here|own start worktree says stop|may not create another by name' tests/worktree-claim.test.mjs tests/rule-guard.test.mjs`.
All five selected tests failed: both claim cases retained a null lock, isolation printed WORKTREE LAUNCH NOTICE,
the start-tree refusal contained `(EnterWorktree)`, and creation by name returned null. Located at the parent
`plugin/hooks/worktree-claim.mjs:43`, `plugin/hooks/worktree-isolation-guard.sh:62`,
`plugin/lib/rule-guard.mjs:195` and `plugin/lib/rule-guard.mjs:388`.

The [Claude hooks contract](https://code.claude.com/docs/en/hooks#reference-scripts-by-path) documents
CLAUDE_PROJECT_DIR as the starting project, unchanged by worktree entry or cd, whereas hook input cwd follows
the shell. This is the command-hook contract, including headless sessions; the tests exercise those independent
values through the real PreToolUse hook. No live downstream transcript or paid Claude launch was required.


Agent decision (2026-11-22, yolo): use CLAUDE_PROJECT_DIR for the guard's launch-tree identity and keep all lock transitions in claim(). Why: the documented hook environment is stable when cwd moves, and claim already serializes competing owners. Alternatives: store a new SessionStart registry (rejected: adds persistence and failure modes without new information); infer the launch tree from current cwd (rejected: changes after cd or EnterWorktree).

The fix adds unlocked to SessionStart eligibility, aligns the isolation notice before the lock exists, and
uses the launch-tree identity to specialize only its unlocked write refusal and EnterWorktree(name).
The existing ownership functions and path-form entry decisions are unchanged. The shell hook's executable
spec also changes its old unheld-tree assertions; its path is included in this task's effects.

## Validation and closure

The five original regressions failed against parent 1718a637c4471848e3bbe5306b873ecc6327cf94 before any runtime
change. AC1–AC5's exact check commands now exit 0, including real hook startup, stale reservations, a race
between two live parents, both isolation-hook orders, and launch-directory decisions after cwd moves.
Both edited Node test files pass together (65 tests). ShellCheck passes both edited shell files.
AC6 stays locally unset: closure is proposed conditional on the final PR head's required ci-ok and merge;
its run id, head and result are recorded in the PR body without an evidence-only commit.

Sibling search covered plugin hooks, the owner library, rule guard, shell launch paths and tests. The remaining
create-your-own launch notice applies to held/foreign trees and is deliberately retained by AC2. The common
claim helper already accepts unlocked trees under the transition lock. Codex/Mirror and live-parent handoffs
remain the existing T-MWLQQKKD55W0 scope. Found work BF-MWRSQZB0K6SP: Isolate brainstorm guard test
children from inherited color settings. Three unrelated affected tests fail because their child stderr
inherits the NO_COLOR/FORCE_COLOR conflict; all three pass with only NO_COLOR removed. Lesson: none.
