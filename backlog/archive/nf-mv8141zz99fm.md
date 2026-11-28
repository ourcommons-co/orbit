---
id: NF-MV8141ZZ99FM
title: Isolate and record design-map treatment and control exposure for prospective program measurement
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Fixture tests drive the real program-unit launch path with a frozen assignment manifest: control gets no map pointer, snippet or corpus access and the default review profile; treatment gets a nonempty domain-selected snippet plus pointer and the rendered training profile. Initial launches and recoveries preserve assignment and record prompt, profile and corpus hashes. Non-study programs retain existing behavior."
    check:
      command: node --test tests/design-map-study.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Study preparation refuses a stale or incomplete held-out split, creates a training snapshot containing exactly the non-held-out entries with rebuilt indexes, and prevents either critic from reading held-out entries or eval sidecars. Fixtures prove rejection of a full-map corpus, answer-key access, missing treatment domains, empty snippets and altered frozen input; no tests use live maps or providers."
    check:
      command: node --test tests/design-map-study.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the shipped study setup and teardown, assignment and exposure evidence, read isolation and failure behavior; operator-docs tests pair the documented interface with its implementation."
    check:
      command: node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "In a study, both arms' unit launches and the unit's review load no user MCP server (the user-scope design-map server serves the full live map): Claude runs with --strict-mcp-config and no server, Codex with every server `codex mcp list` reports switched off and rechecked off. Each launch and review record carries the effective MCP inventory. Fixture provider binaries prove it for both providers; non-study launches keep today's arguments."
    check:
      command: node --test tests/design-map-study.test.mjs
      expected_exit: 0
---

Found while registering RS-MV7VMKP250RA. `ops/design_map.mjs` records a held-out list but its render/search
paths use the whole supplied map, and the rendered profile exposes that map through `corpusDir`.
`lib/design-map-brief.mjs` likewise uses every supplied entry. The Ops task brief is not evidence of a
program unit's prompt: `chain/briefs/BACKLOG-UNIT.md` and the actual launch path need explicit study exposure.
There is no per-unit study assignment switch in the inspected config. A comparison without these controls
can leak the answer source or silently run two identical arms.

Implement opt-in experiment preparation and launch controls for the protocol in
`docs/research/design-map-measurement.md`. Keep state scoped to the study; never toggle the installed copy
or shared live project config between units. The full source map stays unchanged. Do not begin a study,
make model calls, or change ordinary map behavior as part of this feature. Interface names are proposed
until designed and documented; the measurement remains blocked until fixtures and a dry launch prove exposure.

## Tests that prove it

- Test the preparation/assignment module through its exports over hand-built maps, held-out metadata,
  assignment rows and malformed inputs, with one assertion group per refusal and invariant above.
- Run preparation and launch commands as child processes in scratch repositories with temporary HOME,
  fixture provider binaries and `withoutOrbitEnv`; inspect actual generated prompts, allowed read roots,
  review profile selection and exposure records on first launch and recovery.
- Include both provider launch paths and a non-study regression case. Never use the operator's real HOME,
  checkout, source map, subscriptions or services. Use `tests/helpers/ops-fixture.mjs`.

Agent decision (2026-10-14, yolo): implement exposure controls before enrolling the measurement program. Why: the existing full-map renderer and separate program launch path cannot establish the registered contrast or held-out isolation. Alternatives: change shared config between units (rejected: races and effects on other sessions); trust prompt instructions to hide the answer key (rejected: read access would still contaminate the study).

Agent decision (2026-10-15, yolo): add AC5 for the coordinating session's scope addition (user MCP servers excluded from study unit launches and reviews, inventory recorded). Why: the coordinating session asked for it to be recorded with acceptance-criteria wording, and the user-scope design-map server would otherwise serve held-out entries to both arms. Alternatives: fold it into AC1's text (rejected: a task's criteria are not rewritten); leave it as prose (rejected: nothing would check it).

Agent decision (2026-10-15, yolo): the study is a folder outside every repository with a program-scoped switch at `<programs>/<id>/study.json`; `ops/design_map_study.mjs` serves `orbit design-map study ...` and `orbit chain review`, and the launcher composes each unit's prompt and isolation words from the frozen assignment at launch time, recovery included. Why: no shared config is toggled, the handover stays the run's own and a recovery cannot change arm. Alternatives: a run.json flag set at `orbit chain start` (rejected: needs program-runtime changes and can differ between a lane's runs); writing the study block into handovers (rejected: a supervisor-written recovery handover would drop it).

Agent decision (2026-10-15, yolo): Codex units in a study run under a permission profile (read-only base, `/` writable, network on, the arm's roots denied) instead of danger-full-access; Claude units get Read/Grep/Glob deny rules, and their shell reads stay unsandboxed and recorded as such (found work NF-MV8N8UDDCJGF). Why: `codex sandbox` probes on codex-cli 0.160.1 showed the profile denies the roots while writes, network and the gh keyring still work; a Claude sandbox for whole units cannot be verified without a model call, which this task forbids. Alternatives: Claude Code sandbox for units now (rejected: untested, could break gh and pushes); no execution read isolation (rejected: the protocol requires no map access for control).

Agent decision (2026-10-15, yolo): refuse a study launch whose unit runs Codex while the study's reviewer is Codex. Why: a probe showed `sandbox-exec: sandbox_apply: Operation not permitted` when a Codex seatbelt sandbox nests inside another, so the unit's review would fail mid-unit. Alternatives: run the review outside the agent's process tree (rejected: needs a new supervisor step); drop the unit's sandbox (rejected: loses read isolation).

Agent decision (2026-10-15, yolo): worked in a worktree this session created (EnterWorktree, branch worktree-nf-mv8141zz99fm-study-exposure) instead of the dispatched one. Why: Orbit's rule-bypass guard refused writes in the dispatched worktree, which held no session lock, and said to work only in one I created. Alternatives: lock the dispatched worktree by hand (rejected: forging a claim works around the guard); route the task (rejected: the guard itself names a permitted path).
