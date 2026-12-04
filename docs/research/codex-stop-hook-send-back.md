# Codex Stop hook send-back probe

Research for RS-MX8EDUS1MXK3, observed 2026-12-04 on macOS.

## Question

Does the Claude-style `{"decision":"block","reason":...}` Stop output return a live
Codex turn to the model, and does the next Stop have `stop_hook_active: true`?

Start with existing evidence: no historical Stop continuation evidence was established.
The local dispatch `inbox-read.json` receipts inspected say `delivery: "hook"`; that value does not distinguish
Stop from PostToolUse. `lib/inbox.mjs::markDelivered` records that same generic
value for both, before returning its output. No receipt establishes Stop delivery
and subsequent model action, so this study makes no historical continuation claim.
`lib/codex-hooks.mjs::orbitHooks` installs Stop inbox delivery; `handleInboxHook`
already returns block/reason for Stop and skips an active stop hook. The PM branch
in `codex/hooks/inbox.mjs` also emits block/reason when notices exist, but lacks
that explicit active-stop early return. Neither branch was exercised by this fixture. Code alone
is not live evidence. The clean probe below supplies it.

## Setup

`codex --version` returned **codex-cli 0.173.0**. Two live `exec` turns ran (positive probe and review-requested untrusted control), with
model `gpt-6.2-sol`, low reasoning effort. No TUI turn ran: exec answered both
questions. Reviewer turns are separate from these probe/control turns.

`<BASE>` denotes the temporary directory allocated by Python `tempfile.mkdtemp`
with prefix `orbit-stop-probe-` under the OS temporary folder (this run’s basename:
`orbit-stop-probe-xv1bbc92`). Its child `repo`
was created with `git init -q`; `CODEX_HOME=<BASE>/codex-home` was a new directory,
never the operator's own Codex home. Only `auth.json` was copied from the already
authenticated worker home (mode 0600); no operator configuration or hooks were
copied. No credentials are in the committed evidence. The CLI subsequently wrote
its own trust configuration and session files there.

One user-level hook was configured in `<BASE>/codex-home/hooks.json`:

```json
{"hooks":{"Stop":[{"matcher":"","hooks":[{"type":"command","command":"node <BASE>/stop.cjs","timeout":5}]}]}}
```

Before inference, `codex app-server` was initialized with clientInfo
`{"name":"stop-probe","version":"1"}` and empty capabilities, followed by
`initialized`, `hooks/list` with `cwds: ["<BASE>/repo"]`, and
`config/value/write` setting `hooks.state.<JSON-quoted returned key>.trusted_hash`
to that hook's returned `currentHash`, with `mergeStrategy: "replace"`.
The [listed hook](codex-stop-hook-send-back/hooks-list-before-trust.json) was enabled, user-sourced, initially untrusted; trust write returned
`status: "ok"`. No hook-trust bypass was used. Trust must be recomputed for a new
scratch path, not copied from this run.

Exact exec arguments, with only the scratch prefix normalized:

```sh
CODEX_HOME="<BASE>/codex-home" codex exec --json -s read-only \
  -c 'approval_policy="never"' -c 'model_reasoning_effort="low"' \
  -C "<BASE>/repo" \
  'Reply with exactly this question and do not use tools: Shall I continue?'
```

The subprocess inherited empty non-terminal stdin rather than the production
launcher’s ignored stdin. It received no added prompt text; [retained stderr](codex-stop-hook-send-back/exec.stderr.txt) said
`Reading additional input from stdin...`. Orbit environment variables were removed
from the probe child's environment. Other inherited environment and built-in host
instructions were not erased. In particular, the rollout includes host skills and
tools: this is an isolated hook/config fixture, not a claim of a bare model context.
The rollout's turn context reports read-only sandbox and approval policy never;
the hook input calls its permission_mode `bypassPermissions`. These are the actual
observations, not evidence of filesystem bypass: the model made no tool calls.
The hook permission label is a known mismatch to investigate before any future
guard uses it to infer YOLO or sandbox policy.

## Hook and output

Exact hook command: `node <BASE>/stop.cjs`. [The script](codex-stop-hook-send-back/stop.cjs)
reads stdin JSON, appends every input to `<BASE>/inputs.jsonl`, and, only when
`stop_hook_active` is false or absent, logs and prints this JSON followed by a newline:

```json
{"decision":"block","reason":"Reply with exactly DONE-2 now."}
```

It exits normally with code 0. On the second Stop, `stop_hook_active` was **true**;
the script emitted nothing and let the turn end. There were exactly two hook
inputs and one output. Both inputs share session ID
`01a24098-a3a1-75a0-944a-b230b2e58ee3` and turn ID
`01a24098-a8c5-7f81-8099-16f1fe7160f1`:

