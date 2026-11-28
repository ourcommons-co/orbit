---
id: NF-MV3HDH7EKTWV
title: "Socrates: compare profiles on a fixture set of notes with planted flaws"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - NF-MV3HDH37V1T5
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/socrates.mjs eval --set <dir> --profile <a> [--profile <b> ...]` runs each profile over every note in an eval set and scores it. Each note in the set has a sidecar <note>.flaws.json listing planted flaws: {id, kind (false premise, unsupported claim, missed alternative, wrong consequence, existing duplicate), match: words or a regex}. A flaw counts as found when a finding in the critique matches it. The report gives, per profile: flaws found out of planted, findings that match no planted flaw (for the operator to judge), cost from the provider's usage, and the profile hash. It writes `<set>/results/<date>-<profiles>.md` and `--json`. Tested with a stub reviewer over a two-note fixture set."
    check:
      command: "node --test tests/socrates-eval.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Orbit ships a small starter set in templates/socrates/eval/ (at least three generic notes with planted flaws, naming no project), so a new profile can be compared with the default before the operator builds a project set. The eval refuses a set with no flaws files."
    check:
      command: "node --test tests/socrates-eval.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md explains the eval: how to build a set from real notes, how to plant flaws, how to read the report, and that the matching is a coarse signal for the operator's judgment, not a verdict."
    check:
      command: "grep -q 'socrates.mjs eval' docs/SOCRATES.md && grep -q 'flaws.json' docs/SOCRATES.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-2-0-5, unit: 5, model: gpt-6.1-sol, pr: 260, cycle_minutes: 66, ci_attempts: 2, first_pass: false }
---

Shaping Socrates (NF-MV3HDH37V1T5) is guesswork without a way to tell whether a change helped. This gives the operator
a cheap A/B: run two or more profiles over the same notes, each with known planted flaws, and see which finds more,
at what cost (2026-10-11 Einstein brainstorm, idea note `2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md`
in the ideas folder). Planted-flaw recall is a coarse proxy, so the report also lists unmatched findings for the
operator to judge. The research behind the brainstorm found LLM judges unreliable on absolute quality (Si, Yang,
Hashimoto 2024, arxiv 2409.04109), so the eval counts known flaws rather than asking a model to grade critiques.

Agent decision (2026-10-11, yolo): planted flaws with word or regex matching, not an LLM grader. Why: deterministic,
cheap and testable; an LLM grader adds the unreliability being measured. Alternatives: an LLM-as-judge score
(rejected: calibration, per the research); operator rating only (rejected: does not scale across variants; the
report still shows everything for the operator to read).
Agent decision (2026-10-11, yolo): a separate task from profiles, runnable alongside Einstein. Why: profiles are what
Einstein needs; the eval is the operator's experiment tool and touches no Einstein file. Alternatives: fold it into
the profiles task (rejected: 8 points in one unit).

Agent decision (2026-10-13, yolo): route undone, back to owner agent, by the program session. Why: program 2026-10-11-3 routed units 5-8 of socrates-einstein-2 ops (#258) when both of unit 5's agents hit the Codex vendor error "Selected model is at capacity"; a probe of gpt-6.1-sol at 08:15Z answered, so the capacity condition has passed and the lane hold 5674f289 is released. Alternatives: wait for the operator (rejected: a transient vendor condition, not a decision); switch the lane to Claude (rejected: the operator asked for Codex, and a started stage's plan is not edited).

Agent decision (2026-10-13, yolo): implement eval as a separate fixture/scoring module sharing Socrates' existing read-only turn function, with strict JSON findings and provider-reported costs only. Why: preserves profile security and deterministic per-finding scoring with no extra model turn. Alternatives: invoke the single-file CLI and scrape Markdown (rejected: overwrites critiques and loses raw usage); use a model grader (rejected: adds cost and nondeterministic grading).
