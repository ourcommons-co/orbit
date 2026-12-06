---
id: BF-MXBJEQGZS527
title: Fix unattended worktree cleanup strict probe, _ops_cache_build post-completion gap, and idle Ops TUI watcher backoff (#249)
type: BF
status: TODO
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
    covers: regression-test
    text: "`_wt_procs --strict` in `ops/agents.zsh` scopes `lsof` to `-u \"$UID\"` so `orbit wt clean --unattended` succeeds on real multi-daemon macOS and Linux hosts while still failing closed on missing self PID, `lsof` errors/stderr, or unreadable cwd rows; `ops/wt_autoclean.mjs` drains remaining eligible batches (bounded) on `phase === 'end'` while preserving single-run `orbit wt clean --unattended`'s 5-worktree cap; and `tests/ops-worktrees.test.mjs` passes including `'BF-249: _wt_procs --strict succeeds against real OS processes'` and `tests/drain.test.mjs` passes."
    check:
      command: 'zsh -n ops/agents.zsh && grep -q "BF-249: _wt_procs --strict succeeds against real OS processes" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs tests/drain.test.mjs'
      expected_exit: 0
      timeout_s: 300
  - id: AC2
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
