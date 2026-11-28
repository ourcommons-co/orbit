---
id: RS-MVUBTHCDWW48
title: Probe Beam through Mirror on Reflection's own API with one tool call, to see whether the native route clears the reasoning-replay wall
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-intake-harnesses.md's `## Trial record` gains a `### Native Mirror probe (2026-10-30)` subsection recording one unattended Mirror 0.1.1 turn on Reflection's own API (`mirror exec` with `--api reflection --model Beam-1.0-501B-A23B`, key from REFLECTION_API_KEY, in the operator-trusted probe folder) whose prompt forces exactly one shell tool call and then a final reply, so the second model request must carry the tool result and the earlier reasoning. It records the exact invocation, the Mirror version, whether the turn completed (with the event or session-record excerpt), the request count and spend (under USD 1), and a one-line verdict: the native route runs a tool-using Beam turn, or it fails and how. It also states what this means for the parked Codex-door trial (CH-MVHREO6SD9QN) and for Orbit's Mirror adapter (NF-MVOJ06M8FWHS), without changing either."
    check:
      command: "grep -q '^### Native Mirror probe (2026-10-30)' docs/research/model-intake-harnesses.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (no key, no account or project name, no home folder in the record) included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18ad8-c98c-74c0-84c8-ab4125dc8390, usage: { input: 81359, cache_read: 1817856, output: 11239 } }
---

**Why.** The Codex-door Beam trial is parked (CH-MVHREO6SD9QN). RS-MVU7LQEKURME (#941) showed that OpenRouter's
Responses bridge rejects Beam's tool-result continuation, and the upstream asks for the earlier reasoning as
`reasoning_content`. Reflection's documentation (developers.reflection.ai/coding-agents-quickstart, read 2026-10-30)
settles the direct-Codex question: "The public API supports Chat Completions and Models, not the OpenAI Responses
API." Codex 0.165 speaks only Responses (`wire_api = "chat"` is no longer supported), so Codex cannot reach Reflection
directly. The same page says the model "needs the reasoning of every earlier assistant message" and that clients
such as OpenCode send `reasoning_content` back on multi-turn and tool calls. Mirror is Reflection's own harness and
defaults to Reflection's API, so it is the documented route that should satisfy that requirement. This probe tests
that with the smallest real tool-using turn, before any trial or grant is written for the native route.

**Preconditions (the operator's, 2026-10-30).** A Reflection platform account exists (the operator signed in and
named its project). The operator creates an API key and exports `REFLECTION_API_KEY` in the shell environment, and
opens Mirror once in a dedicated empty probe folder to trust it (Mirror 0.1.1 `exec` runs only in a trusted folder;
#928). The probe runs only in that folder; nothing in the record names it, the account or the project.

**Bounds.** At most three turns and USD 1 in total. Read the key only from the environment and never write it.
Do not install, upgrade or reconfigure Mirror, and do not trust any other folder on the operator's behalf. If
`exec` cannot run unattended with a tool call in 0.1.1, record the exact refusal: that is a result.

## Tests that prove it

- AC1's heading check, and tests/scan.test.mjs over the record.

## Execution record

One native Mirror 0.1.1 turn completed on Reflection with one successful `printf READY` shell call and a final
`READY` reply. Two completed model requests; USD 0 under the published free public-beta policy. Evidence and
limitations are in docs/research/model-intake-harnesses.md and docs/research/model-intake-native-mirror.json.
The parked Codex trial and Orbit's Mirror adapter are unchanged.

Agent decision (2026-10-30, yolo): use exec's unsaved automatic approval flag, low reasoning effort, two iterations and a 512-token completion ceiling for one turn. Why: the installed exec implementation leaves saved configuration unchanged and these limits cover the required tool exchange. Alternatives: default manual approval (rejected: exec cannot ask for shell approval); default unlimited iterations and max effort (rejected: unnecessary for this bounded probe).

Design map: not applicable (observational research; no design rationale or implementation change).
Lesson: none.
