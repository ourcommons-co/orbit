---
id: EN-MVZTVZ53XMQO
title: "Router S3b: qualify the held Router launch surfaces (writable Codex workers, D2 isolation, Codex resume)"
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-routing-probes.md records a bounded continuation (V-X05, V-D01–D04 and a writable Codex worker in a dedicated, separately logged-in CODEX_HOME) with pass/fail/inconclusive per surface, usage and manifest hash. The heading check establishes structure only; the substance is reviewed in the PR."
    check: { command: "grep -q 'Recorded v2.1' docs/research/model-routing-probes.md", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
route: { class: ops, detail: "access: needs the operator to log in to a dedicated CODEX_HOME for writable Codex worker qualification, and an explicit go-ahead for a continuation run because router-live-v2 stopped on its containment stop condition" }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 24.998437, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 531, cache_creation: 460597, cache_read: 82223386, output: 243343 } }
---

Slice S3b of the [Router delivery plan](../../docs/plans/model-routing.md#s3b). Requirements R10, R16, R20; proposed tests T19, T20, T31, T32, T37, T38 in the
[Router design baseline](../../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Needs an operator login into a dedicated `CODEX_HOME` (access) and an explicit go-ahead for the continuation run, since `router-live-v2` stopped on its containment stop condition. Within the v1 caps. Verifies that no trust or configuration write reaches the operator `CODEX_HOME`, then native D2 write isolation and parent integration and `codex exec resume` under the managed contract.

Gate: G1 for the held surfaces. Rollback: Evidence only.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Operator steps (2026-11-03)

1. Create a dedicated Codex home outside any repository and log in with the same ChatGPT account, using the real
   binary rather than the shell's `codex` wrapper:
   `mkdir -m 700 -p ~/.codex-router-worker && CODEX_HOME=~/.codex-router-worker /opt/homebrew/bin/codex login`
   (add `--device-auth` if no browser is available). Credentials stay in that home; nothing is copied from `~/.codex`.
2. Check it: `CODEX_HOME=~/.codex-router-worker /opt/homebrew/bin/codex login status`.
3. The agent then runs protocol v2.1. It confirms with the trust-write runner that a writable worker under that home
   leaves `~/.codex/config.toml` byte-identical, then runs V-X05 and V-D01–D04, then records the result.

Agent decision (2026-11-03, yolo): run the v2.1 continuation under the operator's 2026-11-03 probe grant, within its remaining v1 caps (14 roots, 47 child turns), once the dedicated home exists. Why: the v2 stop condition was reconciled byte-for-byte and its cause isolated offline, and the continuation changes only the launch form that caused it. Alternatives: ask for a new grant (rejected: same scope, caps and harnesses as granted); continue without a dedicated home (rejected: it repeats the containment failure).

