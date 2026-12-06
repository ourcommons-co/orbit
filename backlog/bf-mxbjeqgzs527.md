---
id: BF-MXBJEQGZS527
title: Fix unattended worktree cleanup strict probe, _ops_cache_build post-completion gap, and idle Ops TUI watcher backoff (#249)
type: BF
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-06
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`_wt_procs --strict` in `ops/agents.zsh` scopes `lsof` to `-u \"$UID\"` so `orbit wt clean --unattended` succeeds on real multi-daemon macOS and Linux hosts while still failing closed on missing self PID, `lsof` errors/stderr, or unreadable cwd rows; `ops/wt_autoclean.mjs` drains remaining eligible batches (bounded) on `phase === 'end'` while preserving single-run `orbit wt clean --unattended`'s 5-worktree cap; and `tests/ops-worktrees.test.mjs` passes including `'BF-249: _wt_procs --strict succeeds against real OS processes'` and `tests/drain.test.mjs` passes."
    check:
      command: 'zsh -n ops/agents.zsh && grep -q "BF-249: _wt_procs --strict succeeds against real OS processes" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs tests/drain.test.mjs'
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "`_ops_cache_build` in `ops/ops_menu.zsh` enforces a post-completion gap `max(_OPS_LOCAL_POLL * 1000, min(120000, 2 * duration_ms))` after `_ops_local_collect` finishes (and post-completion spacing for `_ops_remote_collect`), `ops/ops_view.sh` + `ops/ops_menu.zsh` back off background watchers after `${ORBIT_OPS_IDLE_SECONDS:-300}` seconds without operator interaction and wake promptly when `$_OPS_CACHE/active` updates (with `shellcheck -S warning ops/ops_view.sh` and `zsh -n ops/ops_menu.zsh` clean), and `tests/ops-ui.test.mjs` passes with `'BF-249: slow _ops_local_collect enforces post-completion gap'` and `'BF-249: idle ops menu backs off background watchers and wakes on activity'`."
    check:
      command: 'zsh -n ops/ops_menu.zsh && shellcheck -S warning ops/ops_view.sh && grep -q "BF-249: slow _ops_local_collect enforces post-completion gap" tests/ops-ui.test.mjs && grep -q "BF-249: idle ops menu backs off background watchers and wakes on activity" tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs'
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/wt_autoclean.mjs
    - kind: path
      ref: ops/ops_menu.zsh
    - kind: path
      ref: ops/ops_view.sh
  outputs:
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC1
    - kind: path
      ref: ops/wt_autoclean.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/ops-worktrees.test.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/ops_menu.zsh
      ac:
        - AC2
    - kind: path
      ref: ops/ops_view.sh
      ac:
        - AC2
    - kind: path
      ref: tests/ops-ui.test.mjs
      ac:
        - AC2
  effects:
    writes:
      - ops/agents.zsh
      - ops/wt_autoclean.mjs
      - ops/ops_menu.zsh
      - ops/ops_view.sh
      - tests/ops-worktrees.test.mjs
      - tests/ops-ui.test.mjs
      - tests/drain.test.mjs
    changes:
      - ops-view
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { harness: antigravity, session: 28d263b6-d8c2-4329-bfbf-8dec1251fbfa }
---

Closes #249.

Include a literal `Closes #249` line in the pull request body so merging closes GitHub Issue #249 automatically.

## Symptoms & Evidence
Leaving an idle `ops` TUI open after large drains produced a ~155 proc/s fork storm (~84% system CPU) and 65+ accumulated merged `.claude/worktrees/*` folders (`https://github.com/ourcommons-co/orbit/issues/249`). Three compounding causes are localized:

1. **`_wt_procs --strict` fails unconditionally on real macOS and Linux (`ops/agents.zsh:2237-2252`, `ops/wt_autoclean.mjs`):**
   - `~/.cache/orbit/wt-clean/*/cleanup.log` records `CLEAN UP (unattended): removed 0, kept 0, eligible remaining 0; refused: cwd process probe failed (missing self row or unreadable processes)` (`orbit wt clean --unattended exited 1`) on every launch and drain.
   - `ops/agents.zsh:2240-2249` runs unprivileged `lsof -n -P -a -d cwd -F pRcn` without `-u "$UID"` and also runs `ps -axo pid=,uid=` emitting `EXPECT <pid>` for every `$2 != uid` (`root` pid 1, `_windowserver`, system daemons). On real macOS, unprivileged `lsof` silently omits other-UID processes, triggering `!seen[p] -> bad=1`; on real Linux, `lsof` without `-u "$UID"` inspects `/proc/1/cwd` and emits `readlink: Permission denied`, also triggering `bad=1`.
   - Scope `_wt_procs --strict` to `-u "$UID"` (`LC_ALL=$utf8 lsof -n -P -a -u "$UID" -d cwd -F pRcn`) so only same-UID processes (which share access to operator/worker worktrees; worker-home isolation swaps `HOME`, not OS `UID`) are probed, while preserving fail-closed refusal when `lsof` exits nonzero or writes stderr, when `!seen[self]`, or when any returned `n` row is non-`/` or matches `Permission denied|readlink:|stat:`. Update `tests/ops-worktrees.test.mjs`'s `unattendedFixture` (`lsof` stub accepts `-u <uid>`; drop or adjust synthetic `foreign` UID expectation while keeping `sentinel`, `missing-lsof`, `lsof-error`, and `permission` fail-closed cases) and add a real-OS probe test `'BF-249: _wt_procs --strict succeeds against real OS processes'` invoking `_wt_procs --strict $$` against host `lsof`.
   - Also in `ops/wt_autoclean.mjs`, when `phase === 'end'` (drain-end `force: true`), repeat `orbit wt clean --unattended` in `run()` up to a bounded pass cap (e.g. 20 passes) while exit code is `0` and stdout reports `removed <R>` (`R > 0`) and `eligible remaining <N>` (`N > 0`), keeping single-invocation `orbit wt clean --unattended`'s 5-removal cap intact (`EN-MWEN50VCZALS` AC2) while retiring a large drain's full landed batch.

2. **Zero-gap 100%-duty-cycle loop in `_ops_cache_build` (`ops/ops_menu.zsh:611-655`):**
   - `local_at` is stamped when `_ops_local_collect` starts (`line 646`), not when it finishes (`line 631`). Whenever `_ops_local_collect` takes `>= _OPS_LOCAL_POLL` (`10s`, which happens as soon as 50+ worktrees accumulate), `now - local_at >= 10000` is immediately true on the very next 1s tick after completion, re-spawning `_ops_local_collect` with 0 ms idle gap (`~155 proc/s`).
   - Stamp `local_done_at` when `_ops_local_collect` finishes and require `now - local_done_at >= max(_OPS_LOCAL_POLL * 1000, min(120000, 2 * last_local_duration_ms))` before starting the next local collection (and similarly measure `remote_done_at` post-completion for `_ops_remote_collect`).

3. **Idle TUI background watcher backoff (`ops/ops_menu.zsh`, `ops/ops_view.sh`):**
   - Record operator activity in `$_OPS_CACHE/active` (initialized at `_ops_cache_start`, refreshed on `focus`, `navigate`, `pick`, `lens`, and `_ops_run` return without invoking `node` on `ops_view.sh`'s cursor path — keep `sh`/builtin file touch or mtime only).
   - When `(now_sec - active_mtime) >= ${ORBIT_OPS_IDLE_SECONDS:-300}`, step down `_ops_cache_build` local/remote intervals and the background watchers (`_ops_worktrees_watch`, `_ops_mq_watch`, `_ops_tokens_watch`, `_ops_load_watch`, `_ops_einstein_watch`) to `${ORBIT_OPS_IDLE_POLL:-120}` seconds while sleeping in short slices so refreshing `$_OPS_CACHE/active` wakes polling promptly on operator interaction.

## Root-cause hypothesis (before fix)
1. `_wt_procs --strict` (`ops/agents.zsh:2237-2251`) invokes unprivileged `lsof -n -P -a -d cwd -F pRcn` without `-u "$UID"` and requires every other-UID PID from `ps -axo pid=,uid=` to appear in `lsof`'s output (`EXPECT <pid>` -> `!seen[p] -> bad=1`). On any real macOS or Linux host running root/system daemons, unprivileged `lsof` omits or cannot read other-UID cwds, causing `_wt_procs --strict $$` and `orbit wt clean --unattended` to fail closed unconditionally; additionally, `ops/wt_autoclean.mjs:50-61` executes `orbit wt clean --unattended` only once even on `phase === 'end'`, leaving >5 eligible worktrees behind after large drains.
2. `_ops_cache_build` (`ops/ops_menu.zsh:610-659`) stamps `local_at` at start (`line 646`) and checks `now - local_at >= _OPS_LOCAL_POLL * 1000` (`line 644`) and similarly checks `now - remote_at >= _OPS_RECHECK * 1000` (`line 650`), so any `_ops_local_collect` lasting >= 10s (or `_ops_remote_collect` lasting >= 60s) immediately re-launches on the next 1s tick with 0 ms post-completion gap.
3. Neither `ops/ops_view.sh` nor `ops/ops_menu.zsh` tracks operator activity (`$_OPS_CACHE/active`), and `_ops_cache_build` plus `_ops_worktrees_watch`, `_ops_mq_watch`, `_ops_tokens_watch`, `_ops_load_watch`, and `_ops_einstein_watch` sleep at fixed active intervals indefinitely when the Ops menu sits idle.

Falsifiable predictions (confirmed by failing reproduction tests against parent commit before code edits):
- Running `_wt_procs --strict $$` against host `lsof` fails with exit status 1 on this macOS host; `ops/wt_autoclean.mjs --run <main> <log> end` stops after 1 invocation even when stdout reports `removed 5, kept 0, eligible remaining 7`.
- Running `_ops_cache_build` with a slow `_ops_local_collect` taking 12s starts the next collection immediately (<= 1s gap) instead of enforcing `max(10000, min(120000, 2 * 12000)) = 24000ms` post-completion.
- Running the Ops menu watchers with `$_OPS_CACHE/active` aged past `ORBIT_OPS_IDLE_SECONDS` continues polling at active cadence instead of backing off to `ORBIT_OPS_IDLE_POLL` and waking when `ops_view.sh focus` refreshes `$_OPS_CACHE/active`.

## Root cause, evidence, and fix
1. **Unconditional `_wt_procs --strict` failure and single-pass drain-end cleanup (`ops/agents.zsh`, `ops/wt_autoclean.mjs`):**
   - *Repro before fix:* `node --test --test-name-pattern="BF-249:" tests/ops-worktrees.test.mjs tests/drain.test.mjs` failed with `RC=1` (`'1' !== '0'`) on host `_wt_procs --strict $$` and `1 !== 3` on `ops/wt_autoclean.mjs --run ... end`.
   - *Cause:* `ops/agents.zsh:2240-2249` ran unprivileged `lsof -n -P -a -d cwd -F pRcn` without `-u "$UID"` while expecting every non-self-UID PID from `ps -axo pid=,uid=` to appear in `lsof`'s output, which always failed closed on real macOS/Linux hosts running root and system daemons. `ops/wt_autoclean.mjs:50-61` also invoked `orbit wt clean --unattended` once regardless of `phase`.
   - *Fix:* Scoped `_wt_procs --strict` to `LC_ALL=$utf8 lsof -w -n -P -a -u "$UID" -d cwd -F pRcn` (`-w` suppresses benign Linux mount-table `WARNING: can't stat()` messages on tracefs/fuse/overlay that otherwise caused `[[ -s $errors ]]` refusal on Ubuntu CI run 47643612644), removed the cross-UID `ps` expectation while retaining fail-closed checks on nonzero exit, non-empty stderr, missing self PID, and non-`/` or permission-error `n` rows. Updated `ops/wt_autoclean.mjs` so `phase === 'end'` repeats `orbit wt clean --unattended` up to 20 passes while exit is 0 and stdout reports `removed <R>` (`R > 0`) and `eligible remaining <N>` (`N > 0`), keeping single-run 5-worktree capping intact.
2. **Zero-gap `_ops_cache_build` loop (`ops/ops_menu.zsh`):**
   - *Repro before fix:* `BF-249: slow _ops_local_collect enforces post-completion gap` failed with `post-completion gap after 12s run must be >= 24000ms, got 1000ms` (re-started immediately after completion at `t+13s`).
   - *Cause:* `_ops_cache_build` checked `now - local_at >= _OPS_LOCAL_POLL * 1000` (and `now - remote_at >= _OPS_RECHECK * 1000`) against start times instead of completion times.
   - *Fix:* Stamped `local_done_at` and `remote_done_at` upon completion, computed `local_dur = max(0, local_done_at - local_at)`, and enforced `now - local_done_at >= max(_OPS_LOCAL_POLL * 1000, min(120000, 2 * local_dur))` and `now - remote_done_at >= _OPS_RECHECK * 1000` (raised to `ORBIT_OPS_IDLE_POLL * 1000` while idle).
3. **Idle Ops TUI watcher backoff (`ops/ops_view.sh`, `ops/ops_menu.zsh`):**
   - *Repro before fix:* `BF-249: idle ops menu backs off background watchers and wakes on activity` failed because `ops_view.sh focus` did not refresh `<cache>/active` and watchers polled continuously at active cadence.
   - *Cause:* No operator activity timestamp existed and background watchers slept fixed active intervals.
   - *Fix:* Initialized `$_OPS_CACHE/active` in `_ops_cache_start`, refreshed it using POSIX sh/zsh builtins on `focus` (excluding `load`/`reload`/`reload-sync`/`start` and `restore`), `pick`, `navigate` (excluding `restore`), `lens`, `_ops_toggle_unavailable`, and `_ops_run` return; added `_ops_is_idle`, `_ops_sleep`, and `_ops_watch_wait` so `_ops_cache_build`, `_ops_worktrees_watch`, `_ops_mq_watch`, `_ops_tokens_watch`, `_ops_load_watch`, and `_ops_einstein_watch` step down to `${ORBIT_OPS_IDLE_POLL:-120}` seconds after `${ORBIT_OPS_IDLE_SECONDS:-300}` seconds of inactivity and wake promptly on activity.

## Sibling audit
Searched all callers of `lsof`, `ps -axo pid=,uid=`, and background polling loops across `ops/`, `lib/`, `plugin/`, and `bin/`. Other `lsof` callers (`ops/agent_holds.mjs`, `ops/load.mjs`, `ops/tab_status.mjs`, `ops/ops_menu.zsh:_index_lock_ok`, `ops/agents.zsh:_wt_whois`) already scope by explicit `-p <pids>` or ignore other-UID stderr cleanly; non-strict `_wt_procs` discards stderr and is pinned by `tests/ops-worktrees.test.mjs`; no other start-time zero-gap polling loop was found. No found-work tasks needed.

## Agent decisions
- Agent decision (2026-12-06, yolo): Use zsh builtin `zselect` inside `_ops_sleep` when `sleep` is not overridden as a shell function, falling back to `sleep` otherwise. Why: avoids spawning external `/bin/sleep` processes during short-slice idle waits (0 forks/s while idle) while keeping fake-clock test doubles that override `sleep()` working unchanged. Alternatives: always call external `sleep 1` (rejected: still spawns ~6 `/bin/sleep` processes per second across idle watchers); sleep the full `ORBIT_OPS_IDLE_POLL` interval in one call (rejected: fails to wake promptly on operator interaction).
- Agent decision (2026-12-06, yolo): Treat an absent `<cache>/active` file as active in `_ops_is_idle` while always initializing it in `_ops_cache_start`. Why: preserves standalone `_ops_cache_build` unit test harnesses that construct a bare cache folder without calling `_ops_cache_start`, while real Ops menu sessions always track idle time from launch. Alternatives: treat missing `active` as idle (rejected: breaks standalone cache-worker tests by immediately backing off to 120s); create `active` lazily inside `_ops_is_idle` (rejected: mutating state inside a read predicate hides missing initialization bugs).
