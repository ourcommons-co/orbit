---
id: RS-MUZ4A7WP9P1P
title: Run the bounded live Jev citation-support probe on the frozen fixtures
type: RS
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 1
depends_on: ["RS-MUY1K1GV4H14"]
blocked_reason: null
created: 2026-10-08
summary: "RS-MUY1K1GV4H14 built the citation-support probe and its 80 reviewed fixtures, but no authorized TypeSafe key was available, so the Jev arm is unmeasured. Run the one bounded live evaluation it proposes, record the bundle, and fill in the report's Jev column and verdict."
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "experiments/jev/results/citations-live.json is a live bundle (run.jev live, records of every valid response) made with the command in docs/research/jev-citations.md under at most 300 requests and USD 2 across every paid call, and it replays: thresholds were frozen on development answers before held-out results were read."
    check:
      command: "node experiments/jev/cli.mjs citations --replay experiments/jev/results/citations-live.json --json"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/research/jev-citations.md reports the held-out Jev arm from that bundle (false-supported, per-class precision/recall, review coverage, uncertain answers, measured usage and charge) beside the code-only arms, applies its pre-registered reading (reject, more evidence or a separate advisory integration) and keeps every limitation it names."
    check:
      command: "grep -q 'citations-live.json' docs/research/jev-citations.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes with no live request in CI and no key, private path or secret in the bundle."
    check:
      command: "npm test"
      expected_exit: 0
route: null
---

Needs an existing, authorized TYPESAFE_API_KEY and a revalidated price (experiments/jev/prices.json `as_of`). Only
the already-allowlisted frozen snapshot is sent. If no key is available, leave the probe as it is: do not
synthesize responses. Changing the rubric, fixtures or threshold rule after seeing any held-out answer voids the
held-out result; that needs a fresh confirmation set.

## Agent decisions

- Agent decision (2026-10-08, yolo): enforce development inference and threshold freezing before any held-out request, and record the freeze in the live bundle. Why: the existing evaluator used development labels only but requested both partitions before freezing, which did not meet AC1's sequencing requirement. No live citation answer had been requested or read before this correction; the rubric, fixtures, labels and threshold rule stay byte-identical. Alternatives: leave the sequencing gap and fail AC1.
- Agent decision (2026-10-08, yolo): pass the operator's task-specific clipboard credential directly to the live child process, with the documented 160-request, 500,000-input-token and USD 0.10 caps; subsequently store it in macOS Keychain at the operator's request. Why: the operator explicitly supplied this credential for this probe; the published model price was revalidated on 2026-10-08. Alternatives: reuse the prior study's credential (operator requested this task's key instead).
- Agent decision (2026-10-08, yolo): apply the pre-registered separate-advisory-integration reading without implementing an integration. Why: held-out certifications were 18/20 supported with no false support across nine families, 17/21 contradictions were flagged, and all 48 held-out answers were valid. Extraction, coverage, human effort, calibration and the small correlated sample still limit the finding. Alternatives: reject or more evidence under the other pre-registered branches (their triggers were not met).
- Agent decision (2026-10-08, yolo): retain the invalid development answer as uncertain, make no repeat calls, and report cash charged as unknown. Why: 75 attempts included 74 valid responses and one invalid probability distribution; the aggregate ledger reserves the invalid response's cost, totaling USD 0.003073812 against the USD 2 ceiling, while the provider bill was not read. Alternatives: treat the failed call as free or the usage-priced estimate as a cash charge (unsupported).
- Agent decision (2026-10-08, yolo): retain main's dashboard root and injected-liveness fix from PR #135, with no net dashboard implementation or fixture change in this PR, and append the unrelated Linux monitor-exit occurrence to BF-MUZGL5UNO17J. Why: the dashboard regression exposed during integration is now fixed upstream; its live-state assertion passes without weakening production checks. Alternatives: retain a redundant dashboard patch or expand this research task into the separate monitor-exit investigation.
