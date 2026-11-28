---
plan_version: 1
batch: p14-research-audit
title: "The design-map test-validity audit, then the Jev reranker arm"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p14-research-audit/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p14-research-audit-unit-{unit}"
  branch: "fix/p14-research-audit-unit-{unit}"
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
  - id: rs-mvngqrvxfxtj
    title: "Audit the validity of the earlier design-map tests, find any further flaws, and register a real-world re-test in a product repository with required consultation and improved retrieval"
    scope:
      tasks: [RS-MVNGQRVXFXTJ]
      paths: ["docs/research/design-map-test-validity.md","docs/research/design-map-test-validity/**","docs/README.md","backlog/rs-mvngqrvxfxtj.md"]
    acceptance:
      - "Every acceptance criterion of RS-MVNGQRVXFXTJ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "RS-MVNGQRVXFXTJ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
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
      paths: ["docs/research/design-map-jev-rerank.md","docs/research/design-map-jev-rerank/**","docs/research/design-map-dev/**","docs/README.md","backlog/t-mvqbnlwo24t9.md"]
    acceptance:
      - "Implemented end: every acceptance criterion of T-MVQBNLWO24T9 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "T-MVQBNLWO24T9 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "The OpenRouter key is read from one named environment variable. If it is absent, the unit ends routed ops with `access:` and lands no report as a result. When it runs, the question set and decision rule are committed before the first request, and the committed replay and metric files recompute every figure in the report without network (`node docs/research/design-map-dev/compare-rerank-inputs.mjs` or its sibling, named in the pull request body with its output), as the task's \"Tests that prove it\" says."
    checks:
      - "f=docs/research/design-map-jev-rerank.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '0.02 MRR' $f && grep -q 'recall@50' $f"
      - "f=docs/research/design-map-jev-rerank.md; grep -q 'typesafe/jev-1.14' $f && grep -qi 'held-out' $f"
      - "grep -q 'design-map-jev-rerank.md' docs/README.md && node --test tests/scan.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p14-research-audit

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), re-plan of 2026-10-28: 2 units, one task each, in order. Each unit's `scope.paths` lists the files it is expected to change so the queued-pull-request handover can judge overlap. The program file holds the why, the order's reasons, the surfaces and the appetite.
