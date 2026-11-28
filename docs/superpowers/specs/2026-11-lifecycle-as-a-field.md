# Backlog lifecycle as a field: a closed task stays where it is

Date: 2026-11-03. **Status: built; landed as T-MW07I8PZ6KTR (2026-11-03).** The consumer table below was the
work list; each row's "Proposed" column is what the backlog CLI and its consumers do now.

[Documentation index](../../README.md)

## Decision

Operator decision (2026-11-03): `status` in a task's front matter is the only lifecycle signal. `ops/backlog_cli.mjs
done` (and every other close) stops moving the file into `backlog/archive/`. The existing `backlog/archive/`
folder becomes frozen history: nothing is added to it, nothing leaves it, and the 718 files there are not migrated.
Considered: keep the move but defer it to a periodic sweep (rejected: it only postpones link rot and keeps the
modify/delete conflict); keep the move and resolve links by id in CI (rejected as sufficient: it fixes what CI calls
valid, not what a reader's Markdown renderer follows; it stays useful as T-MW01MN0WF7C3 for the frozen archive).

## Why

Three costs trace to the move, found while investigating the merge conflict between PR #1033 and PR #1030
(2026-11-03; RCA in the memory note `archive-link-repoints` and PR #1044):

- **Reader-link rot.** A link to `backlog/<id>.md` written while the task is open dangles once it closes. The docs
  link check follows the move (BF-MV8SEEILENRK), so CI stays green while a reader clicks into a missing file.
  Rewriting citing documents was rejected in that task because some carry hash-pinned evidence.
- **Modify/delete conflicts.** A branch that edits a task main has closed hits a modify/delete conflict on merge
  (project map: PHB24EDEEB945FE147E153-S1-ARCHIVED_TASK_MODIFY_DELETE_CONFLICT).
- **The repoint habit.** Agents see the moved file, assume links broke, and rewrite them in the same sibling lists
  every closing PR edits. That produced the adjacent-line conflict.

What the move buys is small: `backlog/` lists only open tasks (50 files today against 718 closed). No CLI path
relies on that; `readTasks` reads both folders and every open-work path filters by status. The human view is the
BACKLOG menu and `orbit backlog list`, not `ls`.

## Every consumer of location as state

Verified against the tree at 1e098c07. A consumer marked *reads both* needs no change.

| Consumer | Today | Proposed |
|---|---|---|
| `setStatusUnlocked`, `ops/backlog_cli.mjs` ~661-667 | sets status, then renames into `archive/` when closed | sets status only; no rename |
| Lint invariant, `ops/backlog_cli.mjs` ~286 | closed ⇔ in `archive/` | a file in `archive/` must be closed (frozen history: the lint refuses a new or reopened file there); a closed file may sit in either folder |
| `archiveLandings`, `ops/backlog_cli.mjs` ~1105 | the first-parent commit that **added** a file under `archive/` gives the ledger's landing time and `pr` | the first-parent commit whose change **set a closed status** on the file (`git log --first-parent -G'^status: (DONE\|WONTFIX)' --name-status`), newest wins; a committed reopen clears it as today. Must produce identical results over the existing archive before `done` changes (the equivalence test below) |
| `ops/acceptance_evidence.mjs` ~350-352 | CI finds tasks a change closes as files **added under `archive/`** between base and head | tasks whose status is closed at head and was open (or absent) at base; `backlog_cli.mjs show` at both commits, or `git diff -G` over `backlog/` |
| CI scope, `.github/workflows/test.yml` ~91-97 and `chain/base-verdict.mjs backlog-only` | a backlog-only change is one whose files all sit under `backlog/` | unchanged: a status edit is a backlog file edit |
| Project-map intake, `ops/design_map_project.mjs` ~91-100 (docs: DESIGN-MAP.md "Project map sources") | a source is a `task` when its path starts with `backlog/archive/` | a source is a `task` when its front-matter status is closed, in either folder |
| `lib/backlog-index.mjs` ~77, `readTasks` ~226, id uniqueness ~603, history paths ~882/~932 | read both folders | reads both (unchanged) |
| Tests that hardcode `archive/` paths (`tests/operator-docs.test.mjs`, `tests/program-spec.test.mjs`, `tests/voyager-design.test.mjs`) and the backlog-CLI tests that assert the move | path-based | id-based (`taskPath`, T-MW01MN0WF7C3) and status-based |
| Docs: `backlog/README.md` 9 and 40, `docs/AGENT-REFERENCE.md` 26 and 98, `docs/CONFIG.md` 195, `docs/BATCH.md` 326, `docs/DESIGN-MAP.md` 1630 | describe the move | describe status as the lifecycle and `archive/` as frozen history |

Not listed: manual-only experiments under `experiments/` that derive a task's state from its path; they are not shipped paths and follow the same rule when next run.

Not affected: the docs link check's archive fallback stays (it still serves the 718 frozen files); BACKLOG and
`orbit backlog list` already filter by status; `orbit backlog new` already checks both folders for id collisions.

## Migration: none

The 718 archived files stay put. Their links, their landing history and the project-map entries built from
them keep working through the same both-folder reads that exist today. A reopen of an archived task is the one
case that changes: today it moves the file back; proposed, the lint refuses an open status inside `archive/`, so
reopening an archived task first moves it out with `git mv` in the same commit (`backlog_cli.mjs status` does that
move, the one direction it keeps), after which it never moves again.

## Equivalence test before the switch

The landing-evidence rewrite is the only behaviour change with downstream consumers (the acceptance ledger and
CI evidence). The build lands it first, behind a test that runs both the path-based and the status-based
derivation over this repository's real history and asserts the same `{file: {at, pr}}` map for every archived
file, then flips `done`. If equivalence cannot be made to hold for the existing archive, the fallback is a periodic
sweep (status on `done`, a later backlog-only PR moves closed files), which keeps `archiveLandings` as it is.

## Acceptance for the build (T-MW07I8PZ6KTR)

- Two sibling tasks closed on two branches cut from the same base merge without conflict and touch no shared
  file.
- A branch that edits a task main has since closed merges with a content conflict at worst, never modify/delete.
- The landing map derived from status equals the one derived from archive additions over the real history.
- `ops/acceptance_evidence.mjs` records criteria for a task closed in place.
- The project map's intake classifies a closed task outside `archive/` as a task source.
- The lint refuses an open status inside `archive/` and accepts a closed status outside it.
