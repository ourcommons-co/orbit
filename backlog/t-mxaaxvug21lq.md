---
id: T-MXAAXVUG21LQ
title: "Dual-stance Socrates: isolated adversarial and constructive critiques in one panel pass, with a stance tally"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - BF-MXBURT7H6CX5
  - EN-MXAA9ZWKRYRM
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md", session: af16881a-1fbd-4484-9783-2a1e508c29ac }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`node ops/socrates.mjs panel --file <note.md> --context <checkout> --stances adversarial,constructive` runs one turn per reviewer per stance, each with no other turn's critique in its prompt; the adversarial stance uses the profile `--profile` names (default `default`), the constructive stance uses the shipped `constructive` profile (templates/socrates/constructive/, overridable by a project profile of that name); each critique is written to its own path, and the panel record names each turn's reviewer, stance, status, model and critique path. Without `--stances` the panel's behaviour and record are unchanged."
    check: { command: "node --test tests/socrates-panel.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The record's `## Adversarial review` skeleton names raisers as `<reviewer>/<stance>` when stances are used, and `socrates panel check` accepts those raisers only for turns that ran, refusing a stance that did not run."
    check: { command: "node --test tests/socrates-panel.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`node ops/socrates.mjs panel tally --dir <folder> [--json]` reads every write-up whose panel record used stances and prints, per stance, the counts of Accepted, Rejected and Deferred challenges and how many challenges both stances raised; a write-up with no synthesis is listed as skipped with its path, never counted as zero."
    check: { command: "node --test tests/socrates-panel.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md's Panel section documents `--stances`, the constructive profile, the isolation rule and `panel tally`, and says the tally counts the author's dispositions, which is not a measure of quality; a changelog fragment changelog.d/t-mxaaxvug21lq.md names the new flag and that leaving it off keeps today's panel."
    check: { command: "grep -q -- '--stances' docs/SOCRATES.md && grep -q 'panel tally' docs/SOCRATES.md && test -f templates/socrates/constructive/practices.md && test -f changelog.d/t-mxaaxvug21lq.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/socrates_panel.mjs }
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: path, ref: ops/socrates_profile.mjs }
    - { kind: path, ref: templates/socrates/default/practices.md }
    - { kind: interface, ref: "socrates-panel skill and frontier panel synthesis", from: EN-MXAA9ZWKRYRM }
  outputs:
    - { kind: interface, ref: "socrates panel --stances", ac: [AC1, AC2] }
    - { kind: path, ref: templates/socrates/constructive/practices.md, ac: [AC1, AC4] }
    - { kind: interface, ref: "socrates panel tally", ac: [AC3] }
    - { kind: doc, ref: docs/SOCRATES.md, ac: [AC4] }
    - { kind: doc, ref: changelog.d/t-mxaaxvug21lq.md, ac: [AC4] }
  effects:
    writes: [ops/socrates_panel.mjs, ops/socrates.mjs, templates/socrates/constructive/practices.md, docs/SOCRATES.md, changelog.d/t-mxaaxvug21lq.md, tests/socrates-panel.test.mjs]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { harness: antigravity, session: af284329-3666-4438-86fd-d654d00c59b0 }
---

Socrates and the panel are adversarial by design: the default practices ask whether the problem is real, what already
exists, what is wrong or unverified, the biggest risk and whether the decision is justified
(templates/socrates/default/practices.md). The operator asked to run an adversarial and a constructive critique at the
same time, isolated from each other, "to see what different approaches bring in terms of improvements to the work".

Operator decision (2026-12-05): mint all four pieces as one initiative: the drain hold on High-tier pull requests, dual-stance Socrates, the post-drain integration red team and the PM tandem playbook. Considered: dropping the post-drain red team; dual-stance as a research task first.

The operator's words (2026-12-05): "Perhaps an adversarial and constructive Socrates run can happen at the same time (isolated from each other) to see what different approaches bring in terms of improvements to the work?"

Isolation matters because debate between agents does not reliably beat independent samples
(https://arxiv.org/html/2502.08788v3) and a weaker voice can pull a stronger one off course
(https://arxiv.org/html/2509.05396v1): each turn sees only the document, never another critique; the author
synthesises, as the panel already requires.

The constructive profile's practices ask, concretely and briefly: what would make this work better; a stronger
alternative or a smaller version worth building first; what the note under-uses that already exists (cite files and
task ids); and the one change with the largest upside. It does not hunt for faults; that is the adversarial stance's job.

Agent decision (2026-12-05, yolo): measure "what each stance brings" by the author's dispositions in the existing synthesis table (`parseDispositions` format), tallied per stance, rather than with `socrates eval`: eval counts planted flaws found, which measures fault-finding and would score a constructive stance as failing by construction. The docs must say the tally is a disposition count, not a quality measure. Alternatives: `socrates eval` over planted flaws (rejected: it scores fault-finding, so the constructive stance fails by construction); a planted-improvement eval set (rejected: no such fixture exists; mint it as found work if the tally proves too weak).

Turn cost: `--stances adversarial,constructive` doubles the panel's turns. The implementer decides whether the
constructive stance runs on every reviewer or on one (record it as an agent decision); the repeat-pass rule
(`--again`) still applies per document, not per stance.

Agent decision (2026-12-07, yolo): run every requested stance on every requested reviewer (one turn per reviewer per stance, doubling turns for adversarial,constructive) and emit a Stance column in the panel record table when --stances is used while keeping parsePanelRecord backward-compatible. Why: matches AC1 ("one turn per reviewer per stance"), keeps reviewer families symmetrical across stances so the stance tally is not confounded with model choice, and lets callers narrow cost with --reviewers. Alternatives: run the constructive stance on a single reviewer only (rejected: confounds stance differences with model-family differences and contradicts AC1's one-turn-per-reviewer-per-stance contract); overload the existing 6-column Reviewer cell with <reviewer>/<stance> instead of adding a Stance column (rejected: weakens explicit stance reporting in the panel record and requires string splitting in every table reader).

Tests that prove it: extend tests/socrates-panel.test.mjs, running the command as a child process with stub reviewer
binaries on PATH and a temporary HOME, as the existing panel tests do. Assert per-stance critique paths and record
rows, that no turn's prompt contains another turn's critique text, the `<reviewer>/<stance>` raiser check (accept and
refuse), the tally's counts over hand-built write-ups, and the skipped write-up case. Assert today's record bytes are
unchanged without `--stances`.
