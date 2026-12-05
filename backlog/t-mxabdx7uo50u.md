---
id: T-MXABDX7UO50U
title: "Document how a project keeps a checked diagram fresh: gate PRs that touch what it describes"
type: DO
status: TODO
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-architecture-map-durable-written-in-code.md", session: f4346857-2019-4669-8bd0-15f1aa75b126 }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/DIAGRAMS.md has a `## Keeping a diagram fresh` section saying: (a) Orbit's daily check only reports staleness in the DIAGRAMS row and fixes nothing, so the project owns its diagram's drift; (b) the recommended owner is the project's own CI, running the contract's `check <rules>` on a pull request that touches a path the rules read, so the author rebuilds the diagram while they know the change; (c) values that change with ordinary work (counts on cards) either stay out of the committed diagram or are accepted as rebuild churn, since they make parallel pull requests conflict; (d) Orbit's daily check stays the backstop, for adopters that do not gate and for drift a gate misses; (e) why the pull request is the place to check, in one or two sentences citing arXiv:2611.29916: 18% (33 of 184) of the dependency rules it studied were already broken when they were written, few broke later, and stale paths were mostly fixed in the same commit as the code, so most errors enter at write time; (f) the limits: a fresh diagram means only that it matches what the project's own rules extract (deterministic, not complete or correct), and keeping it fresh enforces no boundary, which is a separate rule check. The section names no project. Review item: the wording is reviewed in the pull request; the check proves the heading, the key terms and the citation are present in that section."
    check:
      command: "s=$(awk '/^## Keeping a diagram fresh/{f=1;next} /^## /{f=0} f' docs/DIAGRAMS.md) && printf '%s' \"$s\" | grep -q 'check <rules>' && printf '%s' \"$s\" | grep -qi 'pull request' && printf '%s' \"$s\" | grep -qi 'backstop' && printf '%s' \"$s\" | grep -qi 'count' && printf '%s' \"$s\" | grep -q '2611.29916' && printf '%s' \"$s\" | grep -qi 'boundar'"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "tests/diagrams.test.mjs pins the section: a test reads docs/DIAGRAMS.md and asserts the `## Keeping a diagram fresh` heading and that the section names the `check <rules>` verb, so a later edit that drops the guidance fails the suite."
    check:
      command: "grep -q 'Keeping a diagram fresh' tests/diagrams.test.mjs && node --test tests/diagrams.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

docs/DIAGRAMS.md explains how a project's diagram is checked against its code (the `check <rules>` / `render <rules>`
contract, the daily scheduled check, the Ops DIAGRAMS row). It does not say who keeps a diagram fresh. On an adopter
seen on 2026-12-05, a deterministic, code-proven diagram was stale on every daily check from 2026-11-29 to
2026-12-04 and had not been rebuilt in a month, because its CI deliberately left `check` out ("a stale diagram never
blocks a PR") and nothing else owned the drift. The DIAGRAMS row reported it each day; nobody acted. A diagram that
stays stale is worse than none, because readers trust it.

Add a `## Keeping a diagram fresh` section to docs/DIAGRAMS.md, after "Orbit's side". Cover points (a) to (f) in AC1, and
pin the section with a test in tests/diagrams.test.mjs. No code change: Orbit's check, row and schedule stay as they
are. Do not add a stale-streak escalation or an agent-facing query verb: the first was considered and set aside, and
the second waits for the adopter's pilot (see the decisions below). Keep Orbit general: name no project, route or
path from the adopter (tests/scan.test.mjs).

Background and evidence: the seedling note named in origin (product inspection, the retired project map's Experiment 2
in docs/DESIGN-MAP.md, and the external papers checked there).

## Evidence and how it bears on this task (checked 2026-12-05)

- **Supports the gate at the pull request.** *Does the Agent's Map Match the Territory?* (arXiv:2611.29916,
  https://arxiv.org/abs/2611.29916) checked about 41,000 path claims and 184 dependency rules in context files across
  about 3,300 projects. About 98% of path claims were accurate. 33 of the 184 rules (18%) were confirmed broken when
  they were introduced, and few that held at first broke later. Stale paths were mostly fixed in the same commit as
  the code (73% in AGENTS.md, 59% in CLAUDE.md). Most errors enter at write time and authors fix them there, so the
  effective check runs on the pull request. This is the citation for AC1 (e). Do not write that rules are "mostly
  wrong" when written: the figure is 18%. (Socrates caught this overstatement in an earlier draft of this task.)
- **Does not support a freshness gate, despite first appearances.** *Agents Out of Bounds* (GroundLM 2026 workshop at
  ACL, https://aclanthology.org/2026.groundlm-1.76/) and *Authorization Drift in LLM Agents* (arXiv:2611.09113) argue
  for deterministic boundary guardrails over trusting agents. A freshness gate keeps a picture current; it does not
  stop a boundary violation, since a diagram can faithfully show an unwanted dependency. These papers support
  boundary checks (AC1 (f) points at them as separate), not this section's gate.
- **Weakens part of it.** By the same 2611.29916 finding, a daily check catches little that a pull-request gate would
  not, because rules rarely decay after they are written. So point (d) says plainly that the daily check is a
  backstop, mainly for adopters that do not gate.
- **Not relevant here:** Gloaguen et al. (arXiv:2602.11988) is about context loaded into a session, not CI.
  MisalignmentBench is about long unsupervised runs. The spec-format and Repository Intelligence Graph papers bear on
  the adopter's pilot of an agent-facing map, not on this docs task.

Agent decision (2026-12-05): the section cites arXiv:2611.29916 for why the check belongs on the pull request. Why: it is the one peer-reviewable source that measures when architectural claims go wrong, and its answer (at write time) is the argument for the gate. Alternatives: no citation (rejected: the recommendation would rest on one adopter's anecdote); citing every paper from the seedling (rejected: the others bear on the map, not the gate).

Operator decision (2026-12-05): drift is owned by a product PR gate on watched paths. Product CI runs the mirror's `check` when a PR touches what the rules watch, so the author rebuilds the diagram and classifies new items while they know the change. This reverses the product's 2026-11-07 choice ("a stale diagram never blocks a PR"). Considered: Orbit escalating a stale streak (rejected: fixed days later, without the author's context) and both (rejected for now).
Operator decision (2026-12-05): product work is drafted in this note for the product backlog; Orbit mints one docs task, a "Keeping a diagram fresh" section in docs/DIAGRAMS.md. Any Orbit contract change (query verb, brief pointer) waits for the pilot. Considered: drafts only, and the pilot as an anonymised Orbit RS task (rejected: the worker would read another repo, and the question set would trip Orbit's name scan).

## Tests that prove it

- tests/diagrams.test.mjs: a new test that reads docs/DIAGRAMS.md, extracts the `## Keeping a diagram fresh` section
  and asserts it names `check <rules>`, the pull-request gate and the boundary limit (AC2).
- The existing suite, tests/scan.test.mjs included, stays green (AC3).
