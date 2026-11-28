---
id: T-MVUELNBCFJ6L
title: Seedling landing survives the tab closing and says when it is safe to close
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-30-when-seedling-or-brainstom-session-exits-it-is-s.md", session: cdd4435c-108c-49e6-990d-bfb37bd023f3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Under yolo with required checks, a hangup sent to the tab's process group after each landing step (after lint, after the commit, after the push, after the pull request is created) still ends with the branch pushed, one open pull request, and `gh pr merge <n> --auto` called once. Each step appears in the landing log. On the parent commit the same hangup leaves the pull request without a queued merge."
    check:
      command: "grep -q \"AC1 hangup\" tests/seedling-land.test.mjs && node --test --test-name-pattern 'AC1 hangup' tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The tab prints one progress line per step, starting with `Seedling: landing <n> tasks`, followed by `✓` lines for lint, commit, push, pull request #<n> and merge queued (or merged). After the step that leaves nothing for this machine to do, it prints `✓ Safe to close this tab. PR #<n> lands on its own.`, and never before that step. On a failure it prints the failing step, `Not landed: Ops → NOT LANDED lists it` and the log path, and no safe-to-close line."
    check:
      command: "grep -q \"AC2 progress\" tests/seedling-land.test.mjs && node --test --test-name-pattern 'AC2 progress' tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Without yolo, a hangup while the `[y/N]` consent prompt waits counts as declined: nothing is committed or pushed, the task files stay in the worktree, and NOT LANDED lists them. After a `y`, a hangup at any later step still lands, as in AC1 but without a merge."
    check:
      command: "grep -q \"AC3 consent hangup\" tests/seedling-land.test.mjs && node --test --test-name-pattern 'AC3 consent hangup' tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: behaviour-test
    text: "Under yolo without required checks (the `gh pr checks --watch` path), a hangup during the check watch still merges the pull request once every check passes, and leaves it open with the reason logged when a check fails."
    check:
      command: "grep -q \"AC4 watch hangup\" tests/seedling-land.test.mjs && node --test --test-name-pattern 'AC4 watch hangup' tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md, where it describes `ops/seedling_land.mjs`, says that landing survives the tab closing, where its log is kept, and that `Safe to close this tab` marks the point after which nothing local is left. CHANGELOG.md has a line under `[Unreleased]` saying what the next `orbit update` changes."
    check:
      command: "grep -q 'Safe to close this tab' docs/OPS-MENU.md && grep -q 'Safe to close' CHANGELOG.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b7d-ba93-7c93-9bcf-c8a98d825519, usage: { input: 91730, cache_read: 2532224, output: 26227 } }
---

When a seedling (BRAINSTORM) session exits, the host lands its backlog worktree in the same tab: `ops/brainstorm.mjs`
(the `command` verb, ~lines 596–605) adds `; node ops/seedling_land.mjs …` to the end of the agent's command line. The
tab's shell runs that tail in the foreground with nothing detaching it, so closing the tab kills landing and whatever
`git` or `gh` step it is on.

The operator's screenshot, taken at 14:04:15 on 2026-10-30, shows exactly this window. The tab body had only Codex's
`codex resume …` line and a cursor, and the title read `○ exited`. Meanwhile the seedling's landing commit `479dc63b`
(14:04:10) was being pushed and its PR opened; PR #953 merged at 14:08:03. Closing the tab then would have left a PR
with no merge queued: nothing would have been lost, NOT LANDED would have listed it, and resuming would have landed it
again, but nothing on screen said so.

