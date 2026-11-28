---
id: NF-MWYB9589QOU9
title: "Add orbit mint --from: land a finished task file with a local preflight"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [EN-MWYB7VFH1BHX]
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit mint --from <draft>` lands one draft in the project of the working directory, in a fixture project on the built-in backlog: it cuts `chore/mint-<slug>` from fresh `origin/<base>` with `cutMintWorktree` and no install, allocates the id with the backlog's `create`, stamps id, status, created and origin (the draft's own are ignored), replaces the draft's own-id placeholder, commits exactly one new file under the backlog folder through the project's git hooks (a fixture pre-commit hook proves it ran, and a failing one stops the landing), pushes the branch without force, opens the pull request through a stubbed gh, and removes the worktree while the branch stays. No prompt is shown."
    check:
      command: "test -f tests/mint-land.test.mjs && grep -q 'pre-commit' tests/mint-land.test.mjs && node --test tests/mint-land.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The checks run before any commit and have three outcomes. Must pass: the backlog's `lint`, `ready <id>` and each `backlog.preflight` entry, run in the mint worktree; a failure prints that check's output, pushes nothing and leaves no worktree and no branch. Shown, never blocking: the warnings of `lint --run-checks <id>`. Left to CI: a `deps: true` entry whose dependencies cannot be resolved, which is reported as left to CI and never as passed. `--check` runs the same checks, prints what would be pushed, and leaves nothing behind. plugin/lib/config.mjs accepts `backlog.preflight` as a list of `{ name, run, deps }` and refuses a malformed one."
    check:
      command: "test -f tests/mint-land.test.mjs && grep -q 'left to CI' tests/mint-land.test.mjs && grep -q 'preflight' tests/config.test.mjs && node --test tests/mint-land.test.mjs tests/config.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Landing follows the repository's grant, through one step shared with ops/seedling_land.mjs. Yolo off: the command stops at the open pull request, applies no label, and its last line says no merge was requested, under any `landing.authority`. Yolo on, required checks on the base: `--auto` with the repository's merge method. Yolo on, none: a merge only after every check passed. Yolo on, `landing.authority: lander`: the `ready-to-land` label and the pinned head, never a merge, for a seedling's landing too. The worktree is gone before any wait on checks begins."
    check:
      command: "test -f tests/mint-land.test.mjs && grep -q 'ready-to-land' tests/mint-land.test.mjs && grep -q 'ready-to-land' tests/seedling-land.test.mjs && node --test tests/mint-land.test.mjs tests/seedling-land.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The command keeps the rules the guard cannot hold it to, and a retry is safe. It refuses, before cutting anything, a project that is the installed copy of Orbit, one that is not on the built-in backlog, and a draft that would change anything but one new file under the backlog folder. Run again with the same draft it resumes its recorded attempt instead of cutting a second branch: after a push whose pull request failed to open, after a run killed at each step, and after a CI failure with a corrected draft (same id, a second commit, no force). Two runs at once on one draft do not both land. A pull request already merged is refused."
    check:
      command: "test -f tests/mint-land.test.mjs && grep -q 'installed copy' tests/mint-land.test.mjs && grep -q 'resume' tests/mint-land.test.mjs && node --test tests/mint-land.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "Orbit's own .orbit/config.json declares `backlog.preflight` with the doc-to-task integrity tests (`BACKLOG_INTEGRITY_TESTS` in chain/base-verdict.mjs, `deps: true`), and tests/ci-workflow.test.mjs fails when the backlog job in .github/workflows/test.yml runs a check that neither lint nor that list covers."
    check:
      command: "node -e \"const p=require('./.orbit/config.json').backlog.preflight; process.exit(Array.isArray(p)&&p.length?0:1)\" && grep -q 'backlog.preflight' tests/ci-workflow.test.mjs && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md documents `backlog.preflight` and, under 'The built-in backlog', `orbit mint --from` with `--check`, its three check outcomes and its retry; `orbit mint --help` (lib/operator-help.mjs) describes the same; changelog.d/nf-mwyb9589qou9.md says what the next `orbit update` adds. When a session should use it is DO-MWYB95HONJKK's to write."
    check:
      command: "grep -q 'orbit mint --from' docs/CONFIG.md && grep -q 'backlog.preflight' docs/CONFIG.md && grep -q 'orbit mint' lib/operator-help.mjs && test -f changelog.d/nf-mwyb9589qou9.md"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: docs/research/lean-mint-path.md }
    - { kind: path, ref: ops/backlog_mint.mjs }
    - { kind: path, ref: ops/seedling_land.mjs }
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: plugin/lib/installed.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: path, ref: bin/orbit }
    - { kind: path, ref: ops/backlog_cli.mjs, from: EN-MWYB7VFH1BHX }
  outputs:
    - { kind: path, ref: ops/mint_land.mjs, ac: [AC1, AC2, AC4] }
    - { kind: path, ref: lib/backlog-land.mjs, ac: [AC3] }
    - { kind: path, ref: ops/seedling_land.mjs, ac: [AC3] }
    - { kind: path, ref: bin/orbit, ac: [AC1] }
    - { kind: path, ref: plugin/lib/config.mjs, ac: [AC2] }
    - { kind: path, ref: tests/mint-land.test.mjs, ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: tests/seedling-land.test.mjs, ac: [AC3] }
    - { kind: path, ref: tests/config.test.mjs, ac: [AC2] }
    - { kind: path, ref: .orbit/config.json, ac: [AC5] }
    - { kind: path, ref: tests/ci-workflow.test.mjs, ac: [AC5] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC6] }
    - { kind: path, ref: lib/operator-help.mjs, ac: [AC6] }
    - { kind: path, ref: changelog.d/nf-mwyb9589qou9.md, ac: [AC6] }
  effects:
    writes: ["ops/mint_land.mjs", "lib/backlog-land.mjs", "ops/seedling_land.mjs", "bin/orbit", "plugin/lib/config.mjs", "tests/mint-land.test.mjs", "tests/seedling-land.test.mjs", "tests/config.test.mjs", "tests/ci-workflow.test.mjs", "tests/fixtures/review-coverage-extra/*.json", ".orbit/config.json", "docs/CONFIG.md", "lib/operator-help.mjs", "changelog.d/nf-mwyb9589qou9.md"]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: gpt-6-astra, harness: codex, session: 01a21c2e-8ed3-75e3-9b3f-9224904242ba, usage: { input: 167313, cache_read: 10724352, output: 50658 }, context_pct: 83.3 }
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence (it writes bin/orbit, plugin/lib/config.mjs and .orbit/config.json) and a complex task; it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

A session that has just diagnosed a problem can write the whole task. Today it must either hand the idea to Ops
MINT, where a second session spends a median of 14 minutes learning it again, or land the file by hand, which the
rule-bypass guard stops at the first write into a worktree the session does not own. This task builds the command
that lands a finished task file: the session writes a draft where it may already write and runs one command.

This is the first, smallest version: **one draft, the session's own repository, the built-in backlog.** Another
repository, another session's branch and several drafts are EN-MWYBQFJRRI8X.

Source: EN-MWYA6U6MHA3B. The design, its evidence and the reasons for each choice are in
docs/research/lean-mint-path.md: read its Decisions section first. Minted as found work by that task's session.

## What to build

`orbit mint --from <draft> [--check] [--json]`, a new command in bin/orbit that runs `ops/mint_land.mjs` from the
Orbit that is running it.

1. **Resolve the project** from the working directory (`loadProject`). Refuse the installed copy
   (plugin/lib/installed.mjs), a project that is not on the built-in backlog (`builtinBacklog`, as `prepare` in
   ops/seedling_land.mjs does: a custom CLI's contract has no write verbs), and a protected branch name.
2. **Cut the worktree** with `cutMintWorktree` (ops/backlog_mint.mjs), unlocked, in a state folder under the
   main checkout that git ignores, so Node resolves the main checkout's `node_modules` by walking up (measured in
   the research note). Where that folder is not ignored, use the project's worktrees root and leave `deps: true`
   checks to CI.
3. **Write the task.** A draft is an ordinary task file with no id. Allocate the id with `create`
   (ops/backlog_cli.mjs), keep the origin `originOf` stamps, take the rest from the draft, and replace a documented
   own-id placeholder in the whole file (the upper-case id, and the lower-case form file names use). This is no new
   capture contract: the draft's schema is the task file's, and lint judges it.
4. **Check** (AC2), from the mint worktree. On a failure remove the worktree and the branch and exit non-zero with
   the failing check's output. The draft is never touched.
5. **Commit, push, pull request.** Commit only the new file, by path. Never `--no-verify`, never `core.hooksPath`,
   never an `ORBIT_ALLOW_*` override, never a force push. Title `backlog: mint <ID>, <title>`. Remove the worktree
   as soon as the push succeeds; call `gh` with `--repo owner/name` from then on.
6. **Land** (AC3) through `lib/backlog-land.mjs`, extracted from `perform` in ops/seedling_land.mjs so both use one
   copy: the pull request found or opened once, the merge method read from the repository, `--auto` only where the
   base has required checks, a watched merge only after every check passed, and the `lander` case. Seedling's own
   behaviour (its consent prompt, title, note line, status file) does not change, except that under a lander it
   labels instead of merging.
7. **Record the attempt** (AC4) in the project's state folder, keyed by the draft, as `landingPaths` keys a
   seedling's: id, branch, pull request, state. A second run with the same draft reads it.

## Why no guard changes, and what that costs

plugin/lib/rule-guard.mjs judges a session's tool calls. `orbit mint …` is one Bash line whose first word is
neither `git` nor `gh pr merge`, so `judge` returns null, and the mint worktree stays unlocked so the guard keeps
refusing a hand edit of it. The command therefore goes around the guard by construction, and must hold itself to
what the guard would have asked: write only in a worktree it cut in the same run, only one new file under the
backlog folder, through the project's hooks, and land only under the conditions `judgeMerge` applies (its tests
are exported: `ghRequired`, `ghRulesRequired`, `ghChecks`, `ghMergeState`, `ghStrict`). Each of those is a test in
AC1, AC3 and AC4. Do not change the guard or the claim hook in this task.

## Edge cases

- The slug's branch exists and no attempt record names it: `cutMintWorktree` already picks `-2`, `-3`.
- The fetch of `origin/<base>` fails: stop before cutting.
- The yolo state is read with `autonomy` on the project's main checkout.
- `lint --run-checks` executes the draft's check commands in the worktree. It adds nothing a session could not
  already run, but say so in the help text.
- `backlog.preflight` commands run with the worktree as working directory and are the project's own config, never
  the draft's.
- The pull request body must pass `orbit design-map check-pr --format-only` where the project requires a record.
- Ops → NOT LANDED (ops/stranded_tasks.mjs) must list a task whose attempt stopped after its commit.

## Tests that prove it

tests/mint-land.test.mjs, over a temporary HOME, a fixture project with a bare `origin`, and a stubbed `gh` on PATH
that records its calls (the pattern tests/seedling-land.test.mjs uses). One test per sentence of the criteria
above, every yolo and `landing.authority` combination in AC3 included; assert on the origin's refs and the
recorded `gh` calls, not on printed text alone. For AC4 kill the run at each step (after the cut, after the commit,
after the push, after the pull request) and run again. A new test file needs its row in
tests/fixtures/review-coverage-extra/ (tests/review-inventory.test.mjs fails otherwise). No test contacts GitHub.

## Decisions carried from EN-MWYA6U6MHA3B

Operator decision (2026-11-27): Spike first: an RS task that settles the open questions and then mints the build tasks, rather than building the command now.

Operator decision (2026-11-27): Session's push grant is enough: outside yolo the lean command pushes and opens the pull request without a separate consent prompt, and merges only under yolo or a standing grant.

Agent decision (2026-11-27, yolo): the command is `orbit mint --from`, run by the installed Orbit, not a `land` verb of `orbit backlog`. Why: `orbit backlog` hands every argument to the project's own `backlog.cli` resolved from the current checkout, so a verb would be missing under a custom CLI, could not target another repository, and in Orbit's dev copy would run a branch's unmerged code to push and merge. Alternatives: `orbit backlog land <file>` (rejected: those three faults); a second mode of ops/seedling_land.mjs (rejected: it lands what a session already wrote into the worktree, and that write is what the guard refuses).

Agent decision (2026-11-27, yolo): the first version lands only where the repository is in yolo; outside it the command stops at the open pull request and applies no label. Why: no existing grant names a session's own mint (batches/STANDING-GRANT.md sets `authorisation.mint` to `none`), so "a standing grant" has nothing to bind to yet, and a `ready-to-land` label is a request to land like a merge is. Alternatives: read the standing grant as covering mints (rejected: it widens a grant beyond its text); add a mint grant key now (rejected: nobody has asked to merge mints outside yolo, and it can be added later without changing this command's contract).

Agent decision (2026-11-27, yolo): the mint worktree is cut unlocked and removed in the same run; no session owns it. Why: a session lock outlives its use until the session ends, and a foreign lock (a brainstorm's `orbit:brainstorm=`) would open the worktree to any session's hand edits. Alternatives: lock it to the calling session (rejected: `git worktree remove` then refuses until that session ends, and it cannot be done across repositories at all); a foreign lock (rejected: `place` does not refuse a foreign worktree).

Agent decision (2026-11-27, yolo): the first version takes one draft in the session's own repository on the built-in backlog. Why: two independent critiques of the design found that another repository carries a consent question, that a custom `backlog.cli` has no write verbs in its contract, and that eight points bundled five separable things. Alternatives: build `--repo`, `--pr` and several drafts at once (rejected: each needs its own evidence and tests, and the same-repository case is useful alone); support custom CLIs by skipping what they lack (rejected: without `new` and `lint` there is nothing left to run).

Agent decision (2026-11-27, yolo): use MINT-ID and mint-id as the draft's own-id placeholders and preserve allocation stamps across corrected retries. Why: the two literal forms work in both task prose and filenames without introducing a draft schema. Alternatives: require a YAML-only placeholder field (rejected: it cannot cover prose and check commands); replace every id-like string (rejected: it would rewrite references to other tasks).
