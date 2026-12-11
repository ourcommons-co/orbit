---
id: EN-MXENJKBL1C0J
title: Replace Ops bugbash approve text dump with an ops_fzf review TUI, heal Ops TTY termios, and accept re-typed T-* BF mints
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: _ops_tty_sane in ops/ops_menu.zsh is gated on [[ -t 0 && -t 1 ]] so piped tests never mutate a parent controlling terminal, snapshots _OPS_TTY_BASE at ops() entry before repairing flags so caller control characters (such as werase and erase) survive, and restores cooked interactive flags (icrnl onlcr opost isig icanon echo) at _ops_menu_step, after _ops_run, on _ops_terminal, and before _ops_bugbash_approve; proved by a pseudo-terminal (python3 pty) regression test after child exit plus a piped non-TTY no-op test.
    check:
      command: grep -q '_ops_tty_sane' ops/ops_menu.zsh && node --test tests/ops-bugbash.test.mjs && zsh -n ops/ops_menu.zsh ops/bugbash.zsh
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: ops/bugbash_view.mjs provides pure read-only review subcommands (review-state, review-rows, review-detail wrapped to <= width columns with ANSI stripped from plan text, and canonical scratch-file review-edit toggle/points/policy/reset-policy/can-approve/args) while keeping unminted approval.json runs visible in awaitingApproval as resume pending mint; _ops_bugbash_approve in ops/bugbash.zsh runs --cross-check through _ops_run when needed, drives an ops_fzf --mode view --size wide --wrap no review screen with isolated producer stdio, in-place space reload-sync toggle, points/policy sub-pickers, --plan-sha256 TOCTOU verification on --approve, recorded-edits resume for unminted approvals, and a clean terminal fallback when fzf is absent (tested with a PATH fzf stub so CI exercises the TUI path).
    check:
      command: grep -q 'review-rows' ops/bugbash_view.mjs && grep -q 'ctrl-y' ops/bugbash.zsh && node --test tests/ops-bugbash.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "ops/bugbash_approve.mjs repairs cooked TTY flags before interactive(), uses terminal: Boolean(input.isTTY && output.isTTY) with a close-wired AbortController so Return (\\r), Ctrl+C, Ctrl+D, and stream EOF work cleanly on a real PTY (including when -icrnl -isig -opost were unset beforehand), wraps TTY proposals to terminal width while keeping --check output unchanged, prints concise one-line edit summaries with a show command, validates bugbashExtras before writing approval.json, enforces --plan-sha256 under approve.lock, and ops/mint_land.mjs accepts existing type: BF tasks with T- prefixes while continuing to refuse non-BF tasks with 'is not a BF task id'."
    check:
      command: grep -q 'plan-sha256' ops/bugbash_approve.mjs && node --test tests/bugbash-approve.test.mjs tests/mint-land.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: docs/OPS-MENU.md (BUGBASH) and docs/BUGBASH.md (Review) document the ops_fzf review picker keys (space, p, e, ctrl-y), unminted-approval resume, --plan-sha256 verification, and CLI 'show | approve | quit' feedback, and changelog.d/en-mxenjkbl1c0j.md records one adopter-visible bullet.
    check:
      command: grep -qF 'ctrl-y' docs/OPS-MENU.md && grep -qF 'show | approve | quit' docs/BUGBASH.md && test -f changelog.d/en-mxenjkbl1c0j.md
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/ops_menu.zsh
    - kind: path
      ref: ops/bugbash.zsh
    - kind: path
      ref: ops/bugbash_view.mjs
    - kind: path
      ref: ops/bugbash_approve.mjs
    - kind: path
      ref: ops/mint_land.mjs
    - kind: path
      ref: docs/OPS-MENU.md
    - kind: path
      ref: docs/BUGBASH.md
  outputs:
    - kind: path
      ref: ops/ops_menu.zsh
      ac:
        - AC1
    - kind: path
      ref: ops/bugbash_view.mjs
      ac:
        - AC2
    - kind: path
      ref: ops/bugbash.zsh
      ac:
        - AC1
        - AC2
    - kind: path
      ref: ops/bugbash_approve.mjs
      ac:
        - AC2
        - AC3
    - kind: path
      ref: ops/mint_land.mjs
      ac:
        - AC3
    - kind: path
      ref: tests/ops-bugbash.test.mjs
      ac:
        - AC1
        - AC2
    - kind: path
      ref: tests/bugbash-approve.test.mjs
      ac:
        - AC2
        - AC3
    - kind: path
      ref: tests/mint-land.test.mjs
      ac:
        - AC3
    - kind: path
      ref: docs/OPS-MENU.md
      ac:
        - AC4
    - kind: path
      ref: docs/BUGBASH.md
      ac:
        - AC4
    - kind: path
      ref: changelog.d/en-mxenjkbl1c0j.md
      ac:
        - AC4
  effects:
    writes:
      - ops/ops_menu.zsh
      - ops/bugbash.zsh
      - ops/bugbash_view.mjs
      - ops/bugbash_approve.mjs
      - ops/mint_land.mjs
      - tests/ops-bugbash.test.mjs
      - tests/bugbash-approve.test.mjs
      - tests/mint-land.test.mjs
      - docs/OPS-MENU.md
      - docs/BUGBASH.md
      - changelog.d/en-mxenjkbl1c0j.md
    changes:
      - ops-view
      - cli-surface
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: standard
  consequence: low
  complexity: ordinary
