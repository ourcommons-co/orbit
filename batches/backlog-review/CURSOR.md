# Cursor: backlog-review

Run backlog-review-2026-10-05. Last unit done: 4 (`kind-templates`), branch feat/backlog-review-unit-4. All four units done.

## Tasks

- T-MUV5RY7D8T3N (/unblock): DONE, closed in unit 1's PR. New: `ops/unblock_queue.mjs` (pure `queue(ledger)` and
  CLI), `ops/unblock.mjs` (cuts or reuses `chore/refresh-unblock-<date>`), `plugin/commands/unblock.md`, BACKLOG's
  ctrl-u key (`_backlog_unblock` in `ops/backlog.zsh`), docs (OPS-MENU BACKLOG, README, plugin.json).
- T-MUV5KYG5H3L3 (blocker map): DONE, closed in unit 2's PR. New `ops/backlog_map.mjs` (pure `blockerMap(rows)`,
  `classify`, `mapText`), `backlog_cli.mjs map [--json]`, the BACKLOG `map` lens (after blocked), the optional
  `unblock: { kind, effort }` task field, and the mint brief's line asking for it.
- T-MUV5SC56O328 (type prefix): DONE, closed in unit 3's PR. `TYPES` (AR DB BF NF EN CH DO RS T), `TASK_ID`,
  `TASK_FILE`, `taskIdsIn` and `setType` in `ops/backlog_cli.mjs`; `new --type`, `type <id> <CODE>`, `list --type`.
- T-MUV5TF88XFS5 (kind templates): DONE, closed in unit 4's PR. `templates/kinds/` (feature, bugfix, refactor, docs,
  hook, ops-view), `ops/templates.mjs`, lint enforcement, both briefs, docs/TEMPLATES.md.
- Left: none of the plan. Dropped: none.

## What the next unit must know

- CI changed (`.github/workflows/test.yml`): `push` now runs on `main` only (pull requests still run on every
  branch). A `scope` job decides backlog-only; a PR touching only `backlog/` runs the `backlog` job (lint) and
  skips `test`; any other PR runs the full `test` matrix as before. `tests/ci-workflow.test.mjs` pins both paths.
  A code PR's `gh pr checks` now lists `scope` (pass), `backlog` (skipped) and the two `test` jobs.
- Tooling the run uses changed in unit 2, backward compatible: `rowOf` adds `unblock` (null when absent), `lint`
  rejects a malformed `unblock` (only when present), `backlogOf` also returns `operator`, and the CLI gains `map`.
  `LENSES` is now ready, me, flight, blocked, map, all; `counts()` has a `map` key (the menu row's `countsLine` is
  unchanged). The OPS-MENU anchor is now `#backlog-the-backlog-in-six-lenses` (lib/operator-help.mjs follows).
- Unit 3 changed the tooling too, backward compatible: ids are `<CODE>-<12>` and every `T-` id still parses. Every
  JS matcher imports `TASK_ID`/`TASK_FILE`/`taskIdsIn`/`TYPES` from `ops/backlog_cli.mjs` (chain/plan-check,
  chain/run, chain/backlog_records, ops/stranded_tasks, ops/task_brief, ops/backlog_view, ops/clean_view);
  agents.zsh mirrors the codes in `_task_codes` (pinned by tests/ops-tooling.test.mjs). `rowOf` adds `type`
  (default: the id's prefix); `counts()` adds `types`; `list`'s text gains a type column after the id. A new
  code goes in `TYPES` and `_task_codes` together.
- Unit 4 changed lint: an open task with criteria must name a known `kind`, and each of the kind's required tags must
  be covered (`covers`) by a criterion with a check. Unit 4 tagged every open task then (T-MUVYS2RONGP4,
  T-MUVZ3RZRJP6W, T-MUVZAAOTUCQ5, T-MUVZAARE8429 and itself). A task minted before this landed, such as one in an
  open mint PR, fails lint (and `npm test`) until it is tagged the same way; a project using Orbit's built-in
  backlog CLI must tag its open tasks too.
- Earlier note (kept for reference): the `unblock` and `type` fields are taken; keep `type`, `kind` and `covers` distinct from it. Unit 4's
  "kind" is the task kind, not `unblock.kind`. A new runtime file under ops/, lib/, chain/ or plugin/ needs a row in
  `tests/fixtures/review-coverage.json` and `docs/REVIEW.md` (R16), or CI fails while a local run with the file
  still untracked passes.
- Running `npm test` from inside a chain agent fails ~20 chain tests (plan-check, start, run): the agent's
  `CHAIN_*`/`ORBIT_*` environment leaks into them. It fails on `main` too. Run the suite as
  `env -i HOME="$HOME" PATH="$PATH" TMPDIR="$TMPDIR" npm test` (405/405 pass), as CI sees it.
