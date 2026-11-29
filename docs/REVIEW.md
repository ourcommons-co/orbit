# Orbit review

[Documentation index](README.md)

Scope: security, robustness, quality and test coverage of the tracked runtime and guard files.
The review treats committed project commands and adapters as executable configuration, as documented in
CONFIG.md. Shell argument data, task text and paths must not become executable code.

## Findings

Durable-plan foundation review: `lib/durable-plan.mjs` owns bounded schema validation and pure revision
transitions, with no execution policy. `lib/durable-plan-store.mjs` validates canonical Git identity and private
non-symlink storage, serializes compare-and-swap under an exclusive lock, and commits active state plus history
with one fsynced atomic rename. `ops/plan.mjs` is the bounded local CLI; mutations never call a provider or change
provider settings (the Codex capability verb only queries the local client). Tests in `tests/durable-plan-store.test.mjs` and `tests/durable-plan-cli.test.mjs` exercise
actual concurrent CLI writers, failed OS writes, hostile records, lifecycle, stable IDs and immutable routing
history. Same-user malicious file mutation and network filesystem durability are outside this trust boundary;
the store never confers execution authority. `tests/durable-plan-docs.test.mjs` pins the D3 and fallback contract.

PlanFence review: `lib/durable-plan-fence.mjs` is pure: it compares a citation with current inputs and refuses
tail-only, duplicated and silently pinned amendments, which only `ops/plan.mjs` asks for, so native capture stays
unfenced. `lib/durable-plan-lineage.mjs` reads task files and runs a fixed `git merge-base` with Git and Orbit
variables removed; an input it cannot read is null, and it never executes what it reads. A citation changes only on a
declared plan, so progress cannot clear a mismatch. `tests/durable-plan-fence.test.mjs` runs the real command on a
scratch repository under a temporary HOME.

Claude durable-plan adapter review: `plugin/hooks/durable-plan.mjs` is a never-blocking loader for
`lib/durable-plan-claude.mjs`, which writes only through the store's compare-and-swap. It records only successful
PostToolUse TaskCreate/TaskUpdate results from an attached session. Event ids make replays no-ops, native ids are
scoped to a session or the plan's own pinned list, and nothing is mapped by title. Restore goes only to a session
attached by a recorded continuity fact. The capsule is bounded and quotes step text as data. It reports routing intent
and receipts, and applies neither. The adapter writes no provider settings or environment. Tests
`tests/durable-plan-claude.test.mjs`, `tests/durable-plan-claude-restore.test.mjs` and
`tests/durable-plan-claude-capability.test.mjs` run the real hook as a child process.

### R1 — security, high — lib/adopt.mjs:46
Compiler and CLI availability checks interpolated environment values inside shell double quotes,
which still execute command substitutions. Deck paths were inserted into AppleScript string literals
without escaping. Use positional shell arguments and escape AppleScript literals in one replacement pass.
Status: fixed — `R1: quote lifecycle command lookups and Agent Deck paths`; `tests/adopt.test.mjs`, R1 regression.

### R2 — tests, medium — .github/workflows/test.yml:22
Hand-maintained shell lists omitted both shared shell libraries and zshrc. Discover scripts by extension
or shebang, run shellcheck and zsh syntax checks, and forbid unannotated Node shell execution. The shared
libraries now declare their shell for shellcheck. Missing local tools produce explicit skip messages.
Status: fixed — `R2: discover shell scripts and enforce static safety in CI`; `tests/static-safety.test.mjs` (all three checks).

### R3 — security, high — plugin/lib/installed.mjs:40; .githooks/pre-commit:7; .githooks/pre-push:5; install.sh:351
Lexical normalisation before symlink resolution let `link/../file` and dangling links hide installed
paths. Malformed hook input and failed installed-copy checks silently allowed changes. A fabricated
MERGE_HEAD bypassed main's commit guard; pushing to origin by URL bypassed its name check. Resolve path
components in filesystem order, refuse unreadable checks, remove the merge exception, and protect the
origin push URL too. Guard advice no longer echoes a possibly credential-bearing remote URL.
Status: fixed — `R3: close installed-copy and main guard bypasses`; `tests/installed-copy.test.mjs` (allow/refuse, malformed registry and symlink regressions); shellcheck on the changed guards and installer.

### R4 — security, high — plugin/lib/config.mjs:116; ops/backlog_cli.mjs:102; chain/run.mjs:160
Repository-relative config paths and backlog symlinks could escape the repository; run IDs `.` and `..`
could select the runs directory or its parent. Add a shared containment check, including symlink resolution,
and reject dot run IDs at the driver, readiness and start boundaries. Absolute worktree/ideas roots remain
supported; paths documented as repository-relative must stay inside that repository.
Status: fixed — `R4 R5: contain state paths and make shared writes atomic`; `tests/path-safety.test.mjs`, plus config, plan-check, run, ready and start suites.

### R5 — robustness, high — ops/backlog_cli.mjs:225; lib/orbit.mjs:27; lib/automode.mjs:47; plugin/lib/config.mjs:295
Task edits and registry writes could tear or lose concurrent updates; predictable temporary filenames
could follow planted symlinks. Three copies of the atomic-write helper had the same weakness. Use one
private sibling-temp implementation, exclusive task creation, locks around shared read/modify/write
operations, and refuse occupied archive destinations. Busy or abandoned locks report a diagnostic rather
than stealing a writer's lock. Chain mutations are serialised. Check-only operations create no locks.
Status: fixed — `R4 R5: contain state paths and make shared writes atomic`; `tests/state-safety.test.mjs` (planted links, occupied archive, contention, eight concurrent registry writers), install/adopt/backlog/run suites.

### R6 — robustness, high — lib/adopt.mjs:79,175
Malformed registered configs were replaced with empty objects, silently removing their auto-mode rules.
Update treated failed git reads as zero changes, continued after dependency/marketplace failures, and
`--check` fetched despite promising no writes. Validate every config before merging rules, propagate git
failures, stop the update on prerequisite failure, and use local remote-tracking refs in check mode.
Status: fixed — `R6: fail lifecycle operations on unreadable state`; `tests/adopt.test.mjs` malformed-config regression and `tests/installed-copy.test.mjs` unknown-upstream/check-only regression.

### R7 — security, high — ops/backlog_view.mjs:42; ops/backlog.zsh:86; ops/agents.zsh:900
Failed dependency queries looked like empty results, missing live-agent facts allowed dispatch, and an
unknown adapter refusal fell through to dispatch. Shell callers also defaulted failed guards to dispatch.
Require usable facts and successful queries, preserve all adapter refusals, and quote preview/cache paths.
Status: fixed — `R7: refuse dispatch when safety facts are unavailable`; `tests/ops-backlog.test.mjs` (16 tests, including failed queries and missing facts).

### R8 — security, high — ops/agents.zsh:638,694,727; ops/agent_holds.mjs:72
Cleanup ignored failed agent probes and git status, shared predictable cache/candidate filenames, and
swept other concurrent runs' trash. Propagate authoritative process/folder probe errors, keep worktrees
whose status cannot be read, use private temporary cache/candidate files and trash directories, and
remove only this run's trash. PR facts are refreshed per invocation to avoid cross-project cache reuse.
Status: fixed — `R8: stop cleanup on incomplete facts and isolate temporary state`; `tests/ops-tooling.test.mjs` and `tests/ops-tooling-agent-holds.test.mjs`, including failed probes/status regressions.

### R9 — robustness, high — plugin/scripts/memory-inbox-add.mjs:47; plugin/scripts/memory-swap.mjs:249; plugin/scripts/memory-row-validator.mjs:59
Competing stale-lock recoveries could displace a new live writer's lock. Unknown lock owners were
silently stolen. Swap approval checked only the date and inbox hash, allowing a different valid proposal
to replace the approved one. Serialise recovery/publication with a shared gate, refuse unknown/foreign
owners, hash every proposal component and live index, and recheck before swapping. Use atomic inbox
writes, contained memory paths, exclusive staged locks, and reject row delimiters/control characters.
Status: fixed — `R9: serialize memory locks and bind approval to proposal contents`; memory inbox/swap/lint suites, including concurrent writers, malformed owners and proposal-change regressions.

### R10 — robustness, high — chain/run.mjs:146,245; chain/backlog_records.mjs:13; chain/start.mjs:173; ops/ops_menu.zsh:427
Malformed interior run-log entries were silently discarded, failed process inspection claimed an agent
was dead, and malformed backlog front matter/dependency lists disappeared from readiness checks.
Reject damaged complete records, tolerate only an incomplete final append, treat unknown process state
as alive, and reject recursive backlog links and malformed YAML. Quote supervisor model/permission
arguments. PULL verifies its branch and git reads before merging. Existing command-text tests now expect
quoted arguments; shell behaviour for ordinary values is unchanged.
Status: fixed — `R10: reject incomplete chain facts and quote supervisor arguments`; `tests/review-chain.test.mjs`, run/ready/start suites, and Ops pull regression.

### R11 — security, high — install.sh:166,182,278; plugin/hooks/hooks.json:9; plugin/hooks/memory-index-guard.sh:63
Installer substitutions could turn checkout/home path characters into shell/TOML syntax; predictable
zshrc temporary files could follow symlinks and writes could tear. Render escaped literals using shared
atomic writes, preserving dotfile symlinks/modes. Quote plugin hook commands so paths with spaces run.
Use the hook payload cwd and shared filesystem-order resolver for memory edits; preserve spaces in worktree lock notices.
Status: fixed — `R11: escape generated configuration and resolve hook paths safely` and `R11: honor hook cwd for relative memory edits`; `tests/templates.test.mjs`, installer/installed-copy/hooks/memory-contract suites, including chained-link and link-before-parent regressions.

### R12 — security, high — plugin/hooks/orbit-session-log.py:64; codex/orbit-notify.sh:40; claude/statusline-throttled.sh:24
Session logs copied credential-bearing prompt excerpts with default permissions; concurrent writes had
no shared locking. Statusline session IDs could traverse a shared temporary cache. Both engines now use
one redactor before truncation and a private, locked append with symlink refusal. Statusline validates IDs,
uses a private home cache and exclusive temporary output. Redaction covers common token formats, labelled
credentials, bearer values and URL passwords; free-form secrets cannot be recognised universally.
Status: fixed — `R12: redact and serialize private session logs and contain status caches`; `tests/session-record.test.mjs` (both engines, eight concurrent writers, permissions, traversal), install suite and static shell checks.

### R13 — robustness, high — ops/project.mjs:26; chain/ready.mjs:71,138; chain/launch-agent.sh:110
Malformed adoption silently disabled adapter rules; failed worktree/status reads meant clean state. A
failed launch-log write released an unrecorded agent, allowing another launch. Distinguish absent adoption
from invalid configuration, refuse unreadable worktree facts, and terminate the held child before returning
failure when publication fails. Failed/hung dry runs return failure and malformed usage is unmeasurable.
Status: fixed — `R13: preserve project rules and refuse unrecorded agent launches`; `tests/review-chain.test.mjs`, `tests/run.test.mjs` failed-publication regression, ready/context suites.

### R14 — quality, medium — chain/run.mjs:412; ops/agents.zsh:727; ops/ops_menu.zsh:427; tests/static-safety.test.mjs:33
Long command handlers mixed plan overrides, candidate enumeration and checkout validation with actions.
Extract those operations into focused helpers, reuse the shared shell quoting function, and explicitly
annotate regex matches so the shell gate also catches namespace `.exec()` calls. Keep authoritative
folder holds when the compatibility probe misses an agent, and refuse to end a live process whose identity
cannot be read. Worktree tests now provide valid empty session/process fixtures instead of relying on
silently ignored probe failures. Shared atomic writes and memory logging removed duplicated implementations.
Status: fixed — `R14: separate reviewable operations and strengthen safety gates`; run/start/static-safety and Ops tooling/worktrees suites, including the missing-folder-probe regression.

### R15 — security, high — .githooks/pre-push:5; plugin/lib/config.mjs:32
Comparing push URLs literally still allowed origin through a local symlink, dot path, file URL or remote
alias. Canonicalise destinations, compare all origin push URLs, and refuse an unreadable comparison.
Validate branch names against git's forbidden ref shapes and leading options before commands consume them.
Status: fixed — `R15: canonicalize protected push destinations and validate branch refs`; `tests/push-target.test.mjs`, installed-copy and config suites (19 tests).

### R16 — tests, medium — plugin/hooks/orbit-session-log.py:1; codex/orbit-notify.sh:1; claude/statusline-throttled.sh:1; plugin/hooks/memory-index-lint.sh:1
Session logging and the statusline had no execution regression tests; the lint wrapper was checked only
as wiring. Add hermetic execution of both loggers, their shared helper, the cache and lint wrapper, plus
a fabricated merge-marker regression. Add a discovered-file inventory gate requiring a named test for
every runtime module. V8 coverage from the complete suite confirms every pre-existing Node runtime module
loads; new tests cover each new module. Coverage here means execution, not complete branch coverage.
Status: fixed — `R16: complete runtime coverage inventory and review record`; `tests/review-inventory.test.mjs`, `tests/session-record.test.mjs`, `tests/hooks.test.mjs`, `tests/installed-copy.test.mjs`; full-suite V8 module-load audit.

