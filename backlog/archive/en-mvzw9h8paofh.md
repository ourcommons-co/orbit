---
id: EN-MVZW9H8PAOFH
title: "Dispatched gate trials: an operator review seat that records accepted or refused per trial PR, joined into the ledger"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A proposed `orbit review <pr> accept|refuse` (name may change in review) appends `{ task, pr, head, seat, session, decision, ts }` to the dispatch review log; the ledger sets a dispatched row's `refusals` to the count of `refused` lines only when an `accepted` line from a non-authoring seat names the merged head, and records `refusal_source: review`. Fixture tests cover accepted, refused-then-accepted, no review (null), a review of a different head (null) and an authoring-session review (refused as a seat), each through the real command and `ledgerRows`."
    check: { command: "node --test tests/dispatch-review.test.mjs tests/backlog-ledger.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md and docs/research/dispatched-refusal-evidence.md describe the review seat, the log path and `refusal_source`; the evidence contract's proposed section is marked implemented for the operator seat, and a reviewing-session seat stays proposed."
    check: { command: "grep -q 'refusal_source' docs/CONFIG.md && grep -q 'orbit review' docs/research/dispatched-refusal-evidence.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 62.024572, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1025, cache_creation: 752245, cache_read: 238988160, output: 410244 } }
---

Implements option (b1) of the [refusal-evidence decisions](../docs/research/dispatched-refusal-evidence.md#decisions-recorded-2026-11-03):
gate-backed trials run as dispatched work, and the operator is the review seat for trial pull requests (at most
five per candidate). Follow the proposed contract in the note's "Evidence contract" section: one line per decision,
written by a seat other than the authoring session, under the dispatch state folder; no backfill; null wherever
nothing was observed. The authoring agent's own statement never counts.

Scope: the command and its writer, the ledger join (`ops/backlog_ledger.mjs` `ledgerRows`), the `refusal_source`
column, the lint (`ops/backlog_cli.mjs`, with BF-MVZTJ9DSYON3's session-form refusal) and docs. Only rows reviewed
through the seat gain a count; every other dispatched row keeps `refusals: null`. Unknown stays insufficient.

Agent decision (2026-11-03, yolo): gate-backed trials run as dispatched work with the operator as the review seat (option b1). Why: the operator no longer uses program runs (6–8× slower than manual dispatch), so program-only trials would leave the gate permanently insufficient; an operator seat on at most five trial PRs per candidate costs no model tokens and is the most independent observer. Alternatives: (a) program member runs only (rejected: the gate would never receive evidence under the operator's workflow); (b2) a launched reviewing session per trial PR (rejected for now: extra tokens per trial unit, and it can be added later on the same log); (c) count merged with green CI as zero refusals (rejected: a policy waiver that measures nothing).

## Implementation (2026-11-03)

`ops/dispatch_review.mjs` (`orbit review <pr> accept|refuse [--reason] [--json]`) appends one line per decision to
the dispatch state folder's `reviews.jsonl`. An acceptance requires the pull request merged and names its merged
head; a refusal can come any time. The command refuses inside an agent session (Claude, Codex or an Orbit dispatch),
so the operator is the only seat. `applyReviews` (ops/backlog_ledger.mjs) gives a dispatched row `refusals` only when
an accepted, merged line exists, ignoring lines from the row's authoring session, and labels every row's
`refusal_source`. Docs: docs/CONFIG.md "The operator review seat", `orbit help review`, the refusal note, CHANGELOG.

Agent decision (2026-11-03, yolo): record acceptance only after merge, naming the merged head, rather than joining the ledger to GitHub's merged head at read time. Why: the ledger stays offline by default and the seat's own line carries the evidence the join needs. Alternatives: look up the merged head with gh on every ledger read (rejected: makes the default ledger online); accept any head (rejected: an acceptance before later pushes would cover commits nobody reviewed).

Agent decision (2026-11-03, yolo): refuse the command inside any agent session instead of trying to tell the operator's own "!" shell from the agent's. Why: the two share an environment and cannot be told apart reliably, and the safe failure is to require the operator's own terminal. Alternatives: trust a --operator flag (rejected: an agent can pass it); compare the reviewer's session to the PR author's (rejected: the authoring session id is only known at close).

Lesson: none.
