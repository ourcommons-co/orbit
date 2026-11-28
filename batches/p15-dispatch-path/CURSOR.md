# Cursor: p15-dispatch-path

Run 2026-11-04-1-dispatch-path-0-1. Last unit done: 3 (t-mw1aqk47vs1z).

- T-MW1F5Q4L989S: closed in unit 1's pull request (PR 1093).
- T-MW1AQK9G3J2E: routed to the operator (ops), not closed. The code landed with its unit's pull request: `associations`
  sends `reply: 'associations'` on `snapshot`, and the observer answers with `associationsOf` after the same verification.
  An older observer ignores the field and sends everything. The plan's repeated-request measurement was not run, because
  this session's worktree isolation check refused setting HOME; the recipe is in the pull request.
- T-MW1AQK47VS1Z: closed in unit 3's pull request. A failed live scan's stderr goes to `<cache>/live.error`, and the
  guard's refusal names its last line; dispatch stays refused and `live.json` is still removed on failure.
- Left: none. Dropped: none.

- Found: the observer's event loop stalls up to about 2.1 s per fresh round on 47 worktrees (18 of 278 pings over 100 ms, median 15 ms, measured from a separate process), so a ping is not always answered within 100 ms on a real repository; suspected synchronous JSON work in lib/backlog-index.mjs reconcile and the observer's reply, not yet profiled.
- Found: a plan or handover asking for a by-hand observer measurement under a temporary HOME cannot be met from a worktree-isolated Claude session, whose isolation check refuses setting HOME on a command; T-MW1AQK9G3J2E's measurement stayed with the operator for this reason.
- Found: on 47 worktrees a verifying reconcile from an empty in-process index exceeded its 5 s deadline (fresh verification deadline exceeded, 5078 ms) and later rounds took a median 3135 ms, so narrowing the reply removes the transfer but leaves the reconcile close to the deadline as worktrees grow; lib/backlog-index.mjs not changed.
- Found: `_backlog_guard` in ops/backlog.zsh runs the guard command with stderr discarded, so a guard that cannot run (a failed authoritative ledger read, say) still says only "the double-dispatch guard could not run; retry once the scan works"; same pattern as T-MW1AQK47VS1Z, one step later.
- Found: `_backlog_pane` in ops/backlog.zsh prints "Backlog snapshot unavailable; waiting for a local refresh." with the scan's and the ledger's errors discarded, so the Ops menu pane cannot say why either; `<cache>/live.error` now holds the scan's half.
