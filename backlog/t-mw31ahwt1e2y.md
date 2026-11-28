---
id: T-MW31AHWT1E2Y
title: Work through the seedling sandbox follow-ups as the first real drain
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - BF-MW2WV1RCCLZQ
  - BF-MW2WV7DAYZPC
  - BF-MW2WV7YH4M1J
  - BF-MW2WV8X0HS9R
  - EN-MW2WV7LZXPG6
  - EN-MW2WV8AY6IYA
  - EN-MW2WV8NHSRBN
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own; it closes once its drain's report says complete."
    check:
      command: "for f in bf-mw2wv1rcclzq bf-mw2wv7dayzpc bf-mw2wv7yh4m1j bf-mw2wv8x0hs9r en-mw2wv7lzxpg6 en-mw2wv8ay6iya en-mw2wv8nhsrbn; do grep -qE '^status: (DONE|WONTFIX)$' backlog/$f.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.480688, session: f6f7e3ee-6887-4320-9028-0cc5acd70f3e, usage: { input: 38, cache_creation: 94704, cache_read: 1986322, output: 16282 }, context_pct: 12.6 }
---

The umbrella for the first real `orbit drain`, which until now has run only against fixtures. It groups the follow-ups
from the seedling sandbox review (#1112): seven small tasks, 15 points, with no dependencies between them, so two workers
can run them in parallel without one waiting on another.

It is a shakeout, not an arm of the matched comparison in T-MW1M7LVN3VRQ. Its set was not drawn by that task's rule, and
it runs before that task's sets are drawn. It can supply part of that task's evidence: killing the loop once and
rerunning the command shows a real resume. A blocked out-of-scope dependency and a fold-in may need a later drain, since
no member here depends on anything outside this set and an agent mints only if it finds work.

Agent decision (2026-11-05, yolo): group the seedling sandbox follow-ups for the first real drain. Why: no open initiative had more than one member, and these are small, related and independent, so a failure costs little and two workers can run at once. Alternatives: the delegation tasks T-MW30UA5A22JX and its dependants (rejected: 26 points including an 8, and most wait on one task, so they test parallelism less well, though T-MW30UAPFFGWB's dependency outside the set could prove the blocked case later); the router list (rejected: its order is the operator's, and S17 must stay out of any drain's umbrella).
