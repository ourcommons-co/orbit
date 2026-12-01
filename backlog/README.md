# Orbit's backlog

Work on Orbit itself, one task per file, kept by Orbit's built-in backlog (`ops/backlog_cli.mjs`; docs/CONFIG.md,
"The built-in backlog"). Orbit's own `.orbit/config.json` points the Ops menu here, so in an Ops tab on the dev copy
MINT writes a task, BACKLOG dispatches it, and NOT LANDED lists a minted task that never reached `main`.

- `<type>-<id>.md`: a task, open (TODO, IN_PROGRESS, IN_REVIEW, BLOCKED, DEFERRED) or closed (DONE, WONTFIX). The
  YAML front matter holds its fields; the body says what and why. `status` is the lifecycle: a close sets it and the
  file stays where it is, so a link to `backlog/<id>.md` holds for life and two closes never conflict.
- `archive/<type>-<id>.md`: frozen history, the closed tasks that older closes moved there. Nothing is added to it
  and nothing is migrated out; the lint refuses an open status inside it, and reopening one of its tasks
  (`status <id> TODO`) moves the file out, the one move that remains.

The local Markdown link check in `tests/operator-docs.test.mjs` covers README.md, top-level docs and task files
in both backlog folders. It defines validity for CI only: a reader's Markdown renderer follows no fallback.
An existing target always wins. Otherwise the check resolves a task id in either folder and interprets the
frozen archive's older relative links (such as `../docs/` and `../design/`) as written from `backlog/`.
Anchors are checked against the resolved target. New links should resolve as written; closing a task leaves its
file in place, so links to `backlog/<id>.md` need no repoint on close. Only the frozen archive's own older links
rely on the relative-path fallback. Tests can use `taskPath(id, root)` from `ops/backlog_cli.mjs` to find a task
under a repository root, preferring `backlog/` over `backlog/archive/`, or returning null when neither exists.

A task id starts with its work type, so `list`, a branch or a PR title shows what kind of work it is: `AR`
architecture, `DB` data or schema, `BF` bug fix or remediation, `NF` new feature (greenfield), `EN` enhancement to an
existing feature, `CH` chore, tooling or CI, `DO` docs, `RS` research, decision or spike, and `T` untyped (every
older id). MINT asks for the type. An id never changes, so the `type` field holds the code too and wins when it was
corrected later (`ops/backlog_cli.mjs type <id> <CODE>`).

Each task names its `kind` (feature, bugfix, refactor, docs, hook, ops-view: `templates/kinds/`, docs/TEMPLATES.md),
and each criterion says with `covers` which of the kind's required tags it proves. Lint refuses a task whose criteria
miss one; MINT writes them from the template. A task written before that is retrofitted with `kind <id> <kind>`, which
appends the template's defaults for the missing criteria: sharpen their text and check by hand.

A task reaches `main` like any other change, through a pull request. A dispatched agent closes its task in the
same pull request as the work (`ops/backlog_cli.mjs done <id>`), so the two land together. On the way it marks each
criterion as it comes to hold (`ops/backlog_cli.mjs ac <id> <AC-id>` in its worktree sets `done: true` on it) and
commits the mark with the work that met it, never pushing just to record one: the marks land in the same pull
request, and BACKLOG shows them meanwhile straight from the worktree (its live scan runs `list --json` there), so an
in-flight task's progress (`2/5` on its row, ✓ per criterion in its preview) shows with nothing pushed.