created: 2026-12-08
origin:
  by: operator
actuals: { harness: antigravity, session: 7a94bfbc-3da6-4496-b95d-6d13faa2b090 }
---

Operator decision (2026-12-08): Replace the wall-of-text dump in `Ops → BUGBASH → Approve` with an `ops_fzf` TUI review screen, fix the broken TTY and CLI REPL handling, and unblock re-typed `T-*` (`type: BF`) bugbash mint approvals in one cohesive pull request.

## Context and defects

Live dogfood approval of a 12-finding Bugbash hunt in Ghostty (`Ops → WORK → 🐛 BUGBASH → Approve a waiting plan`) exposed four stacked defects (building on `BF-MUXHG4A4GP49`, `BF-MWSXI5C9MVYX`, `T-MXAB597NJB5K`, `T-MXAB59TZHMU8`, and `T-MVCBNBORMWYQ`):

1. **Poisoned `termios` flags (`-opost -icrnl -isig`) perpetuate across `ops()` loops (`ops/ops_menu.zsh:948-961,1385-1396,1408-1421`):** `_ops_run` snapshots and restores whatever `stty -g` state `/dev/tty` already had, while direct views (`_wt_view`, `_ops_einstein`, `_ops_bugbash`, `_ops_drain_view`, `_ops_unblock_view`, `_ops_diagrams_view`) bypass `_ops_run`. Once an earlier foreground child or un-isolated producer leaves `icanon -isig -icrnl -opost` on `/dev/tty`, `ops_fzf` and `_ops_run` save and restore the damaged state indefinitely (`-opost` produces rightward staircase output, `-icrnl` prevents `Return` from flushing canonical input, and `-isig` disables `Ctrl+C`).
2. **`orbit bugbash approve` CLI REPL (`ops/bugbash_approve.mjs:487-508`):** `interactive()` hardcodes `createInterface({ input, output, terminal: false })` without repairing cooked TTY flags, lacks a `close`-wired `AbortController` on `rl.question()` (so stream EOF hangs while `Ctrl+C`/`Ctrl+D` raise `ABORT_ERR`), and reprints the full unwrapped 80+ line `renderProposal(p)` after every edit.
3. **Raw text dump and hidden half-minted approvals in `Ops` (`ops/bugbash.zsh:28-38,71-83`, `ops/bugbash_view.mjs:151,387`):** `_ops_bugbash_approve` drops out of `Ops`'s TUI into the bare REPL, and because `approveAndMint()` writes `approval.json` before `mintFrom()` finishes, any failed mint sets `approved: true` in `readPoolPlans()` and vanishes from `Approve a waiting plan`.
4. **Re-typed `T-*` (`type: BF`) rejection in `bugbashExtras` (`ops/mint_land.mjs:155`):** `triageOpenBf()` (`ops/bugbash.mjs:44`) and `updatedBf()` (`ops/mint_land.mjs:321`) identify `BF` tasks via `(fm.type ?? prefixOf(id)) === 'BF'`, whereas `bugbashExtras()` rejects any ID whose prefix is not `BF-`, throwing `is not a BF task id` on re-typed `T-*` `BF` tasks after `approval.json` is already recorded.

## Implementation requirements

1. **Safe Ops TTY self-healing (`ops/ops_menu.zsh`, `ops/bugbash.zsh`):**
   - Gate `_ops_tty_sane` strictly on `[[ -t 0 && -t 1 ]] || return 0` so piped zsh tests run without `setsid()` never touch a parent session's live `/dev/tty`.
   - At `ops()` entry (when `[[ -t 0 && -t 1 ]]`), snapshot `_OPS_TTY_BASE=$({ stty -g </dev/tty } 2>/dev/null || true)` *before* asserting cooked flags so caller control characters (`erase`, `werase`, `kill`) survive intact (do not run `stty sane`).
   - In `_ops_tty_sane`, restore `$_OPS_TTY_BASE` when non-empty and then assert `stty icrnl onlcr opost isig icanon echo </dev/tty 2>/dev/null || true`. Invoke at `ops()` startup, top of `_ops_menu_step` (before `_ops_drain`), after `_ops_run`'s pipeline restores `"$tty"`, in `_ops_terminal`, and at `_ops_bugbash_approve` entry.

