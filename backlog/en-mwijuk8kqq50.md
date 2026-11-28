---
id: EN-MWIJUK8KQQ50
title: "Router remediation: route well-specified unattended work cheaply and let sessions delegate to cheap children"
type: EN
status: TODO
owner: agent
stream: implement
kind: docs
points: 3
depends_on:
  - T-MWIJU21R062L
  - T-MWIJUFXWQRNQ
  - T-MWIJUGE5CQQE
  - T-MWIJUH1SR9BO
  - T-MWIJUI0XQWFL
  - T-MWIJUHJ8YQ76
  - T-MWIJUIHEA218
  - T-MWIJUIRWORYB
  - T-MWIJUJ0841W7
  - T-MWIJUJ7LPLM9
  - T-MWIJUJFHV3CW
  - T-MWIJUJPQDG7L
  - T-MWITGRNSMIV7
  - BF-MWJ6D2GX8ELA
  - BF-MWJ6D32BLYRY
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "(a) A headless 'Let Orbit decide' dispatch of a task with a filled spec block and `consequence: low` is logged with a characterization reason other than missing-characterization and `policy.fallback: false`; T-MWIJUI0XQWFL's results section records it."
    check: { command: "grep -q '## Results' backlog/t-mwijui0xqwfl.md || grep -q '## Results' backlog/archive/t-mwijui0xqwfl.md", expected_exit: 0 }
  - id: AC2
    covers: docs-accurate
    text: "(b) A routed headless parent requests and reads at least one managed read-only child: its file under .orbit/router/parents/ shows a child, and `orbit router child run` printed the child's final message. Recorded in this file under '## Evidence' as a line that begins `- headless parent <parent id>: child <child key>`, followed by the child's state, its artifact path and the first line of its final message."
    check: { command: "cat backlog/en-mwijuk8kqq50.md backlog/archive/en-mwijuk8kqq50.md 2>/dev/null | grep -qE '^- headless parent [0-9a-f-]{36}: child '", expected_exit: 0 }
  - id: AC3
    covers: docs-accurate
    text: "(c) An interactive task session logs `manual-unrouted` with the operator's model unchanged, carries ORBIT_ROUTER_PARENT, runs a managed child, and its parent is revoked on exit; after T-MWIJUJPQDG7L an ordinary Agent call in that session still works. Recorded under '## Evidence' as a line that begins `- interactive parent <parent id>: manual-unrouted`, followed by the launch id, the model, the child and `revoked`."
    check: { command: "cat backlog/en-mwijuk8kqq50.md backlog/archive/en-mwijuk8kqq50.md 2>/dev/null | grep -qE '^- interactive parent [0-9a-f-]{36}: manual-unrouted'", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "Every member is DONE and the whole suite passes on main."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: backlog/t-mwijui0xqwfl.md }
    - { kind: doc, ref: docs/ROUTER.md }
    - { kind: interface, ref: "orbit router child run" }
  outputs:
    - { kind: path, ref: backlog/en-mwijuk8kqq50.md, ac: [AC1, AC2, AC3] }
  effects:
    writes: [backlog/en-mwijuk8kqq50.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 43cd7f01)

All 15 members are DONE, so what is left is the evidence this initiative closes on. The sweep (DO-MWXJLF7QVFTQ)
found AC2 and AC3 passing with nothing done: each grepped for '## Evidence', which their own command text
contained. Each check now looks for an evidence line at the start of a line, in the shape its criterion gives,
so both fail today.

- **AC1 holds already.** backlog/t-mwijui0xqwfl.md has its '## Results' section, with three routes logged with
  `fallback false`. The closer marks it with that as the evidence.
- **AC2 has never happened on this machine.** Every parent file under `.orbit/router/parents/` in the main
  checkout has `children: {}`, and there is no `.orbit/router/children/` folder. A routed headless worker is
  itself a parent, so it can run `orbit router child run` and record the result here. It needs a current Router
  activation; the capability catalogue has no id for that, so `capabilities.required` is empty and this line says it.
- **AC3 needs an interactive task session**, the kind `_agent_launch` starts from the Ops menu. A headless worker
  cannot produce it. An agent in an interactive session can.

So this task is not for an unattended launch: the sweep's exclusion stands, and it is done in one attended
session that records (b) and (c) together. The earlier line below about recording what S17 still lacks is moot:
CH-MW2S3PNR0GSW, T-MW8JQAKLWJ1P and EN-MW2S3LG99DUC are all DONE. Points: 3, for an evidence close.

