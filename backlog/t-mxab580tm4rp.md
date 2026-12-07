---
id: T-MXAB580TM4RP
title: "Ship the bughunt pack and skill and the bugbash finding and plan formats with a validator"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MXAB57HOVOLK
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/bugbash_format.mjs exports `parsePlan(markdown)` and `validatePlan(plan)`, and `node ops/bugbash_format.mjs validate <PLAN.md>` exits 0 on a valid plan and 1 with each reason otherwise. A plan is front matter (`run`, `focus`, `sources`, and a `policy` block: `maxAttempts`, `ladder` as an ordered list of Router profile ids, `budgetUsdPerBug`, `budgetUsdPerBash`, `exceptionExpires`) plus findings. Each finding has `id`, `title`, `source` (static, records, browser, cli-api or open-bf), `task` (the existing BF id for a re-triaged task, else null), `kind` (bugfix or investigation), `expected`, `actual`, `expectationSource`, `reproducer` ({ path, command }), `crossCheck` ({ provider, verdict: confirm, refute or unclear, expectation: supported, unsupported or unclear, reason }, or null before cross-check), `severity`, `confidence`, `points`, `cluster` and `dedupe` ({ matches, verdict }). tests/bugbash-format.test.mjs has named tests over fixture plans: a valid plan passes; a bugfix finding without expectationSource or reproducer is refused with that reason; a ladder naming a profile absent from lib/router/profiles.mjs is refused; a CLI run on a malformed file exits 1."
    check:
      command: "node --test tests/bugbash-format.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "packs/bughunt.md (with `## Pinned` and `## Guidance`, every rule one bullet with an id and source, as docs/PACKS.md requires) carries the rules from the method write-up's Verdict. plugin/skills/bughunt/SKILL.md loads that pack and walks a hunter through the four sources, triage and plan writing, with $ORBIT_HOME-rooted paths. tests/fixtures/review-coverage.json registers plugin/skills/bughunt/SKILL.md for tests/review-inventory.test.mjs, and routed worker-home skill visibility (`orbitSkillsSteps` from BF-MXAA9YWXINZK across operator home and Codex/Antigravity Router worker homes plus `.gemini/config/skills.json`) is verified in tests/orbit-skills.test.mjs. Both pass the pack, skill, and review-inventory tests."
    check:
      command: "test -f packs/bughunt.md && test -f plugin/skills/bughunt/SKILL.md && grep -q 'plugin/skills/bughunt/SKILL.md' tests/fixtures/review-coverage.json && node --test tests/packs.test.mjs tests/orbit-skills.test.mjs tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PACKS.md names packs/bughunt.md and what loads it; docs/BUGBASH.md (new, linked from docs/README.md) has a `## Plan format` section describing every plan and finding field above and the validate command."
    check:
      command: "grep -q 'packs/bughunt.md' docs/PACKS.md && grep -q '^## Plan format' docs/BUGBASH.md && grep -q 'bugbash_format.mjs validate' docs/BUGBASH.md && grep -q 'BUGBASH.md' docs/README.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: "docs/research/bugbash-method.md", from: T-MXAB57HOVOLK }
    - { kind: path, ref: "packs/implement-bugfix.md" }
    - { kind: path, ref: "lib/router/profiles.mjs" }
    - { kind: doc, ref: "docs/PACKS.md" }
  outputs:
    - { kind: path, ref: "ops/bugbash_format.mjs", ac: [AC1] }
    - { kind: path, ref: "tests/bugbash-format.test.mjs", ac: [AC1] }
    - { kind: path, ref: "packs/bughunt.md", ac: [AC2] }
    - { kind: path, ref: "plugin/skills/bughunt/SKILL.md", ac: [AC2] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC3] }
  effects:
    writes:
      - "ops/bugbash_format.mjs"
      - "tests/bugbash-format.test.mjs"
      - "packs/bughunt.md"
      - "plugin/skills/bughunt/SKILL.md"
      - "docs/PACKS.md"
      - "docs/BUGBASH.md"
      - "docs/README.md"
      - "tests/packs.test.mjs"
      - "tests/orbit-skills.test.mjs"
      - "tests/fixtures/review-coverage.json"
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { harness: antigravity, session: 91e35bd4-3937-46c5-b503-93baf3d4691e }
---