```bash
ops/backlog_cli.mjs list                         # open tasks; --actionable for free-to-hand-out tasks, --type BF,NF
ops/backlog_cli.mjs show T-XXXXXXXXXXXX          # one task
ops/backlog_cli.mjs delivery-map EN-XXXXXXXXXXXX  # an initiative's member tasks with live status; --json; exit 2 unknown id
ops/backlog_cli.mjs ready <id> [--json]           # readiness verdict; exit 0 ready to dispatch, 1 otherwise
ops/backlog_cli.mjs new "Title" --type BF        # a task by hand (MINT does this, then interviews you)
ops/backlog_cli.mjs type <id> EN                 # correct its type; the id keeps its prefix
ops/backlog_cli.mjs kind <id> feature           # set the kind; append the template's missing criteria (defaults: sharpen them)
ops/backlog_cli.mjs kind --untagged              # open tasks that fail the kind lint, and what each misses
ops/backlog_cli.mjs status <id> BLOCKED --reason "why"
ops/backlog_cli.mjs ac <id> AC2                  # mark one criterion done, in your worktree; --undo clears it
ops/backlog_cli.mjs route <id> ops --detail "why"   # route to the operator: product, ops or irreversible; --undo clears it
ops/backlog_cli.mjs done <id>                    # DONE, the file where it is; with available batch or session actuals
ops/backlog_cli.mjs list --json --origin via:einstein # open tasks from Einstein qualification
ops/backlog_cli.mjs actuals                      # closed tasks: mint estimate vs final scope and actuals; --json, --kind, --origin
ops/backlog_cli.mjs lint                         # every task file well formed (npm test runs it too)
```

`new` and MINT stamp each task with `origin`, who minted it: `{ by: operator }`, an agent in a batch run
(`{ by: agent, program, run, unit }`), a seedling or an Einstein qualification (docs/CONFIG.md, "The built-in
backlog", has every shape). An agent that `orbit drain` dispatched mints `origin: { by: agent, via: drain, drain: <drain-id> }`
(the loop exports `ORBIT_DRAIN_ID` to it; the drain id is the initiative's id in lower case). That stamp is what
folds the task into the drain's scope once its file is on `main`, and only that stamp does: docs/DRAIN.md, "Fold-in".
`list --json --origin via:drain` lists every drain's open mints, `--origin drain:<drain-id>` one drain's.

`delivery-map <id>` renders an initiative's delivery map on demand: the tasks its file names (every id in its
`depends_on` and every task file its body links to, by convention the EN- file's), each with id, title, status, points
and `depends_on` from the member's own file, found by id in `backlog/` or `backlog/archive/`, then a tally by status.
An unknown initiative exits 2; a member in neither folder is named as missing. The map is derived each time, so no
document commits a status snapshot of an initiative: a plan page in docs/ links the EN- file and names this command,
and closing a member edits only that member's file. Adding a member edits the EN- file once (its `depends_on` or a
link in its body), the one shared edit left; `tests/delivery-map.test.mjs` proves two sibling closes on two branches
merge without conflict and touch neither the EN- file nor docs/.

`backlog.requireSpec: true` holds open feature, bugfix, refactor and hook tasks without spec blocks (`spec_missing`);
Orbit enables it, while adopters default to warning-only readiness.

Dependencies normally require `DONE`. A task explicitly tagged `initiative-closure` accepts
`DONE` or `WONTFIX` for every `depends_on` edge: those edges declare initiative members,
not required implementations. Use the tag only when the closure's acceptance criteria
accept both terminal outcomes. Missing IDs and open members still block it, and other
hand-out holds and project adapter rules still apply. The member stays `WONTFIX` with its
reason in its own file. Remove the tag to restore the ordinary `DONE` requirement;
being an EN task or having kind `docs` does not opt in.

`ready <id>` computes readiness separately from lint and ownership/dependency checks. It refuses absent criteria,
missing or unknown kinds, required tags without checked coverage, verbatim placeholder check defaults from the
kind templates, blank check commands and expected exits outside integer 0–255. Optional manual criteria may omit
checks when they cover no required tag. Shell redirections and literal angle brackets remain valid. `--json`
returns `{ ok: true, data: { ready, unknown, reasons } }`, with reason codes and criterion IDs where applicable.
Lint still permits fresh drafts and kind retrofit defaults. Readiness checks structure; review decides whether a
check proves its criterion. Unattended dispatch drops tasks that fail readiness.

Tasks dispatched from Ops or `orbit dispatch --headless` capture `actuals` when `done` closes them, from the
harness's session record available at that moment. Ops identifies Claude through the calling process's ancestor
session record (`~/.claude/sessions/<pid>.json`), Codex through `CODEX_THREAD_ID`, and Mirror (Beam (Mirror)
dispatch, docs/OPS-MENU.md) through the launch record `ORBIT_MIRROR_RECORD` names in Mirror's environment, else the
worktree's own record under `<main>/.orbit/mirror/` while Mirror's lock (`orbit:session=mirror:<ms>`) holds the
worktree. Headless dispatch reads its own `run.json` and, for Codex, the `thread.started` event, checking the task
and worktree match. It never selects the newest unrelated session. Claude transcripts live under
`~/.claude/projects` (or `CLAUDE_CONFIG_DIR`); Codex rollouts under `~/.codex/sessions` (or `CODEX_HOME`); Mirror's
per-request usage in `~/.mirror/state.db`.

The block has `{ session, harness, model?, cost_usd?, usage?, context_pct? }`; `usage` holds the known `input`, `cache_creation`,
`cache_read` and `output` token counts. `harness` is `claude`, `codex` or `mirror`; a Mirror `session` is its 32-hex
conversation id. Mirror's `model` is the one its records name (the launch's when they name none or several), its
usage the four buckets summed once per record entry, and its cost always unknown. Claude uses the same deduplicating transcript reader and price table as
BATCH (`chain/usage.mjs`, `chain/prices.json`): dollars are a list-price estimate, absent for an unpriced model,
fast mode or incomplete counters. Codex's cumulative rollout counters are readable too: input excludes cached
input, and output and cache reads are recorded when available. Codex reports neither dollar cost nor cache
creation, so those fields stay absent. Missing counters stay absent for either provider; unknown is never zero.
`context_pct` is the last context reading available through `chain/context-pct.mjs` for Claude or Codex,
absent when unmeasured (including Mirror). An unreadable record reports unknown measurements and still closes the task. No readable session identity means
no new actuals. BATCH keeps its existing `{ run, unit, ... }` accounting and takes precedence.

