# Unit brief: ordinary backlog work

Orbit's standard unit brief for a batch of ordinary backlog tasks (`chain.briefs.backlogUnit`). A plan whose
`briefs.unit` names this file gets no smoke run. Read it after the agent brief: that one says how a unit starts,
lands and hands over; this one says what the work in between is.

If `orbit yolo rules` prints rules, follow them; repository rules hold. In yolo, `ORBIT_SESSION_ROLE=scoping` keeps BRAINSTORM, MINT and /unblock questions; execution follows its ask rules, even for found-work mints. Codex asks in prose; headless cannot ask.

## What a unit is

The tasks in the unit's scope, usually one, done in order on one branch, landed through one pull request. A task is
done when every one of its acceptance criteria holds: local checks pass and the final PR head has green CI.

## How to do one

For each task in the unit's scope:

1. **Investigate before you change anything.** Read the task file whole (`<backlog cli> show <id>`). Read the code,
   tests and docs it touches, and how the parts it names are used today (search for callers). Read the git log of
   those files for why they are as they are. Note what the task assumes that turns out not to be true.
2. **Consult the design map, then decide the approach** before the first edit. After a bugfix's reproduction and
   root-cause hypothesis, or before writing another task's approach, run `printenv ORBIT_HOME` and `pwd` as separate commands
   to read the Orbit path and unit worktree. Then render the routed procedure with `ops/task_brief.mjs`:
   `<backlog cli> list --json | node "<absolute Orbit path>/ops/task_brief.mjs" <id> --design-map "<absolute unit worktree>"`.
   Replace the placeholders with literal values, including the configured backlog CLI and task id; keep paths quoted.
   Do not use shell variables or command substitutions as operands: a worktree-isolated session can refuse them.
   Keep the launch's `CHAIN_RUN_ID` and `CHAIN_UNIT`: the renderer reads the existing study enrolment, returns no
   consultation for control and excluded units, and returns treatment's frozen exposure. A refusal stops this
   step; never bypass it with a direct map read. Empty output means skip consultation; never invent a record.
   Outside a study, follow the rendered procedure: project decisions and incidents first (one or two queries on
   the files or area touched), then one expected-directive query per routed design domain. Read only fitting
   `applies_when` rows, at most two gets per domain and four in all. If nothing fits, record `none found` with the
   queries and stop without rephrasing. Put domains, queries and `applied`/`not applicable` code verdicts in the
   PR body's `## Design map`; docs consultation is optional, with `not applicable` the default.
   Write the approach in a few lines in the pull request description (draft it locally until the pull request
   opens), with this fixed shape: files to change; files not to change; tests to add;
   assumptions to verify with the command that verifies each. Where the task leaves a choice open, take the option
   that keeps the project's existing patterns and its rules (CLAUDE.md / AGENTS.md); write the choice and why down.
3. **Tests first** where the change has behaviour: a test that fails without the change. Each acceptance criterion
   with a `check` has its check passing at the end; one without a check is proved by a test you add, or by a short
   note in the pull request saying how you verified it.
   If your handover, Entry facts or launch prompt names the kind templates, use the task’s kind template for its criteria and tests.
   Commit the test before the implementation; run it at that commit and paste its failing output under the
   criterion in the pull request body. Start a new test file as a copy of the nearest existing one in tests/,
   using the fixture helper the kind template names.
4. **Implement** the smallest change that meets the criteria. Match the surrounding code: its naming, comment
   density and idiom. Update the docs the change makes wrong.
5. **Verify**: run `orbit test affected` as you work and once after the last change. From the repository root,
   run the listed files with `node --test <files>`; an empty list means no test run (never invoke bare
   `node --test`). Run targeted test files outside the slot. Run every non-suite criterion's check and the
   project's linters for the files you touched (`shellcheck -S warning <file>` for shell where used).
   The pull request's `ci-ok` run is the suite-green evidence: name its run id in the pull request body,
   with the final PR head SHA and result; keep suite-green pending until it passes.
   In the pull request body, keep a `## CI attempts` section: every ordinary pull-request run of this pull request, oldest first, one line each as `- run <id>, head <sha>, <success|failure>, <cause>`, the cause one of `first`, `fix round`, `flaky retry`, `flaky republication`, `main integration`, `conflict` or `evidence`. The CI evidence collector reads it, so a flake and a fix round are told apart.
   Do not run the project's
   full test command locally. Leave suite-green criterion commands unchanged and discharge them through CI.
   Stage new files before verification (`git add`): a new runtime file (under bin/, ops/, chain/, lib/, plugin/,
   claude/, codex/, zsh/ or .githooks/) needs a row in docs/REVIEW.md's inventory and an entry in
   tests/fixtures/review-coverage.json. Run `node --test tests/review-inventory.test.mjs` for a new runtime file:
   it checks only tracked files, so an untracked one passes locally and fails in CI.
6. **Mark each local criterion as it holds.** As soon as its check passes (or you have verified it another way),
   run `<backlog cli> ac <id> <AC-id>` in your worktree. Commit the mark with the work that met it.
   Never push or open a pull request just to record a mark.
   For CI evidence, leave the local suite-green mark unset and record the result in the pull request body;
   do not create an evidence-only commit or another CI publication just to set that mark. Branch closure is
   conditional on the final PR head's `ci-ok`; it becomes accepted on green CI and merge. A failed run leaves
   the proposed closure unaccepted: fix it within the retry limit or route the task. A backlog CLI without an
   `ac` command has no marks; the same CI gate applies.

When a task cannot be done as written (a wrong premise, a decision only the operator can make, a dependency that is
not really met), do not guess past it: leave it open and route it (agent brief, section 3), with what you found in
its body. Finish the other tasks of the unit.

## Traps

- A worktree-isolated Claude session can refuse computed operands (an environment variable or a `$(...)`
  substitution, as in `node "$ORBIT_HOME/ops/task_brief.mjs"` or `node --test $(orbit test affected)`) and
  inline `sh -c '...'` inside `$(...)`. These refusals come from Claude Code's isolation check;
  Orbit's SessionStart hook only supplies context. Before running a criterion check of these shapes, write the
  unchanged check to an ignored script file in the unit's worktree, then run it from the repository root with a
  literal path, for example `bash .orbit/scratch/ac-check.sh`. Say so in the pull request, recording both commands
  and outcomes. A guard's refusal still means stop and report it; never use a script to bypass a repository rule.
- A task file is changed only by closing it, routing it, marking a criterion done, or minting found work; do not
  rewrite a task's criteria to fit what you built.
- A change to the tooling the run itself uses (the backlog CLI, the chain engine, the briefs) reaches the next agent:
  the run keeps the plan it started with, but each agent is launched on the freshly pulled base and reads the briefs
  from there. Keep such a change backward compatible with the open tasks and the running plan (task ids, file
  format, commands the briefs name), and say in the cursor what changed. A plan puts such tasks last.

### Shared operational observations

Use `orbit backlog-state snapshot --json --task <id>` for orientation across linked worktrees. It reports the
observed base SHA and each source's verification time. Local progress and completed-but-unlanded work remain
separate from landed task state. A snapshot is not a lock: dependencies must be DONE on the actual launch-base
revision, and readiness and ownership checks must still read current authoritative sources before acting.
Checkout-scoped backlog commands continue to describe your checkout.