2. **Re-typed `BF` support, `--plan-sha256` TOCTOU guard, and unminted-approval resume (`ops/mint_land.mjs`, `ops/bugbash_approve.mjs`, `ops/bugbash_view.mjs`):**
   - In `bugbashExtras()` (`ops/mint_land.mjs:155`), require `TASK_ID.test(id)` and accept either `prefixOf(id) === 'BF'` or an existing `${backlogDir}/${id.toLowerCase()}.md` in `p.main` (via `containedPath`) whose parsed front matter has `fm?.id === id && fm?.type === 'BF'`; keep throwing `bugbash extras: ${id || 'an update'} is not a BF task id` for non-`BF` tasks (`tests/mint-land.test.mjs:933`).
   - In `ops/bugbash_approve.mjs`, accept optional `--plan-sha256 <hex>` with `--approve` and verify `sha256(r.text)` under `approve.lock` before recording an approval; validate `bugbashExtras` before writing `approval.json`; and write `minted: { at, initiative, tasks, branch, pr }` into `approval.json` once `mintFrom()` succeeds.
   - In `ops/bugbash_view.mjs`, treat an `approval.json` without `minted.initiative` (and without a matching on-disk backlog `EN` initiative for `bugbash.run`) as `resumePending: true`, keeping it in `awaitingApproval` badged `resume pending mint`.

3. **`ops_fzf` Bugbash review & approve TUI (`ops/bugbash_view.mjs`, `ops/bugbash.zsh`):**
   - Import `proposal` alongside `defaultExclusion` in `ops/bugbash_view.mjs` and add pure/read-only subcommands `review-state`, `review-rows`, `review-detail` (wrapped via `wrap()` to `<= width` display columns, untrusted text sanitized via `clean()`), and `$TMPDIR`-only `review-edit` (`toggle`, `points`, `policy`, `reset-policy`, `can-approve`, `args` using `JSON.stringify` for single-line YAML 1.2 policy values).
   - In `_ops_bugbash_approve` (`ops/bugbash.zsh`), keep every picker call strictly through `ops_fzf` with `--` separating style options from behaviour flags (satisfying `tests/ops-ui.test.mjs` static scanners):
     - If `resumePending` is true, resume immediately via `_ops_run` passing the recorded `approval.edits` flags to `orbit bugbash approve "$run" --approve`.
     - If not yet cross-checked, run `--cross-check` via `_ops_run`, then capture `planSha256`.
     - Run `ops_fzf --title "bugbash approve · $run" --mode view --size wide --wrap no` with producer stdio isolated (`</dev/null 2> >(cat >&2)`), `--track --id-nth=1`, in-place `space` toggle (`execute-silent(... toggle {1} ... </dev/null)+reload-sync(... review-rows ... </dev/null)+refresh-preview`), `p` points sub-picker (`1`, `2`, `3`, `5`, `8`, `default`, flashing a header notice on existing `BF` tasks), `e` / `__policy__` policy field + `--mode input` editor, and `ctrl-y` / `__approve__` calling `orbit bugbash approve "$run" --approve --plan-sha256 "$plan_sha" "${edit_args[@]}"` via `_ops_run`.
     - Fall back cleanly to direct `orbit bugbash approve "$run"` when `fzf` is unavailable.

4. **Hardened CLI REPL, docs, and tests (`ops/bugbash_approve.mjs`, `docs/OPS-MENU.md`, `docs/BUGBASH.md`, `changelog.d/en-mxenjkbl1c0j.md`, `tests/*`):**
   - Repair cooked TTY flags before `interactive()` when `input === process.stdin && input.isTTY`, use `terminal: Boolean(input.isTTY && output.isTTY)` with `rl.once('close', () => ac.abort())` passed to `rl.question('bugbash> ', { signal: ac.signal })` (catching `ABORT_ERR`/`AbortError`), wrap TTY proposal output while keeping `--check` unchanged, and print one-line edit confirmations with `show | approve | quit`.
   - Test with a real `python3` `pty` (asserting after child exit), piped non-TTY harnesses, a `PATH` `fzf` stub in `tests/ops-bugbash.test.mjs`, and re-typed `T-*` `BF` fixtures in `tests/mint-land.test.mjs` and `tests/bugbash-approve.test.mjs`.