A session's first task records its cumulative snapshot at closure, including earlier work in a resumed session;
work after `done` is not included. When a session closes several tasks, cost and each usage counter are the
session total less the sum of that counter already recorded for the same session and harness on other task
files in this checkout (including archives). An absent counter stays absent; an unknown prior counter or a
negative remainder makes that counter unknown, never zero. Repeating `done` excludes the task's own block
from subtraction, refreshing it without counting it twice. Another worktree may not see closes not yet merged;
this accounting cannot subtract those unseen blocks. Changing sessions replaces the previous session's block.
An interactive closer checks local headless dispatch history: if the task names another or unknown worker,
it writes no new actuals, even when that worker's transcript is readable. Existing actuals are retained; the
closer's harness, model, cost and usage are never borrowed for that worker. `actuals --json` exposes all recorded measurements;
`ledger --json` exposes cost and usage. For dispatched rows, the ledger derives `pr` and `outcome: accepted` from the archive landing
commit's merge or squash PR subject (`outcome_source: landed`); recorded BATCH values remain `unit`, and no
PR evidence leaves the fields and source null. `ledger --ci` optionally derives CI rounds and first-pass status
from executed GitHub test attempts. These values come from the ledger, never from `done` or a task-file backfill.
Run/unit and other fields unavailable from the session remain unknown. `done` records no
cycle for a dispatched session: Ops dispatch rows get their cycle from `ledger`, which measures it from the
session transcript's first timestamp to the commit that landed the archive move and marks it `cycle_source: landed`
([docs/CONFIG.md](../docs/CONFIG.md), the routing ledger).
