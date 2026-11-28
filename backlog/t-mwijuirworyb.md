---
id: T-MWIJUIRWORYB
title: Return a managed Router child's final message, receipt and acceptance verdict, and print a contract template
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router child run --input <contract.json>` prints, besides the artifact path, the child's final agent message (taken from the run's JSONL), its receipt state and its acceptance verdict, in text and under `--json`; a run whose JSONL has no final message says so rather than printing nothing. tests/router-managed-child.test.mjs drives the command with a stand-in executor and asserts all three, plus the missing-message case."
    check: { command: "node --test tests/router-managed-child.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit router child template [--mechanism managed|native]` prints a contract skeleton that `orbit router child request` accepts once its placeholders are filled (key, harness, role, summary, readOnly, scope, acceptance), and carries no model, effort, provider, budget or grant field; a test feeds the filled template back through request validation."
    check: { command: "node --test tests/router-child-request.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md documents `orbit router child template` and what `child run` returns; `orbit router --help` lists both."
    check: { command: "grep -q 'child template' docs/ROUTER.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/managed-child.mjs }
    - { kind: path, ref: ops/router.mjs }
  outputs:
    - { kind: path, ref: lib/router/managed-child.mjs, ac: [AC1] }
    - { kind: path, ref: ops/router.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC3] }
  effects:
    writes: [lib/router/managed-child.mjs, lib/router/children.mjs, ops/router.mjs, docs/ROUTER.md, tests/router-managed-child.test.mjs, tests/router-child-request.test.mjs]
  consequence: high
actuals: { model: gpt-6-astra, harness: codex, session: 01a1e232-408b-74d2-96f5-f1dcab3f6933, usage: { input: 70933, cache_read: 1218560, output: 8086 }, context_pct: 33.9 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

A managed child (`orbit router child run`, ops/router.mjs:357-369, lib/router/managed-child.mjs) writes raw Codex
JSONL to `.orbit/router/children/<parent>-<key>/artifact.txt`, and the parent gets only that path. A parent agent
can't easily use the result, and nothing helps it write a contract: the only examples are test fixtures (`childSpec`
in tests/helpers/practical-router.mjs).

This overlaps EN-MW2S3LG99DUC (S15), whose AC4 asks docs to say "how a parent reads the result", but S15 also carries
the supervisor, writer leases and cross-harness launch. This task is only the readable result and a template, so a
parent can delegate today. S15 keeps the rest and should build on this output shape.

Agent decision (2026-11-16, yolo): carve the readable result out of S15 as its own task. Why: S15's leases and supervisor are large and unrelated to reading a read-only child's answer. Alternatives: do it inside S15 (rejected: blocks delegation behind S15's whole scope); leave the raw artifact (rejected: parents won't use what they can't read)

Agent decision (2026-11-16, yolo): make managed runs readable text by default and keep the existing result fields under --json, adding final_message and final_message_status; preserve independent acceptance even when the message is missing. Why: parents can read the answer directly while structured consumers retain receipt and acceptance details. Alternatives: keep JSON as the only output (rejected: AC1 requires readable text); treat a missing answer as acceptance failure (rejected: output extraction must not redefine the independent contract).