### R17 — robustness, high — plugin/scripts/handoff-save.mjs:47; plugin/hooks/handoff-load.mjs:21; ops/tokens.mjs:253; claude/statusline-throttled.sh:26
The concurrent feature branches added predictable temporary writes and an unlocked read/consume race
for handoffs. Token providers accumulated unbounded output and accepted nonnumeric usage. Rebase onto
those features, use shared atomic writes and a handoff lock, contain handoff paths, quote the new hook,
use exclusive rate-cache temporary files, bound provider output, and reject malformed usage. Handoff
instructions exclude credentials; stored handoffs start private. Trusted machine provider commands keep
their documented shell semantics. Rename the argv subprocess helper so it cannot mask a shell gate hit.
Status: fixed — `R17: harden newly landed handoff and token state`; handoff/tokens/static-safety/batch-brief suites (38 tests), including simultaneous consumption, symlink and output-limit regressions.

### R18 — security, high — ops/activity.mjs:64; ops/ops_menu.zsh:444; ops/agents.zsh:1095; ops/agent-deck.applescript:64
The concurrent UI changes added unprotected activity appends, predictable rotation writes and a deck
state write that followed symlinks. Activity output retained credential formats and ignored logger failure;
stranded resume ignored a failed live-agent probe. Serialize private log appends/rotation, redact common
credentials in stored output, propagate logger failures, replace deck state atomically through a private
directory, and refuse resume when live-agent facts cannot be established. Existing log records remain readable.
Status: fixed — `R18: protect activity state and refuse unverifiable resumes`; `tests/activity-safety.test.mjs`, `tests/agent-deck.test.mjs`, Ops UI and tooling suites, including failed probes, concurrent appends, symlinks and redaction.

### R19 — security, high — ops/brainstorm.mjs:280; ops/brainstorm_brief.mjs:61
The subsequently merged brainstorm edit guard normalised parent components before resolving symlinks,
allowing link-before-parent and dangling-link escapes. Its worktree backlog path also needed containment,
and generated CLI examples did not quote path metacharacters. Reuse the shared filesystem-order resolver,
refuse invalid resolution and directory enumeration, contain the worktree backlog, and quote command paths.
Status: fixed — `R19: contain brainstorm edits and quote task commands`; `tests/ops-brainstorm.test.mjs` (link-before-parent, dangling links and malformed cwd); `tests/brainstorm-brief.test.mjs` (executes the generated command with metacharacter paths).

### R20 — tests, low — tests/helpers/project.mjs:27; tests/operator-docs.test.mjs:24
Automatic Git maintenance after fixture commits raced the read-only diagnostics snapshot, removing a
maintenance lock between enumeration and stat. Disable automatic maintenance and GC in each temporary
fixture before its first commit; keep the snapshot strict so unexpected application writes still fail.
Status: fixed — `R20: keep fixture maintenance out of read-only snapshots`; `tests/operator-docs.test.mjs` and the complete suite (the observed disappearing-lock failure no longer occurs).

### R21 — tests, low — tests/ops-tokens.test.mjs:348; .github/workflows/test.yml:36
The token-pane benchmark used wall time while every test file competed for the CI runner. One macOS
run failed at 569 ms while the identical PR run passed. Keep correctness assertions in the complete suite,
report elapsed time, and enforce the unchanged 500 ms budget in a separate CI step with ORBIT_PERF_CHECK=1.
Status: fixed — `R21: isolate the token pane performance gate from suite contention`; `ORBIT_PERF_CHECK=1 node --test --test-name-pattern='building the pane' tests/ops-tokens.test.mjs`, plus the complete suite.

## Review method and boundaries

Read every tracked file listed below, including hook registrations, configuration templates and the
memory command. Traced config/task/git/environment values through child-process arguments, shell evals,
path resolution and write sites. Checked missing/malformed input, failed subprocesses, concurrency,
shared state and guard allow/refuse paths. Project-authored commands/adapters remain trusted executable
configuration; ordinary values are quoted data. Explicit operator guard overrides remain supported.

The hook framework and git hooks are workflow protection, not an operating-system sandbox against the
account owner disabling hooks. Session-start launch notices and memory lint are advisory. The memory
Bash guard retains its documented best-effort command matching; native filesystem-tool paths use canonical
resolution. Optional display/telemetry absence can remain nonfatal, while mutation prerequisites fail closed.
No live installation or real memory store was modified; lifecycle executions in tests use temporary homes,
fixture repositories and stubbed tools. Native GUI execution is outside the automated tests; Agent Deck's
rendered source and compiler interface are exercised with a stub compiler; native selector/state handlers
and compilation also run on supported systems without launching the application.

Compatibility changes are limited to recorded defects: paths documented as repository-relative can no
longer escape via parent segments or links; malformed guard/state inputs refuse; supervisor argument text
is quoted; failed probes no longer imply empty facts. Absolute configured worktree/idea roots and valid
current project configs remain supported. `update --check` uses local tracking refs, so it does not claim
those refs are fresh without a normal fetch. Locks abandoned by a crashed process require inspection.

The design-map addition (2026-10-14) was independently reviewed for malformed schema, path and code
mismatches, symlink rejection, deterministic hashing/splits, metadata preservation and generated-profile
loading. Review found dangling metadata links bypassing existsSync; lstat preflight and two regressions
now cover that case. Tests use scratch maps and temporary homes. Concurrent hostile filesystem changes
and the semantic quality of source material are outside those checks.

The design-map build pipeline (2026-10-14) received an independent whole-branch review of segmentation,
provider retries and cost accounting, pausing gates, deterministic clustering, source checks, publication and
model provenance. Five added regressions reproduce and fix the four findings: same-file cross-chapter citation
selection, malformed extraction metrics, invalid merge-cache acceptance, and caller-relative source overrides.
The focused design-map suite passes 47 tests using synthetic sources and stub executables, including a
cap/resume regression for decimal cost accumulation at an equal cap. Live provider
compatibility, corpus substance and throughput were not measured; no paid library intake was run.

Project-history intake (2026-10-23, NF-MV8S9J43MM98) received an independent review of source identity,
output containment, memory path resolution, typed evidence and refusal handling. Repository-bound PR caches,
containment across all worktrees and relative memory resolution were corrected with regression tests.
`ops/design_map_project.mjs` is covered by offline fixture repositories and stub providers in
`tests/design-map-project.test.mjs`; `plugin/lib/generality.mjs` preserves the scanner patterns and is covered
by `tests/scan.test.mjs` and the project intake tests. Semantic faithfulness remains a separate source audit.

Project-map refresh (2026-10-24, NF-MV8S9JXFTIHN): `ops/design_map_refresh.mjs` diffs a fresh snapshot against the
built source set by stable identity, distils only the new and changed sources, republishes through the existing
merge, embeds only the entries without a vector and promotes the staged source set last, so an interrupted run
leaves the served map unchanged. `tests/design-map-project.test.mjs` drives it through the CLI on a fixture
repository with a stub provider, a stub headroom gate and a stub embedding command: a second build adding only new
sources, a changed task replacing its units, the no-change skip, the headroom skip, the schedule preview on both
platforms and the program-end trigger. The scheduler it shares with Einstein (`installSchedule`) keeps Einstein's
schedule tests green unchanged.

Lint-rule intake (2026-10-24, NF-MV7VML6J6AQS) received an independent review of explicit enablement,
source citations, project-local output and unknown-rule isolation. Sixteen CLI fixture tests include regressions
for empty-map refresh, linked-worktree output, scoped EditorConfig values, unowned-code collisions,
configuration quotation handling, prototype-named rules, XML comments and dotted TOML keys. No project
configuration was executed and no paid provider or live map was used; defaults and inherited presets are
outside this explicit-declaration intake.

The runtime setup addition (2026-10-24) received an independent review of generated-file publication,
client inspection, runtime grants and CLI compatibility. Regression tests in `tests/design-map-setup.test.mjs`
cover metadata links into entries/external data, offline per-name Codex inspection, root/non-normalized
grants, prepared-provider identity and alternative models, and safe replacement of linked model assets.
The same fixtures run the actual confined MCP adapter against setup's generated manifest and vectors.

## Read inventory and module coverage

Every row was read. The test column names a test that imports or runs the module, directly or through its
caller. Declarative files are checked/rendered by their consumer's test. Original execution gaps were the
two session loggers, statusline wrapper and memory-lint hook (R12/R16); remaining original Node modules
already had execution through existing suites. New path/state/template/push helpers have dedicated tests.

`tests/fixtures/review-coverage.json` also maps CI inputs outside the runtime roots for `orbit test affected`.
R16 still requires every tracked runtime file to have a review row and a covering test; every map key must
name an existing tracked file and every value an existing test. Removed or untracked helpers fail the gate.
The extra map, the `*.json` files in `tests/fixtures/review-coverage-extra/`, names further tests that also read a
file, one test or a list per row, under the same key and value rules; `orbit test affected` selects them too. A
change adds its rows in a file of its own there, named for what they cover: a path two files name selects both
files' tests, so pull requests that add rows at once do not conflict. A row named twice in one file (which
`JSON.parse` would quietly cut to its last tests) fails `tests/review-inventory.test.mjs`. The extra map holds the
files the study claim checks run by `tests/operator-docs.test.mjs` read, and that test fails on a claim-checked
file that selects it from neither map. It also routes each doc or brief a suite test reads by path (`docs/**`,
`chain/briefs/**`, a top-level `*.md`) to that test, and `tests/review-inventory.test.mjs` fails on such a read
neither map routes: a quoted path, one relative to the test, or one joined from the repository root. It fails the
same way on a test that reads the repository's `.orbit/config.json`, or the file a key path it reads there names
(`chain.standingGrant.file`), when neither map routes that file to it. Fixtures name their own config, so for the
config only a path relative to the test, a join off a name the test binds to the repository root, or a bare
`read`/`readFileSync` of the path quoted whole counts as this repository's. It is apart
from the main map so an older `orbit test affected`, which reads one test per row, still parses the main map.

A change under the extra-map directory selects its readers (`tests/review-inventory.test.mjs`,
`tests/operator-docs.test.mjs`, `tests/ops-test-affected.test.mjs` and `tests/test-affected.test.mjs`) without a
self-row for each new map. Existing per-file reader rows stay for older installed readers; the directory rule
reaches the installed command after `orbit update`.

Every changed runtime path also selects `tests/static-safety.test.mjs`, including mapped edits and new files
without coverage rows. Static safety discovers sources independently of the maps; the reader rule reaches the
installed command after `orbit update`. Projects without that test select no missing guard.

A pull request's Linux gate is this selection, as the pre-screen in `.github/workflows/test.yml`: one Ubuntu runner,
bounded at 25 minutes, runs what `node ops/test_affected.mjs prescreen` lists, which is the selected files, every
changed test file and the floor, `PRESCREEN_FLOOR` in the same module. An unmapped runtime file, an absent or unreadable
map, a change to the workflow itself or a selection predicted over `PRESCREEN_BUDGET_MS` on the recorded times
(`tests/fixtures/ci-timings.json`) falls open to the full three-shard Linux matrix, never macOS, since a pull request runs no macOS at all. The full suite otherwise runs on the push to `main` and in a merge group: a pre-screen is not
tested-tree proof (`chain/base-verdict.mjs` requires the shards), so a defect selection misses goes red on the merge
commit, and a row added to the maps is the fix that keeps it from recurring. The replay in the options report for
T-MW3D1IG4VN7T puts that miss at 8.5% of red runs excluding macOS-only failures, about 2% real defects.
`tests/ci-prescreen.test.mjs` parses the workflow and runs its steps against scratch repositories.

The backlog path: a change whose every path is under `backlog/`, with no suite test naming a changed task file
(`isBacklogOnly` in `chain/base-verdict.mjs`, one rule for CI and the lander), runs backlog lint, the scan and the doc
integrity checks and no matrix. The scan reads only the changed files, using the same `scanText` policy as the full
scan: the base already passed, and scanner or denylist changes cannot take this path. `scope` carries its exact
classification list as JSON; the backlog step writes it to the file named by `ORBIT_SCAN_FILES` for
`tests/scan.test.mjs`. A missing, unreadable, invalid, empty or oversized list falls back to the full scan. Deleted
files are skipped; renames include both paths and scan the new one. A pre-existing hit on main is not reported on
this path; the push that introduced it and the next non-backlog pull request run the full scan. The suite,
pre-screen and `validateTip` in `chain/base-verdict.mjs` retain their whole-repository scans.
`scope` reads the change three ways: a pull request as its
head against its base, a push as `before` against the pushed commit, and a push that creates a `land/**` batch branch,
which has no `before`, as its tip against the merge base with the default branch. A diff that cannot be read, or a merge
base that cannot be found, runs the matrix. The lander applies the same rule to each ready pull request to build
backlog-only ones at once (docs/LAND.md, "Which batch"). `tests/ci-workflow.test.mjs` runs the scope step for each case.

