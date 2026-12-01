# The project adapter

[Documentation index](README.md)

Some questions Orbit asks a project need code, not a config value: which backlog rows an agent may take, how its
CI and open pull requests stand, how its merge lock looks. A project answers them in one JavaScript module named
by `adapter` in its Orbit config (docs/CONFIG.md). Orbit imports it by path and uses whichever of these exports it
has; every one is optional, and Orbit has a generic default for each. The module is the project's: it may import
the project's own code and dependencies.

| Export | Called by | Signature | Orbit's default |
|---|---|---|---|
| `handOut` | the BACKLOG view (Ready lens, the dispatch guard), the chain pre-flight's DROP | `handOut(row, { statusOf, holds }) -> { free, reasons: [{ code, detail }] }` | `ops/hand_out.mjs`: open, not BLOCKED or DEFERRED, not the operator's, every dependency DONE, not in progress or review, nothing holds it |
| `loadBacklogRecords` | the chain pre-flight, Program status and the Router's launch ledger | `(main, backlogDir) -> [{ id, title?, status, owner, depends_on, kind?, points? }]`, every task, open and archived; the launch ledger joins `kind`, `points`, `type` and `origin` to each run | the YAML front matter of every `*.md` under the backlog folder (`chain/backlog_records.mjs`) |
| `staleRows` | the chain pre-flight's warnings | `(records) -> [{ id, pile }]` | none |
| `baseCiStatus` | the chain pre-flight's `base-red` block | `async ({ main, base, sh }) -> { status: "green" \| "pending" \| "red" \| "indeterminate", detail }` | green, "not checked"; a project on GitHub can re-export Orbit's judge, `export { baseCiStatus } from "<orbit>/chain/base-verdict.mjs"`, the rule the agent brief's gate runs (`orbit chain base-verdict`, docs/BATCH.md) |
| `openPrHolds` | the chain pre-flight | `async ({ main, sh, tasks: [{ id, status }] }) -> { error, holds: { id: [phrase] }, unknown: [id], locks: [{ kind, detail }] }`: which open PRs hold which plan tasks, which are unknown (an incomplete reading), and lock holders to warn of | no PR holds anything |
| `extractTaskIds` | the chain pre-flight (worktrees) | `(...names) -> [id]`: the task ids a branch or folder name carries | `<type code>-<12 letters or digits>` names (`t-…`, `bf-…`; the codes are `TYPES` in `ops/backlog_cli.mjs`), upper-cased |
| `readMergeLock` | the PROGRAMS tiles' lock badge | `(stateDir) -> lock \| null` | no lock |
| `mergeLockTakeoverReason` | the same | `(lock, nowMs, { isAlive }) -> null` while the lock is live, else why not | |
| `brainstormBrief` | SEEDLING (brainstorm) | `(ctx) -> string`: the session's brief; `ctx.defaultBrief` is Orbit's, to build on | Orbit's generic brief (`ops/brainstorm_brief.mjs`) |

`statusOf(id)` gives a dependency's status (archived records included); `holds` are phrases naming who else has
the row (`open PR #12 declares it`, `worktree <path>: 2 commits not on <base>`). A `handOut` reason code the
guard knows (`not_found`, `closed`, `blocked`, `deferred`, `unmet_dependencies`, `in_progress`, `in_review`,
`held`) refuses or continues dispatch as docs/OPS-MENU.md describes; any other code refuses the row with its detail.
The chain pre-flight drops a plan task `handOut` refuses, except one whose every reason is `unmet_dependencies` on
tasks planned for earlier units of the same plan, which it keeps with an `in-plan-dependency` WARN (docs/BATCH.md).

The optional `title` is the task's display name in Program status. The generic reader includes it when present;
custom record readers may supply it too. Existing adapters without titles remain valid and show the task ID.

