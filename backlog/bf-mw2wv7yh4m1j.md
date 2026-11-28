---
id: BF-MW2WV7YH4M1J
title: "Orbit's own read commands lose their log or fail inside a seedling: the design-map query log and the backlog-state cache need a writable place"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With the project's main checkout read-only to the process, as in a seedling's sandbox, orbit design-map search no longer prints query log unavailable with EPERM and the row is not lost: it is written to a place the session can write that the task chooses and records (it gives the sandbox no new write permission inside the main checkout, a worktree or the brainstorm space), and the host collects it into the project's log. A test runs the search over a fixture project whose .orbit folder is read-only and asserts the row arrives in the project's log after the collection step."
    check:
      command: "node --test tests/design-map.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "With an unwritable cache folder, node ops/backlog_state.mjs associations --fresh answers from a fresh read and exits 0 instead of failing with EPERM on chmod; a test pins it with a read-only cache folder."
    check:
      command: "node --test tests/backlog-state.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.85875, session: f0af0a2f-ecf0-44bd-b568-3f92be38c777, usage: { input: 50, cache_creation: 154058, cache_read: 2730430, output: 54000 }, context_pct: 16.9 }
---

Two of Orbit's own read commands write beside what they read, and a seedling's sandbox refuses the write
(`sandboxFilesystem`: the main checkout is denied and only the ideas folder and the backlog dir are allowed):

- `orbit design-map search` appends each query to `<main checkout>/.orbit/design-map-queries.jsonl`
  (ops/design_map_log.mjs). In a seedling it prints `design-map: query log unavailable: EPERM: operation not
  permitted, open '<main checkout>/.orbit/design-map-queries.jsonl'` and carries on: 13 tool results in 12 of 18
  Claude seedlings, every seedling that searched. The search works; the observation is lost, so the queries asked
  while shaping work never reach the studies that read the log.
- `node ops/backlog_state.mjs associations --repo <main checkout> --fresh` failed outright in one seedling:
  `backlog-state: EPERM: operation not permitted, chmod '~/.cache/orbit/backlog-state'`.

Root-cause hypothesis to confirm with the regression tests: both commands assume their log or cache path is
writable; the first degrades with a warning, the second does not degrade. EN-MW2WV7LZXPG6 moves a seedling's
design-map searches to the host, where the log is writable; this task covers the CLI path and the cache, which stay.

If the fix gives a seedling any new writable path, it is a security change and the operator reviews this task's pull
request personally.

Found by BF-MVXIJKLGUCDF's review of the seedling sandbox (docs/research/seedling-sandbox.md, which ranks this task among its follow-ups).

## Cause and fix

Reproduced on the parent commit under Seatbelt, with the main checkout's `.orbit` and `~/.cache/orbit` denied:
`orbit design-map search` printed `design-map: query log unavailable: EPERM: ... open '<main>/.orbit/design-map-queries.jsonl'`,
and `node ops/backlog_state.mjs associations --repo <main> --fresh` printed
`backlog-state: EPERM: operation not permitted, chmod '~/.cache/orbit/backlog-state'` and exited 1. The two new
`associations --fresh` tests failed the same way before the fix.

Hypothesis, confirmed: both commands assume their log or cache path is writable. `createQueryLogger`
(`ops/design_map_log.mjs`) had no other place for a row, so it warned and dropped it. `snapshot` (`lib/backlog-state.mjs`)
called `statePaths()` through `ensureObserver`, which prepares the state directory with `mkdirSync` and `chmodSync`
and lets the refusal end the command, even though a bounded direct read needs no state directory. Refuting evidence
would have been a search whose row was still lost, or `associations --fresh` still failing, once a writable place or
a direct read existed. Neither happened.

Fix:
- A refused log write (EACCES, EPERM, EROFS) appends the row to `<ideas>/design-map-query-spool-<log hash>`. The host
  moves it into `designMap.log`: `orbit design-map collect-log`, which a seedling's tab runs after the agent exits,
  and any search that can write the log. Collection validates what a sandboxed session wrote.
- `snapshot` takes its existing bounded direct read when the state directory refuses a write. A state directory that
  is not this user's still fails.

Seatbelt probe after the fix, with the seedling's rules copied (main checkout and `~/.cache/orbit` denied, ideas
folder writable for `.md` and dotless names): the search printed no warning and wrote the spool; `collect-log` inside
the sandbox was refused on its rename and left the spool in place; `associations --fresh` answered and exited 0; on the
host `collect-log` reported 1 row, the log grew by 1 row and the ideas folder was empty.

The place chosen, and why this is not a security change: the spool is in the ideas folder, already in `allowWrite` for
Claude and in the Codex profile, under a dotless name that `markdownOnlyDenies` lets through (the sandbox study records
this: "any `.md` or dotless file"). `sandboxFilesystem`, `claudeSettings`, `codexArgs` and `codexFilesystem` are
unchanged, so a seedling gains no writable path.

Agent decision (2026-11-05, yolo): spool rows to a dotless file in the project's ideas folder. Why: every seedling can already write it, on both agents, so no sandbox rule changes and the host can find it from the project's config. Alternatives: `$TMPDIR` (rejected: Claude's sandbox temp folder differs from the host's, and a Codex profile has none, BF-MW2WV7DAYZPC); a new allowWrite folder under `~/.cache/orbit` (rejected: a new writable path, so a security change for a best-effort log).

Agent decision (2026-11-05, yolo): collect at the seedling's exit and on any search that can write the log, not in a Claude hook. Why: it follows the host steps already appended after the agent, covers both agents, and a tab closed early still gets collected. Alternatives: a SessionEnd hook in `claudeSettings` (rejected: Claude-only, and it changes a function the sandbox study reserves for operator review); collecting only in readers of the log (rejected: `harness-observations` and the studies would each need the step, and a row would wait until a reader ran).