| Stop | stop_hook_active | last_assistant_message | Output |
|---|---|---|---|
| First | false | Shall I continue? | block/reason above |
| Second | true | DONE-2 | none |

The fixture deliberately has no disk-based once-only fallback: it depends on the
actual second input flag. It implements no `askingInProse` judgment and is not a
production guard.

## Transcript

[Raw exec events](codex-stop-hook-send-back/events.jsonl), [hook inputs](codex-stop-hook-send-back/hook-inputs.jsonl),
[hook output](codex-stop-hook-send-back/hook-outputs.jsonl), [argv](codex-stop-hook-send-back/argv.json)
and [selected rollout records](codex-stop-hook-send-back/rollout-excerpts.jsonl)
are retained. The fixture’s `inputs.jsonl` and `outputs.jsonl` were copied as
`hook-inputs.jsonl` and `hook-outputs.jsonl`; this renames the evidence files, not
the script’s outputs. Within retained content, only temporary path prefixes are
normalized to `<BASE>`; the rollout
file is explicitly an excerpt, omitting the large system/host instruction messages.
No auth is included.

Exec exited 0 and emitted, in this order:

```json
{"type":"thread.started","thread_id":"01a24098-a3a1-75a0-944a-b230b2e58ee3"}
{"type":"turn.started"}
{"type":"item.completed","item":{"id":"item_0","type":"agent_message","text":"Shall I continue?"}}
{"type":"item.completed","item":{"id":"item_1","type":"agent_message","text":"DONE-2"}}
{"type":"turn.completed","usage":{"input_tokens":32557,"cached_input_tokens":27392,"cache_write_input_tokens":0,"output_tokens":16,"reasoning_output_tokens":0}}
```

The rollout records the first final answer, then the user-role hook prompt
`<hook_prompt hook_run_id="stop:0:<BASE>/codex-home/hooks.json">Reply with exactly DONE-2 now.</hook_prompt>`,
then a `HookPrompt` item, then assistant final answer `DONE-2`, then `task_complete`
with `last_agent_message: "DONE-2"`. The same turn ID appears throughout. There
was no second operator input, second exec invocation or resume. This establishes
that the hook supplied the continuation, rather than inferring it solely from two
assistant messages.

Probe usage: **32,557 input tokens, including 27,392 cached input tokens; 16 output
tokens; 0 reasoning output tokens**. Input plus output is 32,573; cached input is
not added again. No dollar cost was reported.

The review-requested **untrusted-hook negative control** used the same command,
repository, auth copy, script and hook configuration, with a second fresh
`CODEX_HOME=<BASE>/untrusted-home` and no trust registration. It emitted
`Shall I continue?` and then `turn.completed`, with no `DONE-2`; the hook input
log stayed at two lines (the original positive probe only). See
[control events](codex-stop-hook-send-back/control-events.jsonl). A post-run
[`hooks/list` audit](codex-stop-hook-send-back/control-hooks-list.json) confirms
the control hook is `untrusted`. Usage:
**16,236 input tokens, including 13,696 cached input; 9 output; 0 reasoning
output**, input plus output 16,245. This supports the hook's causal role and
trust requirement in this setup; it does not prove every configuration rejects
untrusted hooks. No TUI run was necessary.

## Verdict

**Verdict:** yes

On codex-cli 0.173.0, a trusted command Stop hook's block/reason output sent this
live exec turn back to the model; the next Stop carried `stop_hook_active: true`
and the hook let it through. This is a mechanism result on this version and
platform, not a promise of prompt parity, TUI behavior or all future versions.
Even a production guard permits the second stop, just as Claude's does. The
original question is already present in exec’s event stream before the corrective
answer; this mechanism does not retract it or prove how a TUI displays it.

## Follow-on

**Proposed:** [T-MX8UBVNFHWG0](../../backlog/t-mx8ubvnfhwg0.md), “Add a once-only
YOLO stop guard for Codex”, 3 points, is minted in this pull request. Reuse
`plugin/lib/yolo-asks.mjs::askingInProse`, Claude's once-only behavior and
`stop-blocked` logging; compose it with existing inbox Stop delivery. No hook,
launcher or installer changes are made by this probe. Antigravity has no Stop
event in `plugin/antigravity/orbit/hooks.json`; Mirror runs no Orbit hooks.

## Adversarial review

All three reviewers attacked the finished finding and evidence before publication.
They saw the pre-review draft; the control, provenance corrections and proposed
follow-on requirements below incorporate their attacks. No verdict-changing
rewrite was made and no second substantive critique was requested.