The Router's routing ledger needs no adapter export and no `ledger` command in the project's backlog CLI, which is
optional (docs/CONFIG.md, "The backlog CLI contract"). When the CLI answers USAGE to `ledger`, Orbit derives the rows
from its own launch records (its headless run folders, drain attempts and the base branch's pull-request merges) and
joins each run's task through `loadBacklogRecords`; a reader that leaves out `kind` or `points` leaves those fields
null ([ROUTER.md](ROUTER.md#the-route-input), "The launch ledger").

Orbit's tests run its own code against a stand-in adapter (`tests/fixtures/merge-lock-adapter.mjs`); a project
should test its adapter against this table in its own CI.

## Seedling briefs

`brainstormBrief(ctx)` receives `ctx.defaultBrief` for either provider and for fresh or continued notes.
The default uses freestyle capture, intent clarification, split / research route, proportionate investigation,
decisions, qualification / mint and host handoff. It asks one consequential missing question, reuses answers
and scales depth to uncertainty; a small specified fix needs no full interview or web survey.
The agent displays the corpus/domain/question route before substantive research and maintains intent coverage
in a `seedling-intake` JSON block under Idea. The eight note sections and Project/Provider/Session/Launch/Backlog
worktree identity remain stable. The read-only `lib/seedling-intake.mjs --note <path>` checker reports coverage;
`--handoff` emits task Markdown only for ready, reviewed intent with critical unknowns resolved or explicit
prerequisites. Unknown research targets and not-applicable reasons are supported. Neither command proves model
compliance or semantic quality, and neither is an enforced mint gate.

The shared bug/defect playbook shows a correctable suspected-bug label, records actual/expected and expectation
source, reproduction, impact separately from urgency, evidence separately from hypotheses and verification
including not-run/unavailable. Correcting the label reuses answers and does not force bugfix kind or priority.
Neither automatic recognition nor explicit selection is a launch contract. Investigation remains bounded and
read-only; handoff retains provenance, related tasks and current/stale/unavailable references. Execution still
uses canonical kind templates and supplies failing-before/passing-after regression proof. See
[Seedling](OPS-MENU.md#seedling-brainstorm-a-read-only-sandbox-for-idea-sessions) for the full record and playbook.

To keep these defaults, return `ctx.defaultBrief` or build on it. To opt out of the changed default interview,
return a complete custom string from `brainstormBrief`; omitting the export keeps Orbit's default. The adapter
replaces prompt guidance, not launch identity, host landing or sandbox permissions. No new adapter export,
persisted launch mode or required operator form is introduced. Review custom briefs for the intent coverage and
handoff they promise; Orbit does not infer those guarantees from adapter text.

## A project's CI workflow

An adopting project owns its CI workflow and chooses the checks its product needs. Orbit supplies this adapter
interface and the `baseCiStatus` re-export, not a generated workflow or a remote runner. The default adapter result,
green with “not checked”, is not platform evidence. A project re-exporting Orbit's judge must implement its evidence
contract: `.github/workflows/test.yml`, the `tested-tree` artifact with schema `tested-tree/1`, and successful
executions named `test (ubuntu-latest, 1)` through `test (ubuntu-latest, 6)` and `test-macos` (on a main run, `test-macos-subset` also counts as macOS). Otherwise supply a project-specific
`baseCiStatus` implementation and test its failure and incomplete-evidence cases. See
[the reference workflow](../.github/workflows/test.yml), [the proof reader](../chain/base-verdict.mjs) and
[the base-verdict contract](BATCH.md).

The current reference workflow's job definitions are `scope`, `backlog`, `prescreen`, `test` (six
Ubuntu shards), `test-macos-subset`, `test-macos-full` and the required `ci-ok` aggregate. Their paths are:

| Change/event | Validation path |
|---|---|
| Ordinary pull request | The pre-screen runs, or the Ubuntu shards when selection falls open; no macOS job runs, so the run supplies no platform evidence ([BATCH.md](BATCH.md)). |
| Backlog-only pull request or main push, with reuse enabled | `backlog` runs backlog lint and the generality/secret scan; platform jobs are skipped. |
| Push whose exact commit already has a green `push` or `merge_group` run with the required jobs | `ci-ok`'s `reuse-verified` step records the proving run; no platform job runs. |
| Main merge with verified matching PR evidence | `ci-ok`'s `reuse-verified` step records proof; the Ubuntu shards are not repeated, and the Darwin subset runs. |
| Other non-backlog push to main or `land/**`, including missing or ambiguous proof | The Ubuntu shards and the Darwin subset run. |
| `merge_group` | The Ubuntu shards and the Darwin subset run, including for a group containing only backlog changes. |
| `schedule`, `workflow_dispatch` | The full macOS suite runs, unless the commit already has a green full run. |

`scope` classifies the path, and `ci-ok` rejects a failed scope, a failed selected job or an unexpected skip.
The workflow supports merge-group events; repository settings determine whether a queue is actually enabled.
The current reuse reader accepts a merge group's run only on its exact commit, so a queue's green run removes a
subsequent main run only when main receives that same commit.

Exact-SHA reuse comes first, and asks only for the green run on the commit itself. Otherwise reuse compares the PR's **recorded tested tree** with the landed tree, not merely the PR head. The proof includes
run identity, executing attempts, required platform jobs and the workflow blob. Missing, failed, cancelled,
in-progress, inconsistent or unreadable evidence cannot establish green through reuse. The reader additionally
permits a non-empty, exclusively `backlog/` diff from the tested tree, or from an ancestor that a green run on its own
exact commit proves, directly to the judged tip, provided both lint and scan succeed on that pinned tip. Scope itself requires an exact-SHA or exact-tree proof for `reuse-verified`.
The `ci.reuse` setting in `.orbit/config.json` is read from the judged revision: `false`, unreadable configuration
or malformed configuration disables reuse **and backlog skipping**. The workflow then runs the full matrix;
the reader needs the tip's own run. This safety switch does not waive platform checks.

Keep manual full suites inside `orbit load run --priority side -- npm test`. Program workers use their prescribed
program priority. The slot coordinates suites on one machine; it does not serialize every targeted check or other
heavy process. Preserve failed local attempts and record slot waits, hosted queue/setup/test time, audit time,
platform evidence and handoff delay separately. Hosted success does not satisfy a criterion explicitly requiring
a local suite.

The slot is opt-in: Orbit does not wrap a project's own git hooks or scripts. In those files, wrap a step that
holds gigabytes, such as a whole test suite or a type-check of the whole project, in
`orbit load run --priority side -- <command>`. It then queues with other wrapped heavy work from every checkout
for the same user on the machine; a project's own lock alone does not share Orbit's slot. The wait defaults to
30 minutes; set `--wait <minutes>` before `--` to change it, for example
`orbit load run --priority side --wait 60 -- npm test`. If the wait expires, it exits 3 with
`load run: wait expired`; the command never ran, so the hook or script must propagate that failure.
Leave targeted checks outside the slot on purpose: their short feedback loop should not queue behind a full
suite that takes 12 to 15 minutes. Direct commands and detached daemons still bypass the slot.

The [validation measurement](research/validation-after-optimisation.md) found a landed-configuration median of
729 seconds from run creation to `ci-ok`, with no observed full-suite PR below five minutes. Its latest ten accepted
implementation PRs, spanning configurations, required 17 publications (1.70 per PR); that is not a homogeneous
qualification sample. The decision is **insufficient evidence for release qualification**. The short qualification
program is explicitly deferred; local-suite removal remains blocked and self-hosting remains deferred. The final
critique supports closing the research with these limitations, not declaring the release gate passed.

[Acceptance evidence](BATCH.md#acceptance-evidence) records criterion results without running the full suite again.
Criterion failures are advisory records; a failure of the audit script itself fails its workflow step. A suite
marked “covered” identifies a hosted dependency, not a fresh local pass. Missing artifacts, empty records and
repeated records of the same task do not supply twenty distinct audited units.

`CI_RUNNER` wiring and a self-hosted box remain **proposed, optional infrastructure**, not current reference-workflow
features. No capacity purchase was selected by the measurement. Two repositories registered on one box do not add
CPU: a shared host needs a common heavy-job limit or separate capacity, plus measured queueing, recovery and
operating cost. Each adopting project must measure its own workload and retain its platform and acceptance gates;
Orbit's timings do not establish that project's speed or reliability.