A push does not repeat what already passed on its commit: exact-SHA reuse takes precedence over tree reuse. When an earlier `push` or
`merge_group` run on the very commit the push delivered, looked up by `head_sha`, succeeded with all six Ubuntu shards
really executed (and the Darwin subset too, where `MACOS_ON_LANDING` places it), `scope` marks the push proven by that
run and the shards do not run again. That is what makes a fast-forward landing free: the `land/**` run has already tested main's new commit. A
pull-request run never counts, since it tested its merge ref and not its `head_sha`, and a run that itself reused
proves nothing, since its shards were skipped. The base verdict alone, walking back from a tip whose push took the backlog
path, may read the same evidence for an ancestor (`sha-backlog`): the diff from that commit directly to the tip must be
backlog-only and pass the pinned checks (docs/BATCH.md). Only when no run proves the exact commit does tree reuse, the
slower and weaker path, get a turn: a pull-request run whose recorded tested tree equals the landed tree and whose
six Ubuntu shards really executed and succeeded, with the Darwin subset still run on the push where the placement runs it.
Since BF-MWTVSZRV9P0Q those shards are the whole of it only where the judged commit's own workflow places macOS on neither
pull requests nor landings (`MACOS_ON_PR` and `MACOS_ON_LANDING` both `'false'`); with `MACOS_ON_LANDING` `'true'` (as now) or any placement
that cannot be read, a pull request without `test-macos` cannot prove the push on Ubuntu alone, so the push runs its matrix and Darwin subset. A pre-screened pull request ran
no shards and proves nothing. The one judge is `judgeProof` in
`chain/base-verdict.mjs`, for `scope` and the base verdict alike; `ci.reuse` turns both off, an unreadable answer falls
back to the full matrix, and `ci-ok`'s `reuse-verified` step names the proving run in the job summary.
`tests/ci-reuse-sha.test.mjs` pins the order and each refusal.

macOS is checked after review on GitHub-hosted `macos-latest` runners, in two sizes: the Darwin subset runs on every landing tree (`MACOS_ON_LANDING: 'true'`), and the full suite runs on the schedule and on request. Pull requests stay Ubuntu-only (`MACOS_ON_PR: 'false'`). `tests/ci-macos-placement.test.mjs` pins both placements.