The shared vocabulary for the bugbash: the hunt method as a pack and a skill, and one plan format that the hunt (T-MXAB58FTR9JT) writes, the approval (T-MXAB597NJB5K) reads and the drain policy (T-MXAB59JRSQSG) carries. The pack is not delivered to fix workers: they keep packs/implement-bugfix.md and the systematic-debugging skill of EN-MXAA9Z5OQAJ3. This pack is for the hunter.

The format makes the operator's reproducer decision checkable: a bugfix finding without an expectation source or a reproducer is not a valid plan item, and the cross-check verdict has its own field.

## Decisions carried from the seedling

Operator decision (2026-12-05): "rather than just asking an agent to find and kill bugs, I want a feature in the control plane that brings a systematic approach to the whole bughunt and bugbash process - skills to load, practices to adopt (scanning the repo, triage, how to apply fixes, retry attempts, and router controls). The output of the bughunt should be a drain plan which becomes the 'bash'."
Operator decision (2026-12-05): the bash is a bug-only EN initiative (fix BFs plus investigation tasks where the cause is unknown), drained under its own bugbash policy for skills, retries and routing (chosen over mixing in the project tasks the bugs touch, and over a staged reproduce→fix→verify chain per bug).
Operator decision (2026-12-05): the operator approves the proposed bugbash plan as a whole (dropping or editing items) before any task is minted; only then is the drain runnable. Supersedes the earlier same-day decision that each finding is qualified one by one in a pool. Chosen over per-finding qualification and over auto-minting with the drain start as the only gate. Selection still stays with the operator, consistent with the Einstein decision of 2026-11-04.
Operator decision (2026-12-05): reproducer validation = cross-check + approval + challenge stop. The hunter writes each reproducer and its expectation source; a second agent on the other provider confirms during triage that it fails for the stated reason; the operator sees both at plan approval; at mint, reproducers land as pending tests (e.g. node --test `todo`); any rung may challenge a reproducer with evidence, which stops the climb and routes to the operator instead of escalating (chosen over operator approval alone, and over rung 1 writing the test under review).
Operator decision (2026-12-07): add tests/fixtures/review-coverage.json to spec.effects.writes and verify coverage-map entries plus routed worker-home skill visibility (BF-MXAA9YWXINZK) in AC2 per the pre-drain Socrates critique of T-MXAB5A9S9HAV (chosen over leaving coverage-map drift to fail review-inventory mid-drain).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).

## Agent decisions

Agent decision (2026-12-08, yolo): implement the V2 schema additions from docs/research/bugbash-method.md (hunter, recordsSnapshot, rungReserveUsd, reproducer.sha256, crossCheck.provider constraint, and omitting ceiling_usd check from pure validatePlan) alongside AC1 fields, keeping validatePlan pure with { now } injection and requiring Coverage, Findings, and Excluded sections in PLAN.md. Why: T-MXAB57HOVOLK V2 explicitly instructs T-MXAB580TM4RP to adopt these additions while keeping machine-state remaining_usd checks at approval. Alternatives: implement only pre-V2 AC1 fields (rejected: would break downstream T-MXAB58FTR9JT, T-MXAB597NJB5K, and T-MXAB59JRSQSG); couple validatePlan to machine budget files (rejected: violates pure validator contract).
Agent decision (2026-12-08, yolo): no Socrates panel rerun at execution (R-spg1). Why: this task executes an already-minted, operator-reviewed spec derived from docs/research/bugbash-method.md V2 (passed 3-seat Socrates panel in T-MXAB57HOVOLK) and pre-drain panel repairs in CH-MXD8FZRE53RD. Alternatives: rerun a Socrates panel on the code diff (rejected: reviews code rather than a drafted spec); route for a new panel (rejected: no spec ambiguity remains).
Agent decision (2026-12-08, yolo): add changelog.d/t-mxab580tm4rp.md and register ops/bugbash_format.mjs beside plugin/skills/bughunt/SKILL.md in tests/fixtures/review-coverage.json. Why: shipping plugin/skills/bughunt/SKILL.md causes orbit update to sync the skill into ~/.agents/skills and Router worker homes (adopter-visible change), and registering ops/bugbash_format.mjs matches existing ops/*.mjs coverage entries. Alternatives: omit changelog fragment (rejected: AGENTS.md requires a fragment for orbit update skill sync changes); register only SKILL.md in review-coverage.json (rejected: minor inconsistency with other ops modules; easy to adjust).
