---
id: T-MW7OWXNZJKE0
title: Remove the update soak and add orbit update --to rollback
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-08
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A version is eligible the moment CI tags it: green checks with evidence on the tag, on main, not revoked, not reverted. `soakMs`, `readSoak`, the `too young` reason and the `soak` parameter are gone. `orbit update` as a child process moves to a version tagged seconds ago."
    check:
      command: node --test tests/orbit-versions.test.mjs tests/update-tags.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit update --to <version>` moves to that eligible version even when older, says it went backwards, and the next plain update moves forward; a revoked, reverted, unknown or malformed version is refused with the reason and changes nothing. A config that still sets `update.soak` updates as usual with one retired-key note."
    check:
      command: node --test --test-name-pattern "update --to|update\\.soak|previous eligible" tests/update-tags.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The Ops menu shows UPDATE for a just-tagged version, and a ROLL BACK Orbit row beside it whenever an eligible version older than the installed copy's is known; Enter asks first, then runs `orbit update --to` that version."
    check:
      command: node --test --test-name-pattern "ROLL BACK|UPDATE Orbit" tests/ops-ui.test.mjs tests/ops-menu-sections.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md \"Orbit's versions\" has no Soaked rule and documents `--to` and rollback; docs/CONFIG.md marks `update.soak` retired; AGENTS.md, AGENT-REFERENCE and README say nothing of soaking."
    check:
      command: "! grep -n -i 'soak' docs/OPS-MENU.md docs/AGENT-REFERENCE.md AGENTS.md README.md && grep -q 'Retired and ignored' docs/CONFIG.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.675306, session: d5e8a2c5-a0da-4a42-ae15-578dfc0e167c, usage: { input: 164, cache_creation: 380078, cache_read: 12259231, output: 59109 }, context_pct: 22.1 }
---

**Why.** `orbit update` only installed a version whose tag was at least `update.soak` old (default 1h). The soak ran
nothing and exercised nothing: its own docs said it only left time for a revoke or a revert, which needs a human
watching main. For a single operator it only delayed tested, tagged fixes (it held a drain fix for an hour after the
full suite passed). A version that passes CI's gates should be installable as soon as it is tagged, and a bad one
should be one command to leave.

**What.** Eligibility drops the soak. `update.soak` is retired: accepted with any value, ignored, and noted once by
`orbit update`. `orbit update --to <version>` installs that exact eligible version, older or newer, with the usual
steps. `orbit version eligible <version> --json` and a `previous` field on `orbit version target --json` feed it and
the Ops menu's ROLL BACK Orbit row.

Landed in #1197 (merge 18b499c4). Suite-green: `ci-ok` run 42473233654 on head 26e35492, success, full Ubuntu suite on all three shards.

## Agent decisions

- Agent decision (2026-11-08, yolo): Rollback in the Ops menu is a separate ROLL BACK Orbit row right after UPDATE in MAINTAIN, shown when the cached check names an eligible version older than the installed copy's HEAD; Enter asks `[y/N]` and runs `orbit update --to` it. Why: UPDATE hides when the copy is current, which is exactly when a rollback is wanted, and a row keeps the menu's one-action-per-row pattern. Alternatives: a key binding on the UPDATE row (rejected: unreachable while the copy is current); always showing UPDATE with a sub-menu (rejected: changes UPDATE's behind-only contract and adds a second prompt to every update).
- Agent decision (2026-11-08, yolo): `update --to` moves backwards with `git reset --keep` on the installed copy's branch, and a refused version fails the pull step so no other step runs. Why: `--keep` refuses to lose local work and leaves the branch an ancestor of origin, so the next plain update fast-forwards; "changes nothing" rules out the plugin and adopt steps. Alternatives: a detached checkout (rejected: `localChanges` and `@{u}` would misread a detached HEAD); a note-and-continue on refusal (rejected: it would still refresh the plugin and reapply projects).
- Agent decision (2026-11-08, yolo): Historical records keep their mentions of the soak: archived and done backlog tasks, the durable-plan research note ("soak sessions", unrelated) and the compressed design mock; the validator and `orbit update` name `update.soak` only to retire it. Why: rewriting history misstates what was decided then, and the retired key must be recognised by name. The unreleased `t-mw1rbmcmxlc3` changelog fragment is corrected, since it would announce a soak that never ships. Alternatives: scrub every mention (rejected: falsifies landed records); drop the key from the validator's known keys (rejected: existing configs would fail the check).