- **The Darwin subset**, job `test-macos-subset`, runs the files `tests/fixtures/darwin-tests.json` lists on every push
  to `main` and `land/**` and in a merge group when `MACOS_ON_LANDING` in `ci-ok`'s env is `'true'` (as now). A landing
  tree passes `ci-ok` on `scope`, the six Ubuntu shards, and `test-macos-subset`; the base verdict and exact-SHA reuse
  (`chain/base-verdict.mjs`, which reads the flag from the judged commit's own workflow) require both the Ubuntu shards
  and `test-macos-subset` (while older tips with `MACOS_ON_LANDING: 'false'` stay green on Ubuntu alone). To take the
  subset off landing trees, set `MACOS_ON_LANDING` to `'false'` and prefix `test-macos-subset.if` with `false && (...)`.
  The list holds what depends on Darwin (Seatbelt confinement, the AppleScript deck, BSD process tools, `install.sh`,
  the zsh layer) and the timing tests that have failed on macOS alone.
- **The full macOS suite**, job `test-macos-full`, runs sharded across three hosted `macos-latest` runners (`test-macos-full (1)` through `test-macos-full (3)` via `tests/helpers/ci-shard.mjs`, with the two isolated performance budgets on shard 1 only and a 30-minute per-shard timeout) on two cron slots, 03:17 and 15:17 UTC, and on request
  (`gh workflow run test.yml`, about 15 minutes to an answer). GitHub starts the cron slots late: 4 to 8.5 hours after the
  slot, with gaps of 9 to 16 hours between runs observed 2026-11-06 to 2026-11-10, so a Darwin defect on `main` waits that
  long for the schedule, or 15 minutes for a request. `scope` skips the suite when a full run on the same commit has
  already passed all three shards (or a legacy single `test-macos-full` job); to run it again on that commit, re-run that job. The base verdict reads no scheduled run, so a red one
  does not stop a unit. All three `test-macos-full` shards are the macOS evidence every version tag needs (`.github/workflows/version.yml`,
  `lib/versions.mjs`): `orbit update` never moves a machine to a commit the full suite has not passed, whatever the
  landing placement.

**How a file joins the list.** A scheduled or requested run that fails in a file outside the list is the signal: fix the
failure, and in the same pull request add the file to `tests/fixtures/darwin-tests.json` with its reason, one line, in
sorted order. A new test of Darwin-only behaviour joins when it is written. A file leaves when what made it sensitive is
gone; the job's fifteen-minute timeout is the bound, and the target is about three minutes. What a Darwin break costs to
find later, with the subset off: a red full run, a blocked tag, and a search among the landings since the last green full
run (about 8 to 25 at the November 2026 pace).

| CI input | Execution/behavior test |
|---|---|
| `.github/workflows/test.yml` | `tests/ci-workflow.test.mjs`, `tests/ci-prescreen.test.mjs`, `tests/ci-macos-placement.test.mjs` |
| `tests/fixtures/darwin-tests.json` | `tests/ci-macos-placement.test.mjs` |
| `tests/helpers/ci-shard.mjs` | `tests/ci-workflow.test.mjs` |
| `tests/helpers/ci-timings.mjs` | `tests/ci-workflow.test.mjs` |
| `tests/helpers/ci-timings-budget.mjs` | `tests/ci-timings-budget.test.mjs` |
| `tests/helpers/ci-evidence.mjs` | `tests/ci-evidence.test.mjs` |
| `tests/fixtures/ci-timings.json` | `tests/ci-workflow.test.mjs` |

The account plan fetcher was reviewed for credential handling, request boundaries and failure behaviour:
`ops/plan-limits.mjs` reads existing CLI credentials, uses fixed vendor URLs with redirects disabled, and keeps
raw tokens and response bodies out of caches and errors. Keychain arguments are passed without a shell; a
scratch HOME cannot access the real keychain. Timeouts, failed-attempt throttling and concurrent cache access
are covered by `tests/plan-limits.test.mjs` with injected credentials and fetch, without live account requests.
Its default transport is `lib/proxy-fetch.mjs` (below); the same file covers both endpoints behind a fake proxy.

The acceptance-evidence audit, `ops/acceptance_evidence.mjs`, was reviewed for what it executes and what it
claims. It runs only the criterion commands of task files the diff adds under the backlog archive, through
`sh -c` in the checkout, each in its own process group with a timeout that kills the group; task ids come from
file names matched against the task-file pattern and reach the backlog CLI as arguments, never through a shell.
A full-suite command is classified by a shell-aware tokenizer (quotes, lists, pipelines, redirections,
substitutions, subshells), never by substring, so the suite is never started inside the audit, and nothing the
audit did not execute is marked covered unless the step's suite evidence matches the checkout revision, names an
aggregate for its shard, and has each variable the criterion unsets unset in the environment. Criterion results
never change the exit code; only the audit's own failures do (exit 2), so a workflow step shows them.

The program browser, `ops/program_watch.mjs`, was reviewed for project selection, read-only queries and
path handling. It validates directory names as program ids before using them as selector keys, skips linked
directories, and reads status through `queryProgram` without its write option. Its caller quotes project and
state paths. `tests/ops-program-watch.test.mjs` exercises the CLI from another directory, corrupt and missing
state, traversal rejection, and unchanged program files after status queries; `tests/ops-tooling.test.mjs`
checks the browser wiring and the planning launch's single reservation through the real Claude wrapper.

| Read file | Execution or consumer test |
| --- | --- |
| `.githooks/pre-commit` | `tests/installed-copy.test.mjs` |
| `.githooks/pre-push` | `tests/installed-copy.test.mjs` |
| `bin/orbit` | `tests/install.test.mjs` |
| `chain/backlog_records.mjs` | `tests/review-chain.test.mjs` |
| `chain/base-verdict.mjs` | `tests/base-verdict.test.mjs` |
| `chain/batch_plan_brief.mjs` | `tests/batch-briefs.test.mjs` |
| `chain/briefs-report.mjs` | `tests/chain-turnaround.test.mjs` |
| `chain/ci-rounds.mjs` | `tests/chain-ci-rounds.test.mjs` — one PR's ciRounds reading; unavailable, incomplete or no green ci-ok reports both fields unknown |
| `chain/briefs/AGENT.md` | `tests/batch-briefs.test.mjs` |
| `chain/briefs/BACKLOG-UNIT.md` | `tests/batch-briefs.test.mjs` |
| `chain/briefs/PROGRAM.md` | `tests/program-boundary.test.mjs` |
| `chain/briefs/SUPERVISOR.md` | `tests/batch-briefs.test.mjs` |
| `chain/context-pct.mjs` | `tests/context-pct.test.mjs` |
| `chain/dry-agent.mjs` | `tests/run.test.mjs` |
| `chain/harnesses.mjs` | `tests/harnesses.test.mjs` |
| `chain/headroom.mjs` | `tests/headroom.test.mjs` |
| `chain/launch-agent.sh` | `tests/run.test.mjs` |
| `chain/launch.mjs` | `tests/program-dry-launch.test.mjs` |
| `chain/plan-check.mjs` | `tests/plan-check.test.mjs` |
| `chain/playbook.mjs` | `tests/playbook.test.mjs` |
| `chain/prices.json` | `tests/chain-usage.test.mjs` |
| `chain/messages.mjs` | `tests/run.test.mjs` |
| `chain/program-paths.mjs` | `tests/program-state.test.mjs` |
| `chain/transports/run-dir.mjs` | `tests/program-boundary.test.mjs` |
| `chain/program-check.mjs` | `tests/program-check.test.mjs` |
| `chain/program-events.mjs` | `tests/program-state.test.mjs` |
| `chain/program-model.mjs` | `tests/program-state.test.mjs` |
| `chain/program.mjs` | `tests/program-state.test.mjs` |
| `chain/ready.mjs` | `tests/ready.test.mjs` |
| `chain/run.mjs` | `tests/run.test.mjs` |
| `chain/run-state.mjs` | `tests/run.test.mjs`, `tests/update-safety.test.mjs`: shared log reader, supervisor identity and PID probe; update preserves live, restarted, uncertain and unreadable records while recognising real terminal events. Builtin-only dependencies preserve emergency rollback. |
| `chain/start.mjs` | `tests/start.test.mjs` |
| `chain/turnaround.mjs` | `tests/turnaround.test.mjs` |
| `chain/usage-limit.mjs` | `tests/run.test.mjs` |
| `chain/transcript.mjs` | `tests/transcript-lookup.test.mjs` |
| `chain/usage.mjs` | `tests/chain-usage.test.mjs` |
| `claude/settings.json` | `tests/install.test.mjs` |
| `claude/statusline-throttled.sh` | `tests/session-record.test.mjs` |
| `codex/config.toml` | `tests/install.test.mjs` |
| `codex/orbit-notify.sh` | `tests/session-record.test.mjs` |
| `install.sh` | `tests/install.test.mjs` |
| `lib/activation-entry.mjs` | `tests/update-safety.test.mjs` |
| `lib/update-gate.mjs` | `tests/update-safety.test.mjs` |
| `lib/update-transaction.mjs` | `tests/update-safety.test.mjs` |
| `ops/update.mjs` | `tests/update-safety.test.mjs` |
| `lib/adopt.mjs` | `tests/adopt.test.mjs` |
| `lib/automode.mjs` | `tests/install.test.mjs` |
| `lib/builtin-backlog.mjs` | `tests/adopt.test.mjs` |
| `lib/hygiene.mjs` | `tests/machine-hygiene.test.mjs`: every action line on darwin and linux with an injected runner (tmutil stand-in, real git), `--check`, `--no-hygiene`, a failing tmutil, a folder git would see; `tests/adopt.test.mjs` runs it through `orbit adopt` and `update` |
| `lib/check-timeout.mjs` | `tests/acceptance-timeout.test.mjs`: pure task-shaped budget validation, real audit/lint rejection before execution, effective evidence budgets and owned-child cleanup |
| `lib/codex-agents.mjs` | `tests/install.test.mjs` |
| `lib/design-map-brief.mjs` | `tests/design-map-brief.test.mjs` |
| `lib/design-map-routing.mjs` | `tests/design-map-brief.test.mjs` |
| `lib/design-map-search-row.mjs` | `tests/design-map.test.mjs` |
| `lib/ui-design.mjs` | `tests/ui-design-flow.test.mjs` — scope, preflight states for both providers, the handoff record and drift, the brief section, the smoke validator; no token read or printed |
| `chain/antigravity-agent.mjs` | `tests/antigravity-workers.test.mjs` exercises the real BATCH launcher with the qualified stream fixture, including native session publication, preflight refusals, the elapsed-time deadline and final priced or unknown usage. |
| `chain/antigravity.mjs` | `tests/antigravity-adapter.test.mjs` — prices an Antigravity run's stream usage at Google's list rates for the model the stream reports, null when usage or the price is unknown; `tests/dispatch-headless.test.mjs` settles a pinned dispatch's reservation with it |
| `lib/antigravity-adapter.mjs` | `tests/antigravity-adapter.test.mjs` — the native Antigravity boundary (NF-MWWRKC0OCHUR): exact argv, cwd and environment against a fixture `agy`, preflight refusals naming their fix (executable, version, key, endpoint and credential overrides, worker settings, the operator's own home by any path), stream-json outcomes over documented-shape fixtures (soft-denied and non-SUCCESS runs fail on exit 0, a missing result is unknown, usage normalised or unknown), bounded cancellation of the process group, and the worker home `orbit router provider-home --provider google` prepares; no model call |
| `lib/mirror-adapter.mjs` | `tests/mirror-adapter.test.mjs` — the native Mirror boundary (NF-MVOJ06M8FWHS): exact argv, cwd, stdin and environment against a fixture `mirror`, refusals before launch, exec outcomes, the CLI and agent stores in the release's schema with payloads its descriptors encoded, interactive resume and its mismatches, bounded cancellation of a SIGTERM-ignoring group; no model call. `tests/operator-docs.test.mjs` pairs docs/PROVIDERS.md with the module |
| `lib/is-main.mjs` | `tests/ops-stdin-siblings.test.mjs` |
| `lib/inbox.mjs`, `ops/inbox.mjs`, `plugin/hooks/inbox-delivery.mjs` | `tests/inbox.test.mjs` |
| `lib/morse/admission.mjs`, `lib/morse/attention.mjs`, `lib/morse/broker.mjs`, `lib/morse/capabilities.mjs`, `lib/morse/claude.mjs`, `lib/morse/client-version.mjs`, `lib/morse/codex-client.mjs`, `lib/morse/codex.mjs`, `lib/morse/contracts.mjs`, `lib/morse/grant.mjs`, `lib/morse/host.mjs`, `lib/morse/launch.mjs`, `lib/morse/probe.mjs`, `lib/morse/reasoning.mjs`, `lib/morse/reconcile.mjs`, `lib/morse/schedule.mjs`, `lib/morse/session.mjs`, `lib/morse/store.mjs`, `lib/morse/transfer.mjs`, `lib/morse/triage.mjs`, `lib/morse/wake.mjs`, `ops/morse.mjs`, `plugin/hooks/morse.mjs` | `tests/morse-broker.test.mjs`, `tests/morse-host.test.mjs`, `tests/morse-claude.test.mjs`, `tests/morse-codex.test.mjs`, `tests/morse-attention.test.mjs`, `tests/morse-admission.test.mjs`, `tests/morse-transfer.test.mjs`, `tests/morse-probe.test.mjs`, `tests/morse-capabilities.test.mjs` — Morse (docs/MORSE.md): the journal under restart, torn batches and compaction; one decision per question revision and the operator's override; triage never lowering a class; the grant and the host's checks around a fixture reasoning turn; the host settling uncertain actions, launching one task per tick and waking an exited app-server Codex session for its messages over the fixture app-server; the Claude hook and `orbit morse` as child processes; `tests/morse-launch.test.mjs` covers installed harness versions and qualification at launch, with bounded discovery and cache invalidation tested through the hook; `tests/morse-probe.test.mjs` covers `orbit morse probe` against a fixture client that replays each probe's session, and `tests/morse-capabilities.test.mjs` a qualification held to one client version; the Codex bridge against a fixture app-server; FOR YOU rows; the shared admission; transfers on a real repository; no model call |
| `lib/operator-help.mjs` | `tests/operator-help.test.mjs` |
| `lib/orbit.mjs` | `tests/install.test.mjs` |
| `lib/session-rollup.mjs` | `tests/session-rollup.test.mjs` |
| `lib/lane-outcomes.mjs` | `tests/lane-outcomes.test.mjs` — each lane verdict over hand-built state folders, with `probe` standing in for ps; `tests/ops-tooling.test.mjs` reads a real tab exit record through it |
| `lib/state-record.mjs` | `tests/drain-report-back.test.mjs` |
| `lib/status.mjs` | `tests/orbit-status.test.mjs` |
| `lib/templates.mjs` | `tests/templates.test.mjs` |
| `lib/yolo-report.mjs` | `tests/yolo-report.test.mjs` |
| `lib/versions.mjs` | `tests/orbit-versions.test.mjs` |
| `lib/yolo.mjs` | `tests/yolo.test.mjs` |
| `ops/acceptance_evidence.mjs` | `tests/acceptance-evidence.test.mjs`: the audit as a child process on a scratch project (pass, fail, timeout with group kill, coverage and every uncovered reason, near-matches, merge-ref revision, exit-2 failures) and the full-suite grammar as a pure module |
| `ops/activity.mjs` | `tests/activity-safety.test.mjs` |
| `ops/agent-deck.applescript` | `tests/adopt.test.mjs` |
| `ops/agent_labels.mjs` | `tests/ops-worktrees.test.mjs` |
| `ops/agent_holds.mjs` | `tests/ops-tooling-agent-holds.test.mjs` |
| `ops/agents.zsh` | `tests/ops-tooling.test.mjs` |
| `ops/backlog.zsh` | `tests/ops-backlog.test.mjs` |
| `ops/backlog_cli.mjs` | `tests/backlog-cli.test.mjs` |
| `ops/task_actuals.mjs` | `tests/backlog-cli.test.mjs` — exact caller/dispatch session identity, provider records, absent unknowns and telemetry failure closure |
| `ops/backlog_ledger.mjs` | `tests/backlog-cli.test.mjs` |
| `ops/backlog_ci_reconcile.mjs` | `tests/chain-ci-rounds.test.mjs` — recorded actuals against ciRounds evidence; mismatch exits 1, unavailable GitHub exits 2 with no write |
| `ops/backlog_ledger_ci.mjs` | `tests/backlog-cli.test.mjs` — opt-in bounded GitHub reads, shared PR evidence, incomplete history remains unknown |
| `ops/backlog_map.mjs` | `tests/backlog-map.test.mjs` |
| `ops/backlog_map_render.mjs` | `tests/backlog-map-render.test.mjs` |
| `ops/delivery_map.mjs` | `tests/delivery-map.test.mjs` — an initiative's members rendered on demand from backlog/ and archive/; unknown initiative exits 2, a missing member is named |
| `ops/backlog_mint.mjs` | `tests/backlog-cli.test.mjs` |
| `ops/backlog_mint_brief.mjs` | `tests/backlog-cli.test.mjs` |
| `lib/child-reason.mjs` | `tests/child-reason.test.mjs` — failed children retain a nonempty reason, bounded stdout and data suppression |
| `ops/backlog_refresh.mjs` | `tests/backlog-refresh.test.mjs` |
| `ops/backlog_view.mjs` | `tests/ops-backlog.test.mjs` |
| `ops/batch_claims.mjs` | `tests/ops-backlog.test.mjs` |
| `ops/brainstorm.mjs` | `tests/ops-brainstorm.test.mjs` |
| `ops/brainstorm_brief.mjs` | `tests/ops-brainstorm.test.mjs` |
| `ops/chain_watch.mjs` | `tests/ops-chain-watch.test.mjs` |
| `ops/change_probe.mjs` | `tests/ops-program-watch.test.mjs`, `tests/ops-chain-watch.test.mjs` |
| `ops/clean_view.mjs` | `tests/ops-tooling.test.mjs` |
| `ops/design_map.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_log.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_dedup.mjs` | `tests/design-map-dedup.test.mjs` |
| `ops/design_map_setup.mjs` | `tests/design-map-setup.test.mjs` |
| `ops/design_map_setup.py` | `tests/design-map-setup.test.mjs` |
| `ops/design_map_provider.mjs` | `tests/design-map-setup.test.mjs` |
| `ops/design_map_eval.mjs` | `tests/design-map-eval.test.mjs` |
| `ops/design_map_eval_queries.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_confined.mjs` | `tests/design-map-mcp.test.mjs` |
| `ops/design_map_mcp.mjs` | `tests/design-map-mcp.test.mjs` |
| `ops/design_map_library_sections.mjs` | `tests/design-map-library-sections.test.mjs` |
| `ops/design_map_sections.mjs` | `tests/design-map-mcp.test.mjs` |
| `ops/design_map_maps.mjs` | `tests/design-map-mcp.test.mjs` |
| `ops/design_map_build.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_lint.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_lint_config.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_assemble.mjs` | `tests/design-map-assemble.test.mjs` |
| `ops/design_map_segment.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_distill.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_execution.mjs` | `tests/design-map-project.test.mjs` |
| `ops/design_map_embed.py` | `tests/design-map.test.mjs` |
| `ops/design_map_embeddings.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_rerank.mjs` | `tests/design-map.test.mjs`, `tests/design-map-mcp.test.mjs` |
| `ops/design_map_jev.mjs` | `tests/design-map-jev-production.test.mjs` |
| `lib/gates/systemone-client.mjs` | `tests/gates-check.test.mjs` — the System One client over a local fake door, and the rerank through it: `tests/design-map-jev-production.test.mjs`, `tests/design-map-jev-proxy.test.mjs` |
| `lib/gates/check.mjs` | `tests/gates-check.test.mjs` — the known-answer check, the state record and the cooldown log |
| `lib/gates/registry.mjs` | `tests/gates-registry.test.mjs` — the five gates, one named test per rule, and each gate's fallback |
| `lib/gates/decide.mjs` | `tests/gates-registry.test.mjs` — the verdict, the mode from config, one ledger row per decision and a ledger that cannot be written |
| `ops/gates.mjs` | `tests/gates-check.test.mjs` — `orbit gates check` as a child process over a scratch project and a temporary HOME |
| `ops/design_map_rerank.py` | `tests/design-map.test.mjs` |
| `ops/design_map_resident.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_vectors.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_merge.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_repair.mjs` | `tests/design-map-repair.test.mjs` |
| `ops/design_map_study.mjs` | `tests/design-map-study.test.mjs` |
| `ops/design_map_rfc.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_project.mjs` | `tests/design-map-project.test.mjs` |
| `ops/design_map_refresh.mjs` | `tests/design-map-project.test.mjs` |
| `ops/design_map_sources.mjs` | `tests/design-map.test.mjs` |
| `ops/design_map_shorten.mjs` | `tests/design-map.test.mjs` |
| `ops/dispatch_headless.mjs` | `tests/dispatch-headless.test.mjs` |
| `ops/dispatch_tab.mjs` | `tests/lane-outcomes.test.mjs` (the record written), `tests/ops-tooling.test.mjs` (the tab wrapper writes it first in its exit path) |
| `ops/drain.mjs` | `tests/drain.test.mjs` — the drain loop as a child process over a scratch repository, with stubs on PATH for the dispatch, the load check and gh: launch order, the worker cap, resume, the single retry and the route; `tests/drain-stop.test.mjs` (STOP, limits, holds) `tests/drain-scope.test.mjs` (fold-in, the report's outcomes) and `tests/drain-prelaunch.test.mjs` (the pre-launch protocol, the plan each launch creates, a kill at each phase) |
| `ops/diagrams.mjs` | `tests/diagrams.test.mjs` — `orbit diagrams` over a temporary repository and a fake project command: exit 0, 1 and anything else as fresh, stale and could not be checked; the status, row, preview and appended log a check writes; the row's precedence; `open --print` refusing anything but an existing absolute `.html` path; `schedule --check` writing nothing; and the `diagrams` config key's validation |
| `ops/drain_routes.mjs` | `tests/drain-routes.test.mjs` — isolated backlog-only route publication from the fetched base, existing routes, absent failures, CLI refusals, push and PR failures, and worktree cleanup |
| `ops/drain_view.mjs` | `tests/drain-view.test.mjs` — Ops → DRAIN over hand-written drain records (each state's precedence, the open hold, progress, the row and FOR YOU level, the list, pane and live detail in plain text, the initiative picker) and over a real drain run by `ops/drain.mjs` in the drain fixture: `states.json` each tick, the report detail, the row file, and STOP from the view, which refuses an ended drain |
| `ops/land.mjs` | `tests/land-shadow.test.mjs` — the batch and lease decisions over rows in `gh pr list`'s shape, then `orbit land --shadow` as a child process on a scratch repository with a bare origin and a fake gh: order, conflicts handed back at the exact tip, moved heads, size and wait bounds, barriers, the record, the lock and the lease's compare-and-set, and nothing pushed but the lease. Reviewed: its only remote write in shadow is the lease ref, and an unreadable lease is never stolen. |
| `ops/land_cost.mjs` | `tests/land-cost.test.mjs` — read-only fixed GitHub API argument vectors, bounded run/attempt/page reads, skipped-job exclusion, independent retry accounting, missing-cost coverage, receipt validation and batch attribution. Reviewed: rounded wall-time estimates never become billed actuals; unavailable rates, incomplete execution and absent receipts remain unknown. |
| `ops/land_path.mjs` | `tests/land-path.test.mjs` — the red-batch and red-base decisions and the reading of a failed run's log over hand-built inputs, then `orbit land` under `landing.authority: lander` as a child process on a scratch repository with a bare origin, real reruns and a fake gh: the batch tip on `land/<id>`, the fast-forward, a moved base and a withdrawn pull request rebuilding with nothing landed, a crash at each step, eviction of a confirmed culprit only, holds, the second red, and the pre-push hook. Reviewed: the only write to the base is one plain push of a tested tip, and every unconfirmed red holds rather than evicts or lands. |
| `ops/mirror_progress.mjs` | `tests/mirror-progress.test.mjs` — the Beam (Mirror) tab's live activity: the adapter's reader over a scratch agent store, a step shown while the turn runs and exactly once, the last step kept at stop, the summary's totals, terminal escapes stripped, the waiting line, and an unreadable store or closed terminal never reaching the turn; `tests/mirror-dispatch.test.mjs` runs it through the real `_task_pick` |
| `ops/mirror_dispatch.mjs` | `tests/mirror-dispatch.test.mjs` — Beam (Mirror) dispatch (EN-MVOJ0ANQA7FO): the real `_task_pick`, `_mirror_run`, `_wt_resume` and `_wt_view_action` against a scratch adopted project, a fixture `mirror` reproducing exec's printed contract and its store row, stub `claude` and `codex` asserted never to run; setup refusals before anything is cut or reserved, a failed first turn releasing its reservation, a held worktree, status against reused and stale pids, the holds scan through the interpreter, resume of the exact recorded conversation with mismatch refusals and a deliberate fresh start, and the backlog CLI's closure recording `harness: mirror` actuals once from the agent store, with unreadable records left unknown |
| `ops/einstein.zsh` | `tests/ops-einstein.test.mjs` |
| `ops/einstein_qualify.mjs` | `tests/ops-einstein.test.mjs` |
| `ops/einstein_view.mjs` | `tests/ops-einstein.test.mjs` |
| `ops/einstein.mjs` | `tests/einstein.test.mjs` |
| `ops/einstein_brief.mjs` | `tests/einstein-brief.test.mjs` |
| `ops/einstein_pool.mjs` | `tests/einstein.test.mjs` |
| `ops/einstein_scan.mjs` | `tests/einstein-scan.test.mjs` |
| `ops/for_you.mjs` | `tests/for-you.test.mjs`: supplied snapshot aggregation, freshness, atomic publication and verified terminal joins |
| `ops/help_view.mjs` | `tests/ops-help.test.mjs`, `tests/operator-docs.test.mjs`: pure reviewed glossary, action coverage, lens rows, preview and narrow footer |
| `ops/help.zsh` | `tests/ops-help.test.mjs`: real nested picker, query-preserving switches, caller state restoration, plain path and no repository writes |
| `ops/fzf_style.sh` | `tests/ops-ui.test.mjs` |
| `ops/morse_mint.mjs` | `tests/morse-mint-proposal.test.mjs` — "an agent proposes a mint and only the operator decides it" (the command from an enrolled session, the bounds, one proposal per draft, class scope with the fixed options and operator authority, Morse refused) and "Mint it opens MINT prefilled and the task records where it came from" (the three choices through the reviewed answer picker with a stub tab opener, the draft file, nothing minted by the choice, the closed proposal, the proposer's message, the `via: morse` origin and a forged one refused). |
| `ops/pretype.mjs` | `tests/ops-ui.test.mjs` — "p pretypes the row command and runs nothing" and "p places the command on the prompt with print -z and runs nothing (zsh)": each listed row's command, a hostile ticket refused by the id pattern, `p` and its hint only where a row has one, `print -z` with nothing run, history and project unchanged. |
| `ops/copy.mjs` | `tests/ops-ui.test.mjs` — "y copies the row value and refuses a secret": the OSC 52 sequence captured from a pseudo-terminal, the 64 KB bound, control characters removed, nothing written to a file or pipe, the copy toast, the credential refusal, and BACKLOG's, FOR YOU's and MESSAGES' values. |
| `ops/fzf_click.sh`, `tests/helpers/fzf-click-pty.py` | `tests/ops-ui.test.mjs` — "a clicked hint does what its key does": real fzf over a pseudo-terminal (`tests/helpers/fzf-click-pty.py`: a small screen model finds the word, then an SGR press and release on its cell), footer hints and BACKLOG's lens bar (`ops_view.sh lens-at`). |
| `ops/hand_out.mjs` | `tests/ops-backlog.test.mjs` |
| `ops/kind-gaps.mjs` | `tests/backlog-cli.test.mjs` |
| `ops/keep_awake.mjs` | `tests/keep-awake.test.mjs`: private host/user state, authenticated detached child ownership, boot/process identity, concurrency and failure recovery without real power assertions |
| `ops/keep_awake_view.mjs` | `tests/ops-keep-awake.test.mjs`: pure bounded observed states, read-only HOME and explicit control preview |
| `ops/load.mjs` | `tests/ops-load.test.mjs` |
| `ops/load_forecast.mjs` | `tests/load-forecast.test.mjs` |
| `ops/load_state.mjs` | `tests/load-forecast.test.mjs` |
| `ops/macos_runner_check.mjs` | `tests/macos-runner-check.test.mjs`: the check as a child process over a stub PATH and a temporary HOME, each requirement failing alone and named on its own line, `--json`, an unreadable registry refusing, bad arguments |
| `ops/markdown_view.mjs` | `tests/ops-markdown.test.mjs` |
| `ops/open_file.mjs` | `tests/ops-open-file.test.mjs` |
| `ops/ops_menu.zsh` | `tests/ops-tooling.test.mjs` |
| `ops/ops_view.sh` | `tests/ops-ui.test.mjs` |
| `ops/menu_sections.mjs` | `tests/ops-menu-sections.test.mjs`, `tests/ops-ui.test.mjs`: pure grouping, opaque attention, snapshot navigation, activation guards and no repository writes |
| `ops/menu_state.mjs` | `tests/ops-ui.test.mjs`, `tests/ops-program-watch.test.mjs`: bounded startup, serialized publication and wrapping, Git ref invalidation and owner-exit cleanup |
| `ops/morse_sessions.mjs` | `tests/morse-sessions.test.mjs` exercises the operator sweep against fixture processes, missing worktrees and unavailable observations, including a second sweep over the same journal. |
| `ops/morse_row.mjs` | `tests/ops-morse.test.mjs`: the MORSE row's line as a pure function over a fixture journal (running, stopped or dead host, stage, grant and expiry, waiting questions), the actions' commands, and the publisher writing it beside the pane |
| `ops/menu_programs.mjs` | `tests/ops-tooling.test.mjs`, `tests/ops-chain-watch.test.mjs`, `tests/ops-program-watch.test.mjs`: shared read-only chain/program snapshots, live ages, waiting counts and publication acknowledgement |
| `ops/packs.mjs` | `tests/packs.test.mjs` |
| `lib/pack-delivery.mjs`, `ops/pack_delivery.mjs`, `plugin/hooks/pack-delivery.mjs` | `tests/hooks-packs.test.mjs` |
| `ops/plan-limits.mjs` | `tests/plan-limits.test.mjs` |
| `ops/plan_compile.mjs` | `tests/plan-compile.test.mjs` |
| `ops/plan_select.mjs`, `ops/plan_replay.mjs` | `tests/plan-select.test.mjs` |
| `ops/program_record.mjs` | `tests/ops-program-watch.test.mjs` |
| `ops/program_watch.mjs` | `tests/ops-program-watch.test.mjs` |
| `ops/preview_scroll.mjs` | `tests/ops-program-watch.test.mjs`: viewport persistence, bottom following, shrink and malformed state; real-fzf refresh regression |
| `ops/program_viewport.zsh` | `tests/ops-program-watch.test.mjs`: temporary-cache-only reads, atomic offset/pin writes, serialized movements, cancellation-safe flock and ANSI replay; `tests/ops-latency.test.mjs` pins no Node on Ops focus or scroll keys |
| `ops/progress.sh` | `tests/ops-ui.test.mjs` |
| `ops/project.mjs` | `tests/review-chain.test.mjs` |
| `ops/readiness.mjs` | `tests/readiness.test.mjs` |
| `ops/refresh_propose.mjs` | `tests/refresh-propose.test.mjs` |
| `ops/socrates.mjs` | `tests/socrates.test.mjs` |
| `ops/socrates_mcp.mjs` | `tests/ops-brainstorm.test.mjs` |
| `ops/socrates_adjudication.mjs` | `tests/socrates-eval.test.mjs` |
| `ops/socrates_eval_freeze.mjs` | `tests/socrates-eval.test.mjs` |
| `ops/socrates_eval.mjs` | `tests/socrates-eval.test.mjs` |
| `ops/socrates_profile.mjs` | `tests/socrates-profile.test.mjs` |
| `ops/review_once.mjs` | `tests/ops-brainstorm.test.mjs` |
| `ops/seedling.mjs` | `tests/ops-brainstorm.test.mjs` |
| `ops/seedling_land.mjs` | `tests/seedling-land.test.mjs` |
| `ops/stranded_resume.mjs` | `tests/ops-backlog.test.mjs` |
| `ops/stranded_tasks.mjs` | `tests/ops-worktrees.test.mjs` |
| `ops/status.mjs` | `tests/orbit-status.test.mjs` |
| `ops/pr_audit.mjs` | `tests/pr-audit.test.mjs` |
| `ops/style.mjs` | `tests/ops-ui.test.mjs` |
| `ops/style.sh` | `tests/ops-ui.test.mjs` |
| `ops/tab_status.mjs` | `tests/ops-ui.test.mjs` |
| `ops/task_brief.mjs` | `tests/ops-tooling.test.mjs` |
| `ops/test_affected.mjs` | `tests/ops-test-affected.test.mjs` |
| `ops/task-spec.mjs` | `tests/backlog-spec.test.mjs` |
| `ops/templates.mjs` | `tests/templates.test.mjs` |
| `ops/ui_design.mjs` | `tests/ui-design-flow.test.mjs` — `orbit ui-design` preflight, handoff and smoke as child processes on a fixture machine with stubbed clients |
| `ops/tokens.mjs` | `tests/ops-tokens.test.mjs` |
| `ops/router-usage.mjs` | `tests/router-usage.test.mjs` |
| `lib/router/jev-meter.mjs` | `tests/jev-meter.test.mjs` — the machine's monthly meter of billed TypeSafe input tokens, and the System One client's usage hook |
| `ops/unblock.mjs` | `tests/unblock.test.mjs` |
| `ops/unblock_view.mjs` | `tests/unblock.test.mjs`, UNBLOCK wiring in `tests/ops-ui.test.mjs` |
| `ops/worktree_footprint.mjs` | `tests/worktree-footprint.test.mjs`: `orbit wt footprint` over a fixture worktree of a known `node_modules` count, text and `--json`, a missing worktree at exit 1 |
| `ops/unblock_queue.mjs` | `tests/unblock.test.mjs` |
| `ops/found.mjs` | `tests/unblock.test.mjs`: committed cursor intake, held events, title/answer filtering and readable linked-worktree sources; independent unit review resolved the source-path finding |
| `plugin/.claude-plugin/plugin.json` | `tests/install.test.mjs` |
| `plugin/agents/read-only-child.md` | `tests/router-child-guard.test.mjs` |
| `plugin/commands/handoff.md` | `tests/handoff.test.mjs`, `tests/handoff-delivery.test.mjs`, `tests/handoff-diagnostics.test.mjs`, `tests/handoff-docs.test.mjs` |
| `plugin/commands/memory-consolidate.md` | `tests/memory-workflow-contract.test.mjs` |
| `plugin/commands/unblock.md` | `tests/unblock.test.mjs` |
| `plugin/hooks/ask-guard.mjs` | `tests/yolo-hooks.test.mjs` |
| `plugin/hooks/stop-guard.mjs` | `tests/yolo-hooks.test.mjs` |
| `plugin/hooks/durable-plan.mjs` | `tests/durable-plan-claude.test.mjs`, `tests/durable-plan-claude-restore.test.mjs`, `tests/durable-plan-claude-capability.test.mjs` |
| `plugin/hooks/handoff-load.mjs` | `tests/handoff.test.mjs`, `tests/handoff-delivery.test.mjs`, `tests/handoff-diagnostics.test.mjs`, `tests/handoff-docs.test.mjs` |
| `plugin/hooks/hooks.json` | `tests/memory-workflow-contract.test.mjs` |
| `plugin/hooks/installed-copy-guard.mjs` | `tests/installed-copy.test.mjs` |
| `plugin/hooks/launch-checkout-guard.sh` | `tests/hooks.test.mjs` |
| `plugin/hooks/memory-index-guard.sh` | `tests/hooks.test.mjs` |
| `plugin/hooks/memory-index-lint.sh` | `tests/hooks.test.mjs` |
| `plugin/hooks/operations-list.mjs` | `tests/hooks.test.mjs` |
| `plugin/hooks/orbit-session-log.py` | `tests/session-record.test.mjs` |
| `plugin/hooks/orbit-session-log.sh` | `tests/session-record.test.mjs` |
| `plugin/hooks/rule-bypass-guard.mjs` | `tests/rule-guard.test.mjs` |
| `plugin/hooks/worktree-claim.mjs` | `tests/worktree-claim.test.mjs` |
| `plugin/hooks/worktree-release.mjs` | `tests/worktree-release.test.mjs` |
| `plugin/hooks/worktree-isolation-guard.sh` | `tests/hooks.test.mjs` |
| `plugin/hooks/yolo-session.mjs` | `tests/yolo-hooks.test.mjs` |
| `plugin/lib/autonomy.mjs` | `tests/autonomy.test.mjs` |
| `plugin/lib/claude-paths.mjs` | `tests/context-pct.test.mjs` |
| `plugin/lib/config.mjs` | `tests/config.test.mjs` |
| `plugin/lib/design-map-domains.mjs` | `tests/config.test.mjs` |
| `plugin/lib/generality.mjs` | `tests/scan.test.mjs`, `tests/design-map-project.test.mjs` |
| `plugin/lib/handoff.mjs` | `tests/handoff-delivery.test.mjs`, `tests/handoff-diagnostics.test.mjs`, `tests/handoff.test.mjs` — canonical folder key, read-only status, consume-before-output and provider detection as real subprocesses |
| `plugin/lib/installed-behind.mjs` | `tests/installed-behind.test.mjs` |
| `plugin/lib/installed.mjs` | `tests/installed-copy.test.mjs` |
| `plugin/lib/operations.mjs` | `tests/operations-list.test.mjs` |
| `plugin/lib/paths.mjs` | `tests/path-safety.test.mjs` |
| `plugin/lib/push-target.mjs` | `tests/push-target.test.mjs` |
| `plugin/lib/rule-guard.mjs` | `tests/rule-guard.test.mjs` |
| `plugin/lib/session_record.py` | `tests/session-record.test.mjs` |
| `plugin/lib/state.mjs` | `tests/state-safety.test.mjs` |
| `plugin/lib/worktree-owner.mjs` | `tests/worktree-owner.test.mjs` |
| `plugin/lib/yolo-asks.mjs` | `tests/yolo-hooks.test.mjs` |
| `plugin/lib/yolo-decisions.mjs` | `tests/yolo-report.test.mjs` (shared structural checks also exercised by `tests/backlog-cli.test.mjs`) |
| `plugin/lib/yolo-log.mjs` | `tests/autonomy.test.mjs` |
| `plugin/skills/orbit-mint/SKILL.md` | `tests/orbit-skills.test.mjs` |
| `plugin/scripts/handoff-save.mjs` | `tests/handoff.test.mjs`, `tests/handoff-delivery.test.mjs`, `tests/handoff-diagnostics.test.mjs`, `tests/handoff-docs.test.mjs` |
| `plugin/scripts/memory-inbox-add.mjs` | `tests/memory-inbox-add.test.mjs` |
| `plugin/scripts/memory-index-lint.mjs` | `tests/memory-index-lint.test.mjs` |
| `plugin/scripts/memory-init.mjs` | `tests/memory-init.test.mjs` |
| `plugin/scripts/memory-row-validator.mjs` | `tests/memory-inbox-add.test.mjs` |
| `plugin/scripts/memory-swap.mjs` | `tests/memory-swap.test.mjs` |
| `plugin/scripts/memory-topic-validator.mjs` | `tests/memory-inbox-add.test.mjs` |
| `zsh/zshrc.zsh` | `tests/install.test.mjs` |

Memory capture review (2026-10-12, EN-MV3G8QWSWHJZ): the topic validator reads contained paths, rejects malformed
YAML and missing string metadata, bounds YAML alias expansion, and performs advisory similarity checks without
writing topics. Independent review found that a plugin-only marketplace cache could not resolve YAML; the parser
now loads the existing dependency locally or from Orbit's recorded installed copy. A plugin-only fixture proves
valid capture and metadata refusal. The inbox's existing locked atomic upsert and read-only index boundary remain
covered by the memory inbox and workflow tests.


Health playbook review: `chain/playbook.mjs` has no I/O or implicit clock; retry caps count only durable
health events from the same episode across replacement runs, guards precede retries, and routes retain the
originating diagnostic. Unknown codes hold the lane instead of falling through. `tests/playbook.test.mjs`
exercises every policy row and exhaustion. `chain/briefs/PROGRAM.md` delegates policy to that module and
requires original episode identities, route dispositions before health, and reconciliation after interruption.
`tests/program-boundary.test.mjs` executes those event sequences, including interrupted skip logging, and runs the real
start/next/log commands in a scratch repository with private HOME through retry exhaustion.

Program tests are split by their existing groups: `tests/program-state.test.mjs` covers the reducer, event
contracts and state/record CLI; `tests/program-boundary.test.mjs` covers messaging, admission, reconciliation,
workspaces and playbook recovery; `tests/program.test.mjs` covers dry runs, readiness, intake and interventions.
Their shared setup lives in `tests/helpers/program-test-fixture.mjs`; each file runs independently.

Program lifecycle review: shared state and launch locks, held-process publication, gate parity, lease and
waiter generations, budget accounting, mint cap, and worktree ownership are exercised on fixture projects.

| Runtime file | Regression coverage |
|---|---|
| `chain/dry-program.mjs` | `tests/program.test.mjs` |
| `chain/held-process.mjs` | `tests/program-boundary.test.mjs` |
| `chain/program-claims.mjs` | `tests/program-boundary.test.mjs` |
| `chain/program-runtime.mjs` | `tests/program-boundary.test.mjs`, `tests/program-runtime.test.mjs` |
| `chain/program-chain.mjs` | `tests/program.test.mjs` |
| `chain/program-queue.mjs` | `tests/program.test.mjs` |
| `chain/program-start.mjs` | `tests/start.test.mjs` |
| `chain/program_brief.mjs` | `tests/program-brief.test.mjs` |
| `plugin/lib/lander-state.mjs` | `tests/orbit-status.test.mjs` |
| `plugin/lib/launch-lock.mjs` | `tests/start.test.mjs` |

Program admission review (2026-10-08): grace is tied to the plan and open unit, is never extended by warn,
and is revoked by critical pressure. Warn persistence uses distinct observation timestamps across lanes.
Plain starts reuse the locked member launcher. Claim checks read backlog, worktree, paginated PR and live-run
facts; missing or malformed evidence refuses before any supervisor is released. Program tests exercise the
normal-to-warn regression, critical at publication, persistence, claim conflicts and failed queries.

Program dry-run review: `chain/program.mjs` drives the shared `queryProgram` decisions and reconciles real
stub runs in private temporary state. The simulated ledger derives DONE only from `unit-end`; logical time
never advances ahead of active stub processes. Health effects are logged without executing recovery or routes.
Readiness uses the first stage's full pre-flight and checks later stages structurally and by dependency order.
The CLI refuses initialization when the program dry run fails. Tests cover both exit codes and durable events,
including retries, holds, drains, cumulative costs, questions, and cross-stage dependencies.

| Runtime file | Regression coverage |
|---|---|
| `chain/dry-clock.mjs` | `tests/program.test.mjs` |
| `chain/program-ready.mjs` | `tests/program.test.mjs` |

LOAD review (2026-10-08): `ops/load.mjs` reuses the machine readers, makes no account/network requests, and
keeps rendering pure. Polls/checks write user-cache load history; the menu writes its explicit row-cache path.
The forecast command reads only, including expired hold files. Its execution tests cover CLI routing,
capacity boundaries, unreadable resources, usage exits and a fixture-tree digest proving repository non-mutation.
GPU utilisation stays advisory through headroom, per-task checks and program admission.


### Codex unit agents (EN-MUYTT40FFTAW)

Reviewed argument boundaries, launch publication, process-group termination, token accounting and provider
admission. The launcher passes model and prompt as argv without a shell expansion; the real thread ID is
validated before it names a log or session file. Run commands wait for publication before acknowledging.
The monitor preserves stderr and JSONL in an append-only log, enforces elapsed time, and kills its child group
on termination. Token readers use exact thread IDs, distinguish cached input, and retain null dollar cost.
Scratch CLI tests cover publication order, startup failure, quota errors, liveness, timeout and helper cleanup;
pure fixtures cover rollout/JSONL telemetry and program reservations/admission. No live model call was used.

| Runtime file | Execution/behavior test |
|---|---|
| `chain/claude-agent.mjs` | `tests/chain-usage.test.mjs` |
| `chain/codex-agent.mjs` | `tests/run.test.mjs` |
| `chain/codex.mjs` | `tests/chain-usage.test.mjs` |
| `chain/mirror-agent.mjs` | `tests/mirror-workers.test.mjs` — a BATCH unit on Mirror (EN-MVOJ0ATHSDVY): the real launcher with a fixture `mirror` on PATH and stub `claude` and `codex` asserted never to run; exact argv through the shared adapter, the handover on stdin, the native session published, the launch's model, host and CLI version, usage from the agent store at unit-end and after exit, a native-error ending, a malformed store left unknown, no session published, the time cap with a SIGTERM-ignoring descendant, an answered turn closing nothing, and refusals before spawn (untrusted checkout, missing key); no model call |
| `chain/mirror.mjs` | `tests/mirror-workers.test.mjs` — the chain's Mirror readers: `preflight` as the launcher's refusal, `mirrorSessionUsage` whole or unknown, `hostOf` |

Load forecast review (2026-10-08): process-tree attribution excludes unrelated sessions and stores no process
command text or environment. Distinct-unit medians keep frequent polls from inflating sufficiency. Writer
locking serialises pruning and appending, preserving concurrent samples even when their timestamps arrive out
of order. Program projection reads snapshots/logs without reconciliation, hold cleanup, account calls or
repository writes; active processes survive unreadable program state. Fixture tests cover registry discovery,
unit progression, program holds, shared-history appends, threshold boundaries and read-only CLI digests.
RSS/shared pages, differing CPU averaging windows and unknown completion times remain documented estimation
limits. Forecast advice adds no automated launch refusal.

Program end-record review (2026-10-12, EN-MV3G8QJ8BX2P): `chain/program-records.mjs` shares the status reducer,
reads reports under the state lock, validates contained paths and the caller's linked worktree repository,
and rejects missing evidence before writes. It exports unchanged Markdown and leaves program state and
settlement untouched; Git landing stays in the brief. Independent review found no blocking issues.
Real fixture tests cover nonzero metrics, outstanding boundary allowance, missing reports, active/stopped
programs, main/unrelated worktree refusal, and committed records surviving deletion of ignored state.

| Runtime file | Execution/behavior test |
|---|---|
| `chain/program-records.mjs` | `tests/program-state.test.mjs` |

Committed program browser review (2026-10-12, EN-MV3G8QSBO9V3): `ops/program_record.mjs` was independently
reviewed for contained definition/plan/report paths, safe program IDs, current backlog marks distinct from
recorded metrics, and unavailable evidence. `ops/program_watch.mjs` keeps local-state precedence, deduplicates
IDs, and excludes committed-only programs from waiting and live-member counts. The committed fixture tests
exercise both sources, unsafe paths, mismatched/corrupt reports and unchanged file snapshots. No critical or
important blockers remained; no runtime state is reconstructed or written.

Shared-readiness review: `ops/kind-gaps.mjs` preserves the CLI coverage export and retrofit/lint behavior;
`ops/readiness.mjs` computes structured readiness without task mutation or check execution. Independent review
found no defects; the mapped suites exercise coverage, templates, command exits and dispatch integration.

Opener review (NF-MV3IAG1W4DDN): pure plans check requested and resolved containment in the same root,
regular files and controls. The launcher uses one executable and one literal argument, detaches persistent
viewers, and reports launch/early exit failures. Independent review and stubbed CLI/view tests found no
remaining production defects; later viewer exits are deliberately outside the launch result.

### MEMORY browser (unit 6)

`ops/memory_view.mjs` was reviewed independently for snapshot containment, committed and dirty topic dates,
read-only behavior, loader-cut parity and shell integration. The reviewer’s two findings (list-pane width and
preserving topic indentation) are fixed with failing-then-passing regressions in
`tests/ops-memory-view.test.mjs`. It also proves each lens, Attention reason, missing-index guidance,
complete-topic rendering, hidden search fields and unchanged fixture memory/git.

UNBLOCK's new view and shared day-worktree planner were independently reviewed against
EN-MV3M1YA48GO5. The review caught operator attribution in the YOLO dry run; a RED→GREEN
regression now pins both decision record formats, and a fixture switch test verifies CLI detection.
Fixture tests also verify cut/reuse planning, no fetch or repository changes, row/cache capabilities,
and the real zsh n path. Existing complete-menu snapshots include the new unnumbered row;
no existing assertion was weakened.


Program intake admission review (EN-MV3G8PEKU47S): independently reviewed claim validation, saved proof,
snapshot changes, stale evidence, session/worktree authority, critical routing, custom CLI routing and
started-stage replacements. All review findings have regressions and fixes.

- `chain/program-intake-model.mjs`: pure found-task provenance, fingerprints, boundary reviews and blocker/stage selection; exercised by `tests/program.test.mjs`.
- `chain/program-intake.mjs`: leased-boundary evidence verification and critical routing; exercised through real scratch-worktree API/CLI tests in `tests/program.test.mjs`.
- `chain/program-intake-reporter.mjs`: structured test failures and completion for bounded suite-green intake checks, keeping test output separate from proof; exercised through `verifyProgramIntake` in `tests/program.test.mjs`.
- `lib/task-claims.mjs`: claim schema, known task/AC, evidence and reverse dependency validation; exercised through the real CLI in `tests/backlog-cli.test.mjs`.

### Einstein scheduling (2026-10-14)

`ops/einstein_schedule.mjs` was independently reviewed for scheduling guards, command escaping, rollback and idempotency. `tests/einstein-schedule.test.mjs` executes its CLI and exports against temporary HOME and launchctl/crontab stubs, including user-wide cron concurrency, cadence-write failure and unchanged macOS job regressions. All three review findings have failing regressions and fixes.

The EINSTEIN Ops projection and qualification host (`ops/einstein_view.mjs`, `ops/einstein_qualify.mjs`, `ops/einstein.zsh`) are exercised by `tests/ops-einstein.test.mjs`: pure/read-only fixtures, path containment, run-scoped verdicts, origin validation, private receipts, idempotent import, real zsh action wiring and preserved seedling sandbox flags. Fresh-context branch review is recorded in the unit pull request.

### Orbit brand (2026-10-23)

`ops/icon.mjs` builds the ring-and-dot SVG into an ICNS with native macOS tools, skips unsupported platforms
and missing tools, and preserves the prior output on failure. `tests/brand.test.mjs` exercises those paths,
native build/decode, asset limits, shell/JavaScript colour parity, plain output and the three placements with
fixture HOME directories. `tests/ops-ui.test.mjs` checks the real fzf header, retained action results and narrow
menu omission. Independent review found no issues; direct shell checks covered widths 18, 19 and 20 in C and
UTF-8 locales.


### Aristotle voice inventory

| Runtime file | Execution coverage |
|---|---|
| `ops/aristotle_listening.mjs` | `tests/aristotle-speech.test.mjs` |
| `ops/aristotle_speech.mjs` | `tests/aristotle-speech.test.mjs` |
| `plugin/lib/pronunciation.mjs` | `tests/aristotle-speech.test.mjs` |

The optional worker under workers/aristotle-kokoro is exercised by
`tests/aristotle-worker.test.mjs`; model/device qualification remains a separate
manual record. Review boundaries: literal pronunciation, project containment,
bounded stdio requests/replies, exact coverage, one speaker, cancellation epochs
and optional source-only distribution.

### Aristotle restricted host

| File | Tests |
|---|---|
| `ops/aristotle_session.mjs` | `tests/aristotle-session.test.mjs` |
| `ops/aristotle_store.mjs` | `tests/aristotle-session.test.mjs` |
| `ops/aristotle_audio.mjs` | `tests/aristotle-session.test.mjs` |

Session fixtures cover bounded tools, host-only proposals and persistence, addressed answers, audio authorization and cleanup. Live provider qualification is separate.

### Aristotle teaching session and inline control

| File | Tests |
|---|---|
| `ops/aristotle.mjs` | `tests/aristotle.test.mjs` |
| `ops/aristotle_brief.mjs` | `tests/aristotle-brief.test.mjs` |
| `ops/aristotle_view.mjs` | `tests/ops-aristotle.test.mjs` |
| `ops/aristotle_brake.mjs` | `tests/aristotle-bar.test.mjs` |
| `ops/aristotle_bar.mjs` | `tests/aristotle-bar.test.mjs` |
| `ops/aristotle_home.mjs` | `tests/aristotle.test.mjs` |

The launcher runs as a child process on a scratch adopted project with a fake provider at the process boundary
and the real session host; the bar runs against a fake Ghostty over recorded Claude and Codex brake fixtures.
Review boundaries: fresh launches only, the receipt gate before any provider start, writes under the aristotle
folder alone, one launch per brake, no keystrokes into the parent, and live qualification kept separate.

### Changelog fragments

| File | Tests |
|---|---|
| `ops/changelog.mjs` | `tests/changelog-fragments.test.mjs` |
| `ops/version.mjs` | `tests/orbit-versions.test.mjs` — `orbit version` and CI's cut as child processes on a scratch checkout with a bare origin and a temporary HOME; `tests/update-tags.test.mjs` — `orbit update` and the green-base gate reading the tags, on the same kind of scratch with stub claude and gh |
| `ops/full_run_watch.mjs` | `tests/orbit-versions.test.mjs` — the watch tick, the facts it reads and the hold report over a stub gh and git that records each call: an overdue slot requests one run, a served or going one none, a failed log names its tests |

Review boundaries: compile validates every fragment before it writes, so a refusal leaves the tree as it was; check reads
both sides from git, and a compile passes only when folding the fragments it deleted reproduces the head's section exactly.

### PR consultation checks

| File | Tests |
|---|---|
| `lib/design-map-pr.mjs` | `tests/design-map-check-pr.test.mjs` |
| `ops/design_map_check_pr.mjs` | `tests/design-map-check-pr.test.mjs` |

Review boundaries: PR metadata is reported frozen assignment evidence, not authentication;
format-only CI does not open maps; local resolution reports unknown/ambiguous codes and applied
domain mismatches against the task's routed domains plus its canonical domain tags. Fixtures cover malformed records and unavailable files/maps with temporary homes.

- `ops/program_claims.mjs`: unfinished program stage reservations remain separate from live batch claims; malformed state refuses dispatch, and operator handoffs are validated under launch and program locks. Covered by fixture scans and member/headless dispatch tests.

### Shared incremental backlog state

| File | Tests |
|---|---|
| `lib/backlog-source.mjs` | `tests/backlog-state.test.mjs`, `tests/backlog-cli.test.mjs` |
| `lib/backlog-index.mjs` | `tests/backlog-state.test.mjs` |
| `lib/backlog-state.mjs` | `tests/backlog-state.test.mjs` |
| `ops/backlog_observer.mjs` | `tests/backlog-state.test.mjs` |
| `ops/backlog_state.mjs` | `tests/backlog-state.test.mjs` |

Review boundaries: one private socket/database owner, atomic generation publication, bounded filesystem and
adapter work, committed-base dependencies, distinct worktree observations, stale last-good records and
source verification timestamps. Dispatch ownership and readiness still use authoritative checks. Fixtures
exercise 35 worktrees, unchanged-read bounds, atomic edits, archive moves, source errors and shared startup.

### Shared incremental harness observations

| File | Tests |
|---|---|
| `lib/harness-observations.mjs` | `tests/harness-observations.test.mjs`, `tests/backlog-state.test.mjs` |
| `lib/harness-version.mjs` | `tests/router-practical.test.mjs`, `tests/router-managed-child.test.mjs`, `tests/dispatch-headless.test.mjs` — the bound every harness `--version` probe shares (T-MWXLVOODI5VD): fixture executables that answer after 3 or 7 s are read by activation, the launch-time build check, requalification, a child request and dispatch's cli_version, and a probe killed at the bound is reported as a timeout (`build-timeout`, `child-build-timeout`), never as an unknown or changed build |

Review boundaries: native stores are read-only; byte cursors and derived touches survive restart without
copying archives; late Claude refusals, incomplete UTF-8, truncation and replacement preserve attribution.
Process discovery is shared, PID reuse drops cached associations, and source errors remain unknown. Mirror
activity stays unqualified, and Jev observations cannot own tasks. Fresh consequential ownership checks retain
the original direct path. Tab cues are deduplicated by observed transition identity.

- `plugin/lib/builtin-backlog.mjs`: shared built-in adapter detection, kept inside the self-contained plugin; exercised by backlog-state and configuration fixtures.

### Operator review seat

| File | Tests |
|---|---|
| `ops/dispatch_review.mjs` | `tests/dispatch-review.test.mjs` |
| `ops/github_read_mcp.mjs` | `tests/brainstorm-github-read.test.mjs` |
| `ops/router_dispatch_choice.mjs` | `tests/router-dispatch-choice.test.mjs`: bounded unpaid chooser preview, inactive refusal and existing headless dispatch bridge |
| `ops/router.mjs` | `tests/router-gates.test.mjs`, `tests/router-request.test.mjs` |

Review boundaries: reads one pull request's number, state and head through `gh`, appends one JSON line to the
dispatch state folder's `reviews.jsonl`, and refuses inside an agent session; it writes nothing else and never edits a
task file. The ledger join (`applyReviews` in ops/backlog_ledger.mjs) only reads that log (EN-MVZW9H8PAOFH).

### Router S1 library

| File | Tests |
|---|---|
| `lib/router/controller.mjs` | `tests/router-eligibility.test.mjs`, `tests/router-locks.test.mjs` |
| `lib/router/eligibility.mjs` | `tests/router-eligibility.test.mjs`, `tests/router-locks.test.mjs` |
| `lib/router/rules.mjs` | `tests/router-rules.test.mjs` |
| `lib/router/locks.mjs` | `tests/router-locks.test.mjs` |
| `lib/router/recovery.mjs` | `tests/router-recovery.test.mjs` |
| `lib/router/modes.mjs` | `tests/router-modes.test.mjs` |
| `lib/router/fallback.mjs` | `tests/router-fallback.test.mjs` |
| `lib/router/supervisor.mjs` | `tests/router-supervisor.test.mjs` |
| `lib/router/reservations.mjs` | `tests/router-reservations.test.mjs` |
| `lib/router/episodes.mjs` | `tests/router-episodes.test.mjs` |
| `lib/router/launch.mjs` | `tests/router-launch-claude.test.mjs`, `tests/router-launch-codex.test.mjs` |
| `lib/router/delegation-guard.mjs` | `tests/router-delegation-guard.test.mjs` |
| `lib/router/skill-resolution.mjs` | `tests/router-skill-guard.test.mjs`, `tests/router-skill-native.test.mjs` |
| `lib/router/skill-refusals.mjs` | `tests/drain-skill-refusals.test.mjs` |
| `lib/router/dispatch-keys.mjs` | `tests/router-launch-codex.test.mjs` |
| `lib/router/data-boundary.mjs` | `tests/router-data-boundary.test.mjs` |
| `lib/router/drift.mjs` | `tests/router-drift.test.mjs` |
| `lib/router/launch-log.mjs` | `tests/router-launch-log.test.mjs` |
| `lib/router/report.mjs` | `tests/router-report.test.mjs` |
| `lib/router/report-cache.mjs` | `tests/router-report.test.mjs` |
| `lib/router/launch-ledger.mjs` | `tests/router-launch-ledger.test.mjs` |
| `lib/router/session-observation.mjs` | `tests/router-receipts.test.mjs` |
| `lib/router/launch-site.mjs` | `tests/router-launch-sites.test.mjs` |
| `lib/router/project-guards.mjs` | `tests/router-project-guards.test.mjs` |
| `lib/router/codex-controls.mjs` | `tests/router-project-guards.test.mjs`, `tests/antigravity-adapter.test.mjs`, `tests/dispatch-headless.test.mjs` — reads a project's `.codex/{hooks.json,rules/*.rules,config.toml}` and evaluates Antigravity shell commands against forbidden prefix rules and `PreToolUse` hooks; refuses untranslatable rules, unsupported events, or `.codex/agents/` before launch |
| `plugin/antigravity/orbit/plugin.json`, `plugin/antigravity/orbit/hooks.json`, `plugin/antigravity/orbit/hooks/pre-tool.mjs`, `plugin/antigravity/orbit/hooks/session-start.mjs`, `plugin/antigravity/orbit/hooks/pre-invocation.mjs` | `tests/router-project-guards.test.mjs`, `tests/antigravity-adapter.test.mjs` — Orbit's Antigravity plugin registered in worker homes (`SessionStart`, `PreToolUse`, `PreInvocation`); enforces `.codex` rules/hooks and installed-copy/rule-bypass guards |
| `lib/router/dispatch.mjs` | `tests/router-dispatch-decision.test.mjs` |
| `lib/router/request.mjs` | `tests/router-request.test.mjs` |
| `lib/router/gates.mjs` | `tests/router-gates.test.mjs` |
| `lib/router/grants.mjs` | `tests/router-grants.test.mjs` |
| `lib/router/acceptance.mjs` | `tests/router-acceptance.test.mjs` |
| `lib/router/assignments.mjs` | `tests/router-assignments.test.mjs` |
| `lib/router/severity.mjs` | `tests/severity-tiers.test.mjs` |
| `ops/router_severity.mjs` | `tests/severity-tiers.test.mjs` |

Review boundaries: the decision functions take caller-supplied rows, holds, roster rows, qualification records and
ledger rows. Launch-site adapters apply decisions at their named callers (docs/ROUTER.md). The launch-log module
appends private raw telemetry and rotates without pruning. The report reads it and writes derived caches; its
ledger-cache worker alone starts the bounded backlog subprocess, under a side load slot for background refreshes.
No telemetry reader launches a model or changes routing policy. The severity classifier is pure and takes
caller-supplied facts; its reader runs fixed read-only git argument vectors (`rev-parse`, `merge-base`, `diff-tree`,
`ls-tree`, `cat-file`) over two commits, never the working tree, and writes nothing. No route decision reads the tier.

### Codex trust guard

| File | Tests |
|---|---|
| `lib/codex-trust.mjs` | `tests/codex-trust-write.test.mjs` |

Review boundaries: reads and rewrites only the `[projects."<launch directory>"]` table of `$CODEX_HOME/config.toml`
(default `~/.codex`) that the launch itself changed: a new trust-only table is removed and a flipped `trust_level`
line is put back. Every other byte is kept, a file that changed while the restore computed is re-read rather than
overwritten, and a failure is reported without failing the launch (BF-MVZTXGHN877Y).
Handout checks precede routing; unknown characterization fields, quota and refusal evidence never read as a pass;
locks and snapshots refuse on conflict instead of switching; an exception is labelled apart from the gate verdict.


Codex durable-plan adapter review: `codex/hooks/durable-plan.mjs` bounds stdin and never blocks the client.
`lib/durable-plan-codex-capability.mjs` permits only installed 0.166.0 and read-only app-server discovery of
enabled, reviewed project hooks and explicit tool opt-in; errors return the CLI fallback without echoing config.
`lib/durable-plan-codex.mjs` validates whole-array successful events, explicit canonical markers and a current
delivered baseline before compare-and-swap. It cannot rewrite routing extensions, apply a profile or change
/goal. Fresh threads need explicit authorized task attachment. Child-process tests in
`tests/durable-plan-codex.test.mjs` and `tests/durable-plan-codex-capability.test.mjs` cover success, stale and
malformed inputs, duplicate events, bounded restoration and authority. Unknown native identities get new steps,
with old assignments retained as withheld tombstone history. The shared Claude capsule only gains optional
guidance/bounds, preserving its defaults.

Durable plan view review: `lib/durable-plan-observations.mjs` projects each worktree's canonical record through the
store's own validation and byte bounds, identifies worktrees from their `.git` marker without running Git there,
starts no process and makes no network call; a failed read keeps the last good projection marked stale.
`ops/durable_plan_view.mjs` renders it purely, escaping control and bidi text, cutting every line to its width and
never presenting a requested profile as applied; only its companion loop calls `gh`, explicitly and at most once a
minute. Tests: `tests/durable-plan-view.test.mjs`, `tests/durable-plan-observations.test.mjs` and
`tests/durable-plan-tab.test.mjs` (status line, shared subscriptions, collector restart, zsh wiring).

Durable plan dispatch review: `lib/durable-plan-dispatch.mjs` reads the plan holding a stage assignment, refuses a
binding the plan does not carry, resolves the stage with the Router's `resolveStage` and appends a new choice with
`revise` under the expected revision; a stale writer records nothing. Its decision file names the plan, stage and
decision revision, and routes nothing by itself: the launch sites apply it only under `router.mode` and current gates.
`stageReceipt` appends the launcher's receipt (unknown until observed) without touching requested intent. Tests:
`tests/durable-plan-routing-continuity.test.mjs` and `tests/durable-plan-initiative.test.mjs`.

### Scoped freezes

`lib/freeze.mjs` owns the pure scope/owner/liveness gate, the long-block report and atomic machine-local
records; `ops/freeze.mjs` exposes set, lift, list, check and report. `tests/freeze.test.mjs` covers every
scope/owner pair, holder death/reuse/unknown state, expiry versus holder-bound lifetime, malformed/unreadable
state, owner-only lift and logged typed override. Scratch repositories and temporary homes exercise the
command and the PULL/dispatch, UPDATE and REFRESH boundaries before other state or git fetch is read.
Owner attribution is not authentication; operator overrides are explicit, and unknown state blocks only automation.

### Maintenance tick

`ops/maintain.mjs` is `orbit maintain`: `on` and `off` record per-project opt-ins and install or remove the one
machine tick through `installSchedule`; `--tick` runs Ops PULL's `_ops_pull --automatic` per opted-in project in a
session with no terminal, and records pulls, new refusals and refusals past the long-block limit in the Ops activity
log. `tests/maintain-tick.test.mjs` runs the command on scratch repositories with a temporary HOME and stubbed
schedulers: behind and clean, dirty, local commits, off base, an agent freeze, unreadable freeze state, not opted in,
a repeat tick, a dev copy and the long-block record.

### Proxy-aware transport

| File | Tests |
|---|---|
| `lib/proxy-fetch.mjs` | `tests/proxy-fetch.test.mjs` |

Review boundaries (BF-MVXIJKLGUCDF): the transport of Orbit's own HTTPS requests (`ops/design_map_jev.mjs`,
`ops/plan-limits.mjs`) and, since BF-MW2WV8X0HS9R, the default of the hand-run research clients, whose studies' digests and replay keys do not depend on it. With no proxy for the URL it calls Node's fetch unchanged. With an `http:` proxy named in
`https_proxy`, `HTTPS_PROXY`, `all_proxy` or `ALL_PROXY` and not excluded by `no_proxy`/`NO_PROXY`, it opens a
CONNECT tunnel and lets `node:https` start TLS inside it, so the endpoint's certificate is checked against its own
name as before and the proxy sees only the endpoint's host and port and its own credential: never the request, a
bearer token or a body. The proxy URL carries that credential, so an error names a status or an error code and
never the URL. No redirect is followed. A proxy scheme it cannot speak, or an unparseable value, leaves the request
on Node's fetch rather than failing closed, which is what happened before the change. A fetch a test puts in
Node's place stays the transport, so a stubbed test cannot reach the network through an inherited proxy variable.
Child-process tests run it where no host name resolves, against a TLS origin behind a fake proxy
(`tests/helpers/fake-proxy.mjs`): success, NO_PROXY, a refused tunnel, an absent proxy, a certificate for another
host, a redirect, an abort and a timeout; `tests/design-map-jev-proxy.test.mjs` and `tests/plan-limits.test.mjs`
cover each caller through it.

Update activation review (T-MW1RBMOJQSEQ): the gate is preloaded before linking runtime dependencies and held
through publication or all activation phases. Interrupted owners are reported without stealing their lock;
last-good recovery avoids the normal dependency graph, retains local-change refusal, reinstalls dependencies
and verifies real commands. Rollback explicitly excludes already refreshed plugins and adopter files.
The safety tests kill each phase and exercise both race directions, health failure, missing dependencies and
read-only previews. Update-scope freeze setters take activation before the freeze-store lock, and automatic
updates check freezes while holding activation. Run-lifetime registration must retain the gate through publication.

### Input colour roles and provider themes

| File | Tests |
|---|---|
| `lib/input-theme.mjs` | `tests/colour-rule.test.mjs` |
| `plugin/lib/decision-block.mjs` | `tests/colour-rule.test.mjs` |
| `codex/orbit-input.tmTheme` | `tests/colour-rule.test.mjs` |

Review boundaries: explicit input/failure roles, the qualified Codex carrier rule, temporary HOME writes,
preservation of unrelated preferences, opt-out, idempotence, and refusal to rewrite malformed settings.
Live CLI rendering is a separate acceptance check; theme-file validity alone does not prove the carrier is red.

## Run lifetime update freezes

Reviewed `lib/run-update-freeze.mjs` and `lib/run-update-freeze-cli.mjs`: activation covers spawn and
freeze publication, supervisor holds end explicitly or lapse on death, and detached groups keep their
hold through leader death. Program worker/waiter publication takes activation before program state
locks, preserving the same order as competing starts. Unknown process observations block automatic UPDATE. The dry-agent command
tests in `tests/run-update-freeze.test.mjs` cover normal completion, orphan workers, update/start
exclusion, malformed state, program and drain lifetimes, and boundary reacquisition after failure.

### Practical unattended routing integration

- `lib/router/activation.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/advice.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/attempts.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/budget.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/characterization.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/completion.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/policy.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/practical.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/profiles.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/unattended.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/provider-home.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/children.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.
- `lib/router/child-writer.mjs` holds the fenced lease for a canonical source worktree and publishes the scoped patch from an isolated checkout. The managed-child CLI fixtures exercise conflicting parents, release and a lost response.
- `lib/router/managed-child.mjs`: explicit activation, persisted authority and bounded resources; covered by the router practical and child execution fixtures.

| `lib/morse/answers.mjs`, `lib/morse/discussion.mjs`, `lib/morse/evidence.mjs`, `lib/morse/guidance.mjs`, `lib/morse/process.mjs`, `lib/morse/review.mjs`, `lib/morse/service.mjs`, `lib/morse/settings.mjs`, `lib/morse/turns.mjs`, `ops/morse_panel.mjs`, `ops/morse_terminal.mjs` | `tests/morse-operator.test.mjs` — v1 replay/v2 persistence, atomic shared reservations, stale submissions, explicit corrections, guidance invalidation, bounded conversation, advisory review receipts, process identity/readiness, keyboard controls and compaction-safe evidence. Real isolated background host; fixture model responses only. |
| `ops/morse_home.mjs` | `tests/morse-home.test.mjs` — the pure view model HOME and the Morse console draw from (host, stage, grant, budget, questions that need the operator, the running turn, recent activity), whether the side channel could send now and why not, and the bounded status line, HOME block and console pane at several widths and heights under NO_COLOR. Real journal through the broker; no process, model or file read in the module. |
| `ops/morse_console.mjs`, `tests/helpers/morse-console-pty.py` | `tests/morse-console.test.mjs` — `orbit morse console` over a pseudo-terminal (`tests/helpers/morse-console-pty.py`: scripted wait-and-send steps at a fixed window size, each with its own deadline, the session registered for teardown) with a fixture journal and a fixture `claude` on PATH: opening, esc, q and the read-only views (sessions, activity, messages) write nothing; talk writes only conversation records; answer and guidance each write one record, after their review; the author labels (`you`, `Morse · advice`, `Morse · suggestion`, `worker · unverified`), the decisions-read counts, a draft from a reply saved through the guidance and the answer reviews with `derived_from`, and a message naming a question that stays a message. `tests/ops-ui.test.mjs` pins the split beside Ops (`_ops_morse_split`, `_ops_morse_focus`, `_ops_morse_open`) over a stub `osascript`. No model, no real Ghostty. |
| `lib/morse/messages.mjs` | `tests/morse-messages.test.mjs` — every message and question exchange on record (`orbit morse log --messages` as a child process over a fixture journal with two workers, a question, Morse's answer and a message between workers; sender as stamped, recipient, receipts, control characters removed from a log record that never passed the broker, no credential); the message log written only by compaction (one journal line a send or ask, no log write), mode 0600, rotation at `maxBytes` into `keep` files and the `days` limit under an injected clock; each store's size and cap in `orbit morse status`, and an over-cap store as one FOR YOU attention row; the MESSAGES pane (`ops/morse_home.mjs messagesPane`) at 100, 60 and 40 columns with escapes stripped, filtered by session and task, a superseded and a failed answer, and the panel's view reading the rotated log only when asked. No model. |

The scratch client probes in `lib/router/probes/native.mjs` use isolated project grants. The settings transaction in `lib/router/requalify.mjs` retains evidence and rechecks both pinned builds before replacement. The transaction and failure paths are exercised by `tests/router-practical.test.mjs`.

During an opted-in activation, `lib/router/check-upgrades.mjs` checks the installer-selected CLI and claims each new build once. The subscription worker in `lib/router/probes/upgrade-native.mjs` verifies the parent claim and current gates before running the scratch checks. `lib/router/upgrade-evidence.mjs` reads the resulting compatibility records for that activation. `tests/router-cli-upgrades.test.mjs` and `tests/router-practical.test.mjs` exercise promotion, refusal and the worker handoff.

`lib/router/provider-key.mjs` resolves a selected provider’s Keychain service for an opted-in main checkout. `tests/router-provider-key.test.mjs` covers project scope, explicit environment credentials and presence-only lookups.

- `lib/launch-caps.mjs`: validates chain.launch and translates native child limits at launch; routed contracts and explicit opt-out remain separate. Execution coverage: `tests/launch-child-caps.test.mjs`.

- `ops/mint_land.mjs`: finished-draft publication confines writes and commits to one new task; crash recovery, hooks, local preflight and bare-origin publishing covered by `tests/mint-land.test.mjs`.
- `lib/backlog-land.mjs`: shared PR lookup, allowed merge method, required-check queue, all-check watch and lander pin policy covered by `tests/mint-land.test.mjs` and `tests/seedling-land.test.mjs`.
