---
id: BF-MXCJX4Q04RVP
title: "Fix R4 literal pause in independent-seat load-slot test on PR #301"
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With `tests/independent-seat.test.mjs` present from PR #301 and its load-slot holder timeout raised to >= 30000 ms (`HANG_MS`), `tests/no-clock-coordination.test.mjs` and `tests/independent-seat.test.mjs` both pass."
    check:
      command: test -f tests/independent-seat.test.mjs && node --test tests/no-clock-coordination.test.mjs tests/independent-seat.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/no-clock-coordination.test.mjs
  outputs:
    - kind: path
      ref: tests/independent-seat.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/independent-seat.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { harness: antigravity, session: f276aa7c-d8e8-4789-a3e1-fa30958c5408 }
---

PR #301 (commit 041bc4451fca1b82df71b11fab48de84f5872198 for T-MW30UALEB0FT) passed 5/6 Ubuntu shards and 1,138/1,139 tests in Ubuntu shard 5, failing only R4 in tests/no-clock-coordination.test.mjs:340 (`tests/independent-seat.test.mjs:891: literal pause of 15000 ms (setTimeout(() => {}, 15000))`, run 47719516635, job 146303735036). Per tests/no-clock-coordination.test.mjs:45, a killed load-slot holder process must use >= HANG_MS (30000 ms, e.g. 60000) rather than 15000.

## Implementation steps
1. Fetch and merge PR #301 into your branch (`git fetch origin feat/t-mw30ualeb0ft-independent-seat-a-hidden-one-pass-revie && git merge --no-edit origin/feat/t-mw30ualeb0ft-independent-seat-a-hidden-one-pass-revie`) so HEAD is a fast-forward descendant of PR #301.
2. Reproduction check: confirm `node --test tests/no-clock-coordination.test.mjs` fails naming `tests/independent-seat.test.mjs:891` before editing.
3. In `tests/independent-seat.test.mjs:891`, change `setTimeout(() => {}, 15000)` to `setTimeout(() => {}, 60000)` (>= HANG_MS, killed by SIGTERM on line 902).
4. Verify `node --test tests/no-clock-coordination.test.mjs tests/independent-seat.test.mjs tests/env-isolation.test.mjs` passes 0.
5. Mark AC1 and close this task (`ops/backlog_cli.mjs ac <id> AC1 && ops/backlog_cli.mjs done <id>`), commit, and fast-forward push directly to PR #301 (`git push origin HEAD:feat/t-mw30ualeb0ft-independent-seat-a-hidden-one-pass-revie`) so PR #301 turns green in place and auto-merges both T-MW30UALEB0FT and this task cleanly. Ensure `gh pr merge 301 --auto --merge --delete-branch` remains queued and update PR #301 body `## CI attempts`. Do not open a duplicate PR if PR #301 is still OPEN.

## Root cause and reproduction

- **Reproduction (before fix)**: On merge commit `053c07097ba80c310ae5e3adbb4b6647aba160e3` (merging `origin/feat/t-mw30ualeb0ft-independent-seat-a-hidden-one-pass-revie` `041bc4451fca1b82df71b11fab48de84f5872198` into `main` `ac24c6c`), running `node --test tests/no-clock-coordination.test.mjs` exited 1 with 1/37 failed:
  `tests/no-clock-coordination.test.mjs:340` (`R4: no test coordinates by the wall clock`) returned `['tests/independent-seat.test.mjs:891: literal pause of 15000 ms (setTimeout(() => {}, 15000))']` instead of `[]`.
- **Root-cause hypothesis**: In `tests/independent-seat.test.mjs:891`, the load-slot holder child process uses `setTimeout(() => {}, 15000)` to stay alive until killed by `holder.kill('SIGTERM')` on line 902 (and `t.after` on line 894). Under `tests/no-clock-coordination.test.mjs:43-45,65`, any literal pause in `[PAUSE_MS (500), HANG_MS (30_000))` is rejected as wall-clock coordination; a killed hang stand-in must use a duration `>= HANG_MS` (`30_000` ms, e.g. `60000`).
- **Fix and confirming evidence**: Changed `setTimeout(() => {}, 15000)` to `setTimeout(() => {}, 60000)` on `tests/independent-seat.test.mjs:891`. At `60000` ms (`>= HANG_MS`), `coordinatingPauses()` treats the killed holder timer as a hang stand-in rather than wall-clock coordination, while the holder still synchronizes via `readyMarker` and is reaped by `SIGTERM`. Verified post-fix: `test -f tests/independent-seat.test.mjs && node --test tests/no-clock-coordination.test.mjs tests/independent-seat.test.mjs tests/env-isolation.test.mjs` exited 0 (55/55 passed, including `R4: no test coordinates by the wall clock` and the `AC3` load-slot concurrency-cap test), and `node --test tests/socrates.test.mjs tests/socrates-panel.test.mjs tests/config.test.mjs tests/scan.test.mjs tests/static-safety.test.mjs tests/changelog-fragments.test.mjs` exited 0 (152/152 passed).
- **Sibling check**: Inspected all timers in `tests/independent-seat.test.mjs`, `tests/config.test.mjs`, and `tests/socrates.test.mjs`, plus full `discoverSources()` scan in `tests/no-clock-coordination.test.mjs`. The other hang stand-ins (`tests/independent-seat.test.mjs:118`, `tests/independent-seat.test.mjs:171`, `tests/socrates.test.mjs:768`) already use `30000` (`>= HANG_MS`), and the readiness poll at `tests/independent-seat.test.mjs:897` uses `40` ms (`< PAUSE_MS`) inside a bounded `Date.now() < deadline` loop. No siblings found.
- **CI fix round (run `47725581609`, shard 6)**: `tests/independent-seat.test.mjs:868` (`AC3` load-slot test) failed in teardown with `ENOTEMPTY: directory not empty, rmdir '/tmp/orbit-seat-test-yobEhg'` (`tests/independent-seat.test.mjs:239`). Cause: line 902 called `holder.kill('SIGTERM')` without awaiting `holder`'s exit, and `makeSeatFixture` registered `rmSync(root)` before the test's `t.after`, so `rmSync(root)` raced `ops/load.mjs`'s detached `--slot-supervisor` writing `released` to `events.jsonl` and cleaning `holder.json`/`gate` inside `f.root`. Fix: added `onCleanup` before `rmSync(root, { recursive: true, force: true, maxRetries: 3 })` in `makeSeatFixture`, awaited `holder`'s `close` (with bounded 5 s `SIGKILL` escalation and `endGroups` fallback for any lingering `holder.json` pid) in `stopHolder()`, and verified 82/82 tests across `no-clock-coordination`, `static-safety`, `env-isolation`, and `independent-seat` plus 5 consecutive load-slot runs passing cleanly.
- **Found work**: `T-MXCKNL54UFME` — Stop router-launch-sites R1 teardown racing bounded-recovery dispatch monitor (observed on CI run `47725581609`, shard 5, `tests/router-launch-sites.test.mjs:678`, `ENOTEMPTY` in `tests/helpers/router-site.mjs:18`; unrelated to PR #301).
