---
id: BF-MVZTXGHN877Y
title: "Codex launches with a writable sandbox persist trusted project entries in the operator's Codex config"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "An Orbit Codex launch that needs a writable sandbox (BATCH unit, headless dispatch) no longer leaves a new or changed [projects.<worktree>] trust_level entry in the CODEX_HOME config.toml it runs under, including when that entry was explicitly untrusted. Proven by a fixture-client test that runs the installed-client argv shape against a loopback fake provider in a scratch HOME/CODEX_HOME and compares config.toml bytes before and after; the test fails on the current argv. If no launch form avoids the write, the launch records and reverses only its own entry, atomically and without touching concurrent edits, and the test proves that instead."
    check: { command: "node --test tests/codex-trust-write.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 42.458616, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 795, cache_creation: 602182, cache_read: 155997001, output: 321929 } }
---

Found during the Router v2 probes (RS-MVZSKHQ8INAX). In Codex 0.166.0, `codex exec` with any writable sandbox, set by
`-s workspace-write`/`danger-full-access` or `-c sandbox_mode=...`, writes `[projects."<cwd>"] trust_level = "trusted"`
into the `CODEX_HOME` config.toml at launch. It does this even with `--ignore-user-config`, over an explicit
`untrusted` entry, and despite a `-c projects.<cwd>.trust_level` override. `read-only` does not write. Evidence:
[v2 result](../docs/research/model-routing-probes.md#recorded-v2-native-result--2026-11-03) and the
[trust-write runner](../docs/research/model-routing-codex-trust-write.mjs).

Orbit's existing launches therefore grant persistent trust to every worktree they run in: `chain/codex-agent.mjs`
(`-s danger-full-access`), yolo headless/interactive (`--dangerously-bypass-approvals-and-sandbox`, check whether it
writes too) and dispatch. Persisted trust loads that directory's project `.codex/config.toml` and hooks in later
sessions that read the user config. That is a trust grant the operator did not make, and the entries accumulate
for removed worktrees.

Investigate supported launch forms first (a dedicated `CODEX_HOME` per worker needs its own login; app-server
config writes; any flag that suppresses the persist). Do not use `--dangerously-bypass-hook-trust` or edit trust for
directories Orbit did not launch. Report the operator-facing choice if the only fix needs a login or changes
defaults. The Router's held writable-Codex surface ([EN-MVZTVZ53XMQO](archive/en-mvztvz53xmqo.md)) depends on the same answer.

Update (2026-11-03): the v2.1 run qualified a dedicated, separately logged-in `CODEX_HOME` as a contained form. A
`workspace-write` worker under `~/.codex-router-worker` wrote its trust entry there, and the operator's
`~/.codex/config.toml` stayed byte-identical ([v2.1 result](../docs/research/model-routing-probes.md#recorded-v21-result--2026-11-03)).
That is the leading fix; it needs the operator's one-time login per machine, so make the home configurable and say
what happens when it is absent (fall back to read-only or refuse, never to the operator's home silently).

## Cause and fix (2026-11-03)

Confirmed offline with the installed client (docs/research/model-routing-codex-trust-write.mjs): every writable
form persists trust, including Orbit's yolo `--dangerously-bypass-approvals-and-sandbox`, and an already-trusted
directory is not rewritten. No launch flag avoids it. The fix is the task's fallback: `lib/codex-trust.mjs`
snapshots the launch directory's `[projects."<dir>"]` table before Codex starts and, when Codex exits, removes a
new trust-only table or restores a flipped `trust_level` line, keeping every other byte and re-reading the file if
another writer changed it meanwhile. `chain/codex-agent.mjs` (BATCH units, except design-map study profiles) and
`ops/dispatch_headless.mjs` (headless Codex) call it. tests/codex-trust-write.test.mjs drives both launch paths
with a stub `codex` that persists trust as 0.166.0 does (both fail without the fix), and runs the installed client
against a loopback provider when one is present.

Agent decision (2026-11-03, yolo): reverse the launch's own entry on exit rather than give Orbit's existing Codex launches a dedicated CODEX_HOME. Why: a dedicated home would hide the operator's Codex config (models, MCP servers, notify hook) and move session logs away from Orbit's usage readers; reversal keeps all of that and restores the operator's trust decisions. Alternatives: a dedicated CODEX_HOME for every Orbit launch (rejected: breaks usage readers and the notify hook, and needs a login per machine; kept for routed launches in Router S3); pre-trusting the directory so Codex writes nothing (rejected: that is itself an unrequested trust grant).

Agent decision (2026-11-03, yolo): leave interactive `codex` launches as Codex behaves. Why: the operator is present in an interactive session and AC1 scopes the fix to BATCH units and headless dispatch. Alternatives: wrap the zsh `codex` function with snapshot/restore (rejected: changes an operator-driven session without a request); refuse the bypass flag interactively (rejected: removes yolo's documented behaviour).

Lesson: none. The trust write is now pinned by a fixture-client test that fails if a client stops persisting.