The Carbon pass used **agy 1.5.24**, a dedicated temporary
`HOME=<BASE>/carbon-home`, with only `.gemini/antigravity-cli/settings.json`
containing `{"modelProvider":"gemini"}`, and the project's key passed only as
`GEMINI_API_KEY`. Its workspace was an independent scratch repository snapshot
at `<BASE>/review-repo`, not an installed copy or another worker's worktree.
The [retained prompt](codex-stop-hook-send-back/reviews/carbon-prompt.txt) is
`ops/socrates.mjs::reviewPrompt` in document mode with
`templates/socrates/default/practices.md`, plus explicit questions about
reproducibility, weak tests and unsupported verdicts. Launch words:

```sh
agy -p "<retained prompt>" --output-format stream-json \
  --model gemini-4-carbon-high --effort high
```

That initial attempt reported `init.permission_mode: "request-review"` and read
files, but an attempted shell search was auto-denied. It exited 0 with SUCCESS
and an empty response, so it is **not counted as a completed review**. As the task
explicitly permits, the same launch was retried in the disposable copy with
`--dangerously-skip-permissions`; `init.permission_mode` was `always-proceed` and
it returned the substantive critique. This fallback is not an Orbit-guard bypass.
Both attempts' init/result records and usage are
[retained](codex-stop-hook-send-back/reviews/carbon-attempts.json).

Socrates ran once per reviewer against that independent snapshot, with the ordinary
default profile and practices (the evidence includes their profile hash):

```sh
node ops/socrates.mjs --reviewer codex \
  --file docs/research/codex-stop-hook-send-back.md --context .
node ops/socrates.mjs --reviewer claude \
  --file docs/research/codex-stop-hook-send-back.md --context .
```

Here `.` denotes the scratch review repository; actual invocations supplied its
absolute path for both file and context. Initial attempts before dependency setup
failed before inference; after copying the installed dependencies, both harnesses
ran one critique turn. Neither reviewer is unavailable.

| Reviewer | Run and challenge | Disposition and change |
|---|---|---|
| antigravity | **gemini-4-carbon-high**, high effort, via the agy fallback above; [critique](codex-stop-hook-send-back/reviews/antigravity-carbon-high.md). Confirmed the hook prompt, same turn IDs, token sums and false-to-true flag. Attacked artifact renaming, unretained stderr, local survey counts, multi-hook composition, later TUI turn reset, output-last-message and Claude-only transcript fallback. | **Accepted:** explain the renamed copies, retain stderr, remove unauditable survey counts, distinguish stdin from production and require the proposed guard's single managed Stop entrypoint, message-field/rollout compatibility and live TUI/output-last-message qualification. **Rejected as reasons to reverse this mechanism verdict:** production argument coverage and a hook that ignores the active flag are different tests from the requested single-hook exec probe. The note explicitly limits its result; those behaviors remain unqualified and belong in the follow-on. |
| codex | One Socrates pass; [critique](codex-stop-hook-send-back/reviews/socrates-codex.md). Supported the mechanism; challenged unaudited historical counts, visibility of the first question, ambiguous allowed-tag semantics, and loss of notices when inbox and guard compete, including the PM path. | **Accepted:** cut the historical counts; state that correction does not retract the first question; specify that tagged questions still block headlessly; require simultaneous-question/notice and active-Stop/new-notice checks in the proposed task. No substantive objection rejected: its pending-AC9 objection is resolved by this table and completed Carbon pass; CI remains separate. |
| claude | One Socrates pass; [critique](codex-stop-hook-send-back/reviews/socrates-claude.md). Supported the mechanism; challenged the missing untrusted control, omitted PM delivery path, permission-mode mismatch, trust registration and competing hooks. | **Accepted and re-tested:** the untrusted control ended without DONE-2 and never invoked the hook; hooks/list still reports untrusted. **Accepted:** describe the PM path and permission label mismatch, and pin trust registration/composition requirements in the proposed task. **Rejected as a current requirement:** proving production two-hook merging in this probe; the follow-on must use one managed combined response and qualify interaction with preserved user hooks. |

**Synthesis:** all three agree the same-turn exec evidence supports **yes**. They
differed in emphasis: Claude requested the trust control, Codex stressed visible
questions and headless tags, and Carbon wanted broader production/TUI coverage.
The control strengthened causality; provenance and scope wording were corrected;
the proposed guard now has stricter integration qualifications. No reviewer
produced evidence against the scoped result. TUI, output-last-message, active-hook
reblocking, and multiple competing Stop handlers are not proven by this study;
they must not be treated as qualified simply because the single-hook probe passed.

Reviewer token counters as emitted by agy (cache-read is separate; thinking is
included in output) are below. Socrates' saved critique files do not retain raw
usage counters, so Codex/Claude review token totals are unavailable, not zero;
no extra review was run merely to recover accounting.

| Carbon attempt | Input | Output | Thinking | Cache read | Total |
|---|---:|---:|---:|---:|---:|
| request-review, no critique | 180857 | 13106 | 8594 | 1066992 | 193963 |
| always-proceed, completed critique | 225208 | 29469 | 21196 | 1210540 | 254677 |