Operator decision (2026-10-30): agreed that the PR waiting on GitHub is fine. Closing the tab must be proven safe by a test at the point the tab says so, and the terminal shows a confirmation that it is OK to close.
Operator decision (2026-10-30): landing survives the tab closing. It finishes on its own and logs to the Orbit state folder; the tab shows step-by-step progress and then "✓ Safe to close this tab. PR #N lands on its own.", and the tab title goes `📤 landing…` → `📤 merge queued · PR #N`. Considered and not chosen: warning on close (Ghostty's confirm, which may not fire for a precmd-launched command), and progress only (relying on NOT LANDED to recover). Why: closing a tab should never be able to strand a PR, and no warning is needed when nothing can break.

What to build (the mechanism is the implementer's call; the criteria are the contract):

- Run the part of landing after consent so that a hangup of the tab cannot stop it. For example, the tab starts
  `seedling_land.mjs` as a detached process (its own session, stdio to a log under the Orbit state folder) and
  follows that log until it finishes. Closing the tab then ends only the follower. A plain `trap '' HUP` is not
  enough, because writing to a dead terminal fails, so stdout and stderr must not be the tab.
- Keep the non-yolo `[y/N]` consent in the foreground. Closing the tab while it is asked means no, as today.
- Print the progress and safe-to-close lines from AC2. The safe point is after `gh pr merge --auto` returns, or after
  the merge itself on the no-required-checks path. A run with no backlog changes says so and is safe at once.
- Write a small landing status record next to the log (state: landing, merge-queued, merged, failed; the PR number;
  the log path) for T-MVUELNERO5EX to read for the tab title. Document its location.
- Keep `land()` safe to run again: NOT LANDED's resume runs it a second time, as `tests/seedling-land.test.mjs`
  already exercises for a failed push and a failed PR creation.

Out of scope: the Einstein qualification step (`einstein_qualify.mjs`), which `brainstorm.mjs` runs before landing in
the same tail. Mint it as found work if it has the same exposure.

Tests: extend `tests/seedling-land.test.mjs` (its fake `gh` and origin fixture). Run the tab's tail the way the tab
runs it, in its own process group, and send SIGHUP to that group at the named step. Make the fake `gh` pause on a
marker file so the test can hang up at a known point. Run each new test against the parent commit once and record
that it fails there.

Agent decision (2026-10-30, yolo): keep the existing host command as the foreground consent/log follower and detach its worker with closed stdin and file stdout/stderr. Why: the worker owns every post-consent landing step independently of terminal lifetime, while the caller and agent exit-status contract stay unchanged. Alternatives: ignore SIGHUP in the foreground (rejected: a dead terminal still breaks output); detach the entire shell tail (rejected: non-yolo consent must stay in the tab).

Agent decision (2026-10-30, yolo): publish a per-worktree atomic JSON status and per-attempt private logs, adding proposed, unchanged and declined terminal states alongside landing, merge-queued, merged and failed. Why: non-yolo completion and empty work must not falsely claim a queued merge or a failure; the stable address lets the title follow-up locate the latest attempt. Alternatives: label non-yolo completion merge-queued (rejected: no merge was authorized); leave these outcomes as landing (rejected: the title would show unfinished work indefinitely).

Implementation: `ops/seedling_land.mjs` retains foreground consent, revalidates the worktree in a detached worker,
and follows its file log. It reports lint, commit, push, pull request and merge handling, then the safe confirmation
only after the GitHub handoff or completed merge. `docs/OPS-MENU.md` documents the log/status lookup for
T-MVUELNERO5EX; that sibling still owns tab-title rendering. Sequential failed-push/failed-create retries retain
their existing tests. Einstein qualification remains out of scope, captured in deferred T-MVULFARGQSIW.

Parent regression evidence: on parent `9ccb1f2103790df0c9ced024d8826750af9bf027`,
`node --test --test-name-pattern 'AC[1234] ' tests/seedling-land.test.mjs` failed all 14 initial new integration
cases before changing the implementation. Hangups prevented the merge handoff (at earlier steps no PR existed;
after creation the PR stayed open without a queued merge), and progress/status/safe confirmations were absent.
Final tests are also rerun against an archive of that same parent with only the test file overlaid.

Lesson: none. The terminal lifetime invariant is captured by the signal tests and the status contract by docs.

Final parent control: all 15 finalized new tests failed (exit 1, 0 passed / 15 failed) against the archived
parent plus the current test file. The four AC1 tests timed out waiting for a queued merge. On the implementation,
the exact AC1–AC5 checks pass; all 51 landing tests plus backlog lint, coverage inventory and static safety
passed (134 tests). AC6 remains conditional on the final PR head's required ci-ok run, recorded in its PR body.