Orbit-dev has run `router.mode: automatic` (policy `orbit-best-guess-v1`) since 2026-11-09, but the main checkout's
`.orbit/router/launches.jsonl` (read 2026-11-16) shows it barely routes: of 50 automatic launches, 4 were routed, all
to the capable default `codex/gpt-6.1-sol` high, and no cheap worker (DeepSeek, Reflection, Mirror) has run outside
the 2026-11-09 qualification. Three causes, each with its members:

- **(a) Tasks are never fully characterized.** No task carries the write scope the Router needs
  (lib/router/characterization.mjs:17), nothing sets complexity, so every launch is `missing-characterization` and
  falls back. Members: [T-MWIJUFXWQRNQ](t-mwijufxwqrnq.md) (spec complexity), [T-MWIJUGE5CQQE](t-mwijuge5cqqe.md)
  (starter spec on new tasks), [T-MWIJUH1SR9BO](t-mwijuh1sr9bo.md) (about ten verified specs),
  [T-MWIJUI0XQWFL](t-mwijui0xqwfl.md) (measurement, the operator's dispatch), [T-MWIJUHJ8YQ76](t-mwijuhj8yq76.md)
  (EN-3 switch-on, after the measurement).
- **(b) Unattended parents never delegate.** Nobody tells them they can, a parent can't read a managed child's raw
  output, and read-only native children are held under the writable parents every real launch registers. Members:
  [T-MWIJUIHEA218](t-mwijuihea218.md) (enforce read-only native children, then allow them under writable parents),
  [T-MWIJUIRWORYB](t-mwijuirworyb.md) (readable child result and a contract template),
  [T-MWIJUJ0841W7](t-mwijuj0841w7.md) (headless brief section), [T-MWIJUJ7LPLM9](t-mwijuj7lplm9.md) (BATCH brief
  section).
- **(c) Interactive sessions can't delegate, and their skip looks like a failure.** Members:
  [T-MWIJU21R062L](t-mwiju21r062l.md) (log `manual-unrouted`), [T-MWIJUJFHV3CW](t-mwijujfhv3cw.md) (interactive
  parents, managed children), [T-MWIJUJPQDG7L](t-mwijujpqdg7l.md) (interactive native children, passthrough guard).

Order: T-MWIJU21R062L first (it makes the rest measurable), then (a) to the measurement, then (b), then (c). The
EN-3 switch-on waits for the measurement.

Related, not members: T-MW8JQAKLWJ1P (finish live qualification and activation) must re-qualify native children after
T-MWIJUIHEA218 and T-MWIJUJPQDG7L change how they launch. EN-MW2S3LG99DUC (S15) keeps writer leases, the supervisor
and cross-harness launch, and builds on T-MWIJUIRWORYB's result shape. CH-MW2S3PNR0GSW (S17, run Orbit's own
repository in automatic) is still TODO although orbit-dev already runs automatic: whoever closes this initiative
records there what S17 still lacks, or closes it.

Operator decision (2026-11-16): approved this plan, including (c), which extends the 2026-11-09 amendment ("Interactive selection does not change") so an interactive session carrying a task may delegate to qualified read-only children while its own model stays the operator's.

The 2026-11-16 Socrates critique (Claude) changed the plan: read-only native children must be enforced before they are
allowed under writable parents (T-MWIJUIHEA218); specs are hand-verified rather than backfilled from task text
(T-MWIJUH1SR9BO); the spec requirement is EN-3's switch-on and lives in ops/task-spec.mjs (T-MWIJUHJ8YQ76); and a
measurement checkpoint precedes it (T-MWIJUI0XQWFL). Its advice to park (b) and (c) until the measurement was not
taken, because the operator asked for all three. The Codex critique did not run: Codex failed to load its config.toml
(`invalid transport` in `mcp_servers.design-map`).

Agent decision (2026-11-16, yolo): mint (b) and (c) now without making them wait on the measurement. Why: the operator asked for routing to work across (a) to (c) and approved the plan. Alternatives: park (b) and (c) behind the measurement (rejected: contradicts the operator's request); drop (c) (rejected: interactive sessions are where most work happens)

Operator-only (your own terminal): renew the Reflection and DeepSeek allowance bounds in the activation, which
expired 2026-11-16, and re-record Mirror G1 if Mirror stays in use.
