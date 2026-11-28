---
plan_version: 1
batch: p13-research
title: "Research: short brief-retrieval queries, the design-map test-validity audit, the Jev reranker arm, then the Jev injection gate"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p13-research/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p13-research-unit-{unit}"
  branch: "fix/p13-research-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: rs-mvqiicevfrr7
    title: "Measure short task-derived queries for dispatch-time retrieval on the frozen brief-retrieval sample"
    scope:
      tasks: [RS-MVQIICEVFRR7]
    acceptance:
      - "Every acceptance criterion of RS-MVQIICEVFRR7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "RS-MVQIICEVFRR7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -q '^## Short queries' docs/research/design-map-brief-retrieval.md && node --test tests/design-map-brief-retrieval.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: rs-mvngqrvxfxtj
    title: "Audit the validity of the earlier design-map tests, find any further flaws, and register a real-world re-test in a product repository with required consultation and improved retrieval"
    scope:
      tasks: [RS-MVNGQRVXFXTJ]
    acceptance:
      - "Every acceptance criterion of RS-MVNGQRVXFXTJ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "RS-MVNGQRVXFXTJ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "f=docs/research/design-map-test-validity.md; test -f $f && for s in 'Tests reviewed' 'Known issues' 'Further issues found' 'What the evidence supports' 'Decisions resting on it' 'Re-test design'; do grep -q \"^## $s\" $f || exit 1; done"
      - "f=docs/research/design-map-test-validity.md; for w in confirmed refuted 'cannot-verify' design-map-measurement.md design-map-rfc-value.md project-knowledge-value.md design-map-pilot.md; do grep -qi -- \"$w\" $f || exit 1; done"
      - "f=docs/research/design-map-test-validity.md; for w in leakage bias judge exposure power drift; do grep -qi \"$w\" $f || exit 1; done"
      - "f=docs/research/design-map-test-validity.md; for w in EN-MV8S57WOV4AV RS-MV7VMKP250RA RS-MV8S57I9WI22 'decision rule' hypothesis headroom; do grep -qi -- \"$w\" $f || exit 1; done"
      - "test \"$(grep -l 'RS-MVNGQRVXFXTJ' backlog/*.md | grep -v rs-mvngqrvxfxtj.md | wc -l)\" -ge 1"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvqbnlwo24t9
    title: "Measure Jev 1.14 through OpenRouter as a reranker arm over the design map's frozen fused top-50 candidates"
    scope:
      tasks: [T-MVQBNLWO24T9]
    acceptance:
      - "Implemented end: every acceptance criterion of T-MVQBNLWO24T9 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "T-MVQBNLWO24T9 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The OpenRouter key is read from one named environment variable. If it is absent, the unit ends routed ops with `access:` and lands no report as a result. When it runs, the question set and decision rule are committed before the first request, and the committed replay and metric files recompute every figure in the report without network (`node docs/research/design-map-dev/compare-rerank-inputs.mjs` or its sibling, named in the pull request body with its output), as the task's \"Tests that prove it\" says."
    checks:
      - "f=docs/research/design-map-jev-rerank.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '0.02 MRR' $f && grep -q 'recall@50' $f"
      - "f=docs/research/design-map-jev-rerank.md; grep -q 'typesafe/jev-1.14' $f && grep -qi 'held-out' $f"
      - "grep -q 'design-map-jev-rerank.md' docs/README.md && node --test tests/scan.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvqbnm05yqek
    title: "Measure a Jev yes/no injection gate on the brief-time retrieval sample before any injection trial"
    scope:
      tasks: [T-MVQBNM05YQEK]
    acceptance:
      - "Implemented end: every acceptance criterion of T-MVQBNM05YQEK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "T-MVQBNM05YQEK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "After T-MVQBNLWO24T9 in this lane. If that unit ended routed, this task has an unfinished dependency and is dropped at refresh; the program re-plans it."
    checks:
      - "f=docs/research/design-map-brief-gate.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q 'nine in ten' $f && grep -qi 'p95' $f"
      - "f=docs/research/design-map-brief-gate.md; grep -q 'bounded-model-routing.md' $f && grep -q 'program-caching.md' $f && grep -q 'design-map-brief-gate.md' docs/README.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p13-research

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), stage `research`: 4 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
