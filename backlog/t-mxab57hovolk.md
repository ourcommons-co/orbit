---
id: T-MXAB57HOVOLK
title: "Research a bug-hunt and triage method for Orbit's bugbash: hunt practices per source, a triage rubric and false-positive controls"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/bugbash-method.md has `## Hunt practices` with one subsection per v1 source (static repo scan; records and signals; runtime browser on a web app; runtime CLI/API probing), each giving the practices a hunter follows, what evidence a finding from that source must carry, and the Orbit inputs it reads (for records: ops/einstein_scan.mjs, drain reports, CI runs, open and archived BF tasks). Every path and command it names exists as written. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/bugbash-method.md; test -f $f && grep -q '^## Hunt practices' $f && grep -q 'einstein_scan.mjs' $f && test -f ops/einstein_scan.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/bugbash-method.md has `## Triage rubric`: reproducibility, severity (separate from impact and urgency, as the Seedling bug playbook keeps them), confidence, clustering by suspected cause, dedupe against open and archived tasks (the re-triage of already-open BF tasks included), and when a finding becomes an investigation (RS) task instead of a BF. It defines what an adequate reproducer and expectation source are, and what the cross-check agent must confirm. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/bugbash-method.md; test -f $f && grep -q '^## Triage rubric' $f && grep -qi 'expectation source' $f && grep -qi 'cross-check' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/bugbash-method.md has `## False positives` and `## Escalation evidence`, citing at least five non-repository external primary sources by URL (excluding internal `ourcommons-co/orbit` repository links): published evidence on LLM bug-finding precision and false-positive controls, and on whether a stronger model rescues a failed fix (conditional rescue, as docs/ROUTER.md 'Bounded recovery' and the routing spec's five cascade conditions frame it). Each source states its limits; 'none found' is recorded rather than invented. Bounded: stop at about ten sources, or once each section has two cited sources or a recorded none-found. Its substance is reviewed in the pull request."
    check:
      command: 'f=docs/research/bugbash-method.md; test -f "$f" && grep -q "^## False positives" "$f" && grep -q "^## Escalation evidence" "$f" && test $(grep -Eo ''https://[^ )">]+'' "$f" | grep -v ''ourcommons-co/orbit'' | wc -l) -ge 5'
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/bugbash-method.md ends with `## Verdict`: the numbered rules packs/bughunt.md must pin, the plan fields the format must require (T-MXAB580TM4RP), and a recommended default escalation ladder and per-bug and per-bash budgets drawn from lib/router/profiles.mjs (`PREFERENCES`, `RECOVERY`) for the drain policy (T-MXAB59JRSQSG). Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/bugbash-method.md; test -f $f && grep -q '^## Verdict' $f && grep -q 'packs/bughunt.md' $f && grep -q 'lib/router/profiles.mjs' $f"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "Before opening the pull request, run `node \"$ORBIT_HOME/ops/socrates.mjs\" panel --file docs/research/bugbash-method.md --context <checkout>` on the research findings. Write the write-up's `## Adversarial review` section from the record: each reviewer and how it ran, each challenge with its Accepted, Rejected or Deferred disposition and reason, who raised it and where reviewers disagree. Re-test a challenge that would change the verdict. Fill `**Synthesis:**` with what changed after weighing all reviewers. Run `node \"$ORBIT_HOME/ops/socrates.mjs\" panel check --file docs/research/bugbash-method.md --require antigravity`. The synthesis is reviewed in the pull request."
    check:
      command: "node \"$ORBIT_HOME/ops/socrates.mjs\" panel check --file docs/research/bugbash-method.md --require antigravity"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
---

Bounded research that gives the bugbash its method, as docs/research/einstein-method.md gives Einstein its own. The operator wants the hunt to be "a systematic approach" with "skills to load, practices to adopt (scanning the repo, triage, how to apply fixes, retry attempts, and router controls)". The bughunt pack, the plan format and the drain policy's default ladder are derived from this write-up.

Question: which practices, per hunt source, find real bugs with few false positives? Which triage rubric turns findings into a plan an operator can approve in one sitting? What does published evidence say about escalating a failed fix to a stronger model?

Sources: Orbit's own records and docs first (docs/EINSTEIN.md, docs/research/einstein-method.md, templates/kinds/bugfix.md, packs/implement-bugfix.md, docs/ROUTER.md, the routing spec docs/superpowers/specs/2026-11-02-model-routing-design.md), then primary web sources, each cited by URL. Stopping condition: about ten sources, or two cited sources (or a recorded none-found) per section. Deep surveys beyond that are out of scope.

Socrates' critique of the seedling (2026-12-05) asked for measured evidence that extra attempts help. Record what exists under `## Escalation evidence` and say plainly where none exists. The operator has chosen to build the ladder anyway, logged `excepted`.

## Decisions carried from the seedling

Operator decision (2026-12-05): "rather than just asking an agent to find and kill bugs, I want a feature in the control plane that brings a systematic approach to the whole bughunt and bugbash process - skills to load, practices to adopt (scanning the repo, triage, how to apply fixes, retry attempts, and router controls). The output of the bughunt should be a drain plan which becomes the 'bash'."
Operator decision (2026-12-05): v1 hunt sources are all four: static repo scan, records and signals, runtime browser on a web app, and runtime CLI/API probing.
Operator decision (2026-12-05): the hunt re-triages the project's already-open BF tasks as findings: it re-checks that they reproduce, dedupes new findings against them and proposes the eligible ones. DEFERRED, BLOCKED or operator-owned tasks are listed but excluded unless the operator includes them at approval (chosen over new findings only, and over including TODO BFs unchecked).
Operator decision (2026-12-05): reproducer validation = cross-check + approval + challenge stop. The hunter writes each reproducer and its expectation source; a second agent on the other provider confirms during triage that it fails for the stated reason; the operator sees both at plan approval; at mint, reproducers land as pending tests (e.g. node --test `todo`); any rung may challenge a reproducer with evidence, which stops the climb and routes to the operator instead of escalating (chosen over operator approval alone, and over rung 1 writing the test under review).
Operator decision (2026-12-07): require at least five non-repository external primary-source https:// URLs in AC3 (excluding internal ourcommons-co/orbit links) per the pre-drain Socrates critique of T-MXAB5A9S9HAV (chosen over counting any https:// URL including internal repository links).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).

## Agent decisions

Agent decision (2026-12-08, yolo): supersede the all-unavailable pass-1 panel record with `socrates panel --again` (pass 2, all three seats ran) rather than deleting it. Why: the tool keeps both passes and records why the second ran. Alternatives: delete the pass-1 record in the main checkout's `.orbit/reviews/` (rejected: destroys the audit trail, outside this worktree); review a copy under a new path (rejected: AC5 names this file).
Agent decision (2026-12-08, yolo): place `## Adversarial review` immediately before `## Verdict`. Why: the panel checker reads the section anywhere, and AC4 requires the note to end with the Verdict. Alternatives: append it after the Verdict (rejected: breaks AC4's text); edit AC4 (rejected: changes a criterion after the work).
Agent decision (2026-12-08, yolo): write the reviewer table's critique paths relative to the main checkout (`.orbit/reviews/...`). Why: tests/scan.test.mjs refuses a home-folder path, and the checker does not compare that column. Alternatives: keep the absolute paths (rejected: scan test fails); drop the column (rejected: the table must mirror the record's columns).
Agent decision (2026-12-08, yolo): set default budgets `rungReserveUsd: 10` per rung, `budgetUsdPerBug: 30` and `budgetUsdPerBash: max(30, 15 × bugfix members)` with an 8-member soft cap, counted in list-price dollars. Why: these answer panel challenges A6–A9 within observed Opus cost. Alternatives: keep $25 per bash (rejected: covers three Rung-2 bugs against 8 eligible BFs); tie the bash to the paid ledger's ceiling (rejected: subscription launches reserve nothing there).
Agent decision (2026-12-08, yolo): record the contract changes downstream tasks must pick up in a final Verdict subsection instead of editing T-MXAB580TM4RP, T-MXAB58FTR9JT, T-MXAB58WCQHLK, T-MXAB597NJB5K and T-MXAB59JRSQSG here. Why: each derives from this Verdict, which the task body says, and editing five tasks' criteria is outside this research task. Alternatives: rewrite their criteria in this PR (rejected: scope, and their own runs re-read the Verdict); mint replacement tasks (rejected: duplicates).

## Found work

- T-MXDBB1M0W7U4: Count Codex, Antigravity and Mirror tokens in the drain --budget-tokens limit (panel challenge A15, verified in `ops/drain.mjs` `tokensOf` and `ops/dispatch_headless.mjs`).
