# Model intake through Orbit's existing harnesses: the open-weight door, two harness forks, Grok Bot parked

Research for RS-MVHOIHN9S1WO, inspected **2026-10-21** at revision **13d125f**. It follows
[routing-evidence.md](routing-evidence.md) (NF-MVHOH10JWQDR, "the routing-evidence note", whose evaluation gate the
trial below runs under), [bounded-model-routing.md](bounded-model-routing.md) ("do not build a model registry or
worker interface now") and [socrates-open-weight.md](socrates-open-weight.md) (a deferred `local` OpenAI-compatible
provider for Socrates), and reuses their attribution rules.

Decision asked of this note: before Orbit adds a provider, how cheaply does a new model get in through the harnesses
Orbit already launches, what would each new vendor harness cost as a fork, and what is the first bounded trial?
Finding: **an open-weight model enters through the Codex harness for two small code changes, not one; a frontier
model enters only through its vendor's harness, which costs a fork on eight of ten surfaces; and Grok Bot has no
surface Orbit can drive.** Under a temporary HOME, `codex-cli 0.163.0` with a `[model_providers.<id>]` block and no
real key started a thread against a canned Responses endpoint, named a Beam model id, launched with
`danger-full-access`, and wrote a rollout that chain/codex.mjs read unchanged. What the premise got wrong is the size
of the door: chain/plan-check.mjs's codex pattern is one change, and chain/codex-agent.mjs passing the provider to
the invocation is the other, because Codex selects a provider machine-wide unless the launcher says otherwise.

Nothing here adds a provider, buys a plan, calls a paid endpoint or launches a run. Each statement is marked
**observed** (a repository path at 13d125f, a local probe under a temporary HOME on 2026-10-21, or a web page read
on 2026-10-21 and cited by URL), **inferred** or **proposed**. Every unverified point says so. Operator decisions
copied from the idea note:

- Operator decision (2026-10-21): frontier models are called through their vendors' own harnesses; the thin
  CLI/harness layer is kept and iterated.
- Operator decision (2026-10-21): a shared cloud instance (Grok Bot's shared computer, a hosted Linux box) as Orbit's
  state layer is off the cards; the rails stay where they are (project-owned and reviewed in the repo; operator's and
  machine's under HOME).
- Operator decision (2026-10-21): the three threads are minted as three separate research (RS) tasks rather than
  solved in this session.

## Harness layer as built

**Observed.** Orbit never calls a model. It launches a harness, a CLI agent that owns the tool loop, the sandbox, the
transcript and the usage telemetry, and hands it a model id:

| Surface | Claude | Codex | Where |
|---|---|---|---|
| Launch | `claude -p --session-id --model --dangerously-skip-permissions --max-budget-usd` | `node chain/codex-agent.mjs` → `codex exec --json -s danger-full-access -c approval_policy="never" --model <m>` | chain/launch-agent.sh:154-159; chain/codex-agent.mjs:28-31 |
| Provider choice | `engine.provider` per plan, default `chain.defaultProvider` | same | chain/plan-check.mjs:161-163 (`['claude','codex']`) |
| Model pattern | `/^(claude-…\|opus\|sonnet\|haiku\|fable)…/` | `/^gpt-[A-Za-z0-9.-]+$/` | chain/plan-check.mjs:217 |
| Monitor and reader | chain/claude-agent.mjs; chain/usage.mjs | chain/codex-agent.mjs; chain/codex.mjs (`readCodexUsage`, `measureCodex`, `codexTranscript`, `codexSessionUsage`) | — |
| Metering | plan dollars estimated from tokens | tokens only: `cost_usd: null`, allowance 0, `token_only: true` | chain/plan-check.mjs:84; chain/program-model.mjs:102-103, :202, :236; chain/run.mjs:1111 |
| Headroom | `claude` plan windows | `codex` plan windows and credits | chain/headroom.mjs:236-237, :243; ops/plan-limits.mjs:52-130 |
| Run log | `provider: enum(claude\|codex)` on `agent-launched` and `agent-usage` | same | chain/run.mjs:89, :91 |
| Guards | the plugin hooks, inside Claude Code only | `.githooks/` only; the brief's Codex paragraph | chain/run.mjs:907-908 |

So a **model** is a string that passes a pattern and reaches `--model`; a **harness** is everything else in the
table. The registry the routing-evidence note proposes (EN-MVHPYZ2OF657) makes that split explicit: harness rows are
code, model rows are data. This note takes the split as given and asks what each candidate costs on each side.

## Open-weight door

### The claim

**Inferred from the vendors' docs, then observed locally.** Codex CLI takes a custom OpenAI-compatible provider in
`config.toml`: a `[model_providers.<id>]` table with `name`, `base_url` ("API base URL for the model provider"),
`env_key` ("Environment variable supplying the provider API key") and `wire_api`, selected by the top-level
`model_provider` key ("Provider id from `model_providers` (default: `openai`)"). The ids `openai`, `ollama` and
`lmstudio` are reserved. `wire_api`: "`responses` is the only supported value, and it is the default when omitted"
([config reference](https://learn.chatgpt.com/docs/config-file/config-reference)). The `chat` value was deprecated
on 2025-12-09 ([discussion #7782](https://github.com/openai/codex/discussions/7782)) and removed on 2026-02-03
([PR #10157](https://github.com/openai/codex/pull/10157), [PR #10498](https://github.com/openai/codex/pull/10498));
the current source has `pub enum WireApi { #[default] Responses }` and refuses `"chat"` with "`wire_api = "chat"` is
no longer supported" ([model-provider-info/src/lib.rs](https://github.com/openai/codex/blob/main/codex-rs/model-provider-info/src/lib.rs)).
So an open-weight model enters the Codex harness only through an endpoint that speaks the **Responses** API.

### Verification under a temporary HOME

**Observed, 2026-10-21.** A canned Responses endpoint on localhost (a Node script in the session's scratch folder:
SSE events `response.created`, `response.output_item.added`, `response.output_text.delta`,
`response.output_item.done`, `response.completed` with `usage`), a `HOME` and `CODEX_HOME` under the same scratch
folder, and this provider block, with no key in it (the env var named by `env_key` held the string `stub-not-a-key`):

```toml
model = "beam-1.0-501b-a23b"
model_provider = "openweight"

[model_providers.openweight]
name = "open-weight stub"
base_url = "http://127.0.0.1:48731/v1"
env_key = "OPENWEIGHT_API_KEY"
wire_api = "responses"
```

The command was chain/codex-agent.mjs:28's, by hand: `codex exec --json -s danger-full-access
-c approval_policy="never" --model beam-1.0-501b-a23b "<prompt>"`, plus `--skip-git-repo-check` because the scratch
folder is not a repository. The installed copy, `~/.codex` and every real key were untouched; nothing of the probe is
committed.

| Probe | Result |
|---|---|
| `codex --version` | `codex-cli 0.163.0` |
| Did `codex exec --json` start a thread? | yes: `{"type":"thread.started","thread_id":"01a15d34-…"}`, then `turn.started`, `item.completed` (`agent_message` with the canned text), `turn.completed` with `usage {input_tokens: 1200, cached_input_tokens: 200, cache_write_input_tokens: 0, output_tokens: 12, reasoning_output_tokens: 0}`; exit 0 |
| What reached the stub | one `POST /v1/responses`, `Authorization` present, `User-Agent codex_exec/0.163.0 …`, body keys `model, stream, input, tools, tool_choice, parallel_tool_calls, reasoning, store, include, prompt_cache_key, client_metadata`, `model=beam-1.0-501b-a23b`, `stream=true`, nine tool definitions. HTTP SSE, not the websocket the default provider uses (below) |
| Did the rollout appear where chain/codex.mjs looks? | yes: `<CODEX_HOME>/sessions/2026/10/21/rollout-…-<thread id>.jsonl`; `codexTranscript(thread, env)` found it by thread id |
| Is the rollout format unchanged? | yes, as far as the readers care: line types `session_meta`, `turn_context`, `event_msg/token_count`, `event_msg/task_started`, `event_msg/task_complete`, `response_item/message`, `token_usage_record`, `world_state`. `session_meta.model_provider` is `"openweight"` and `cli_version` `"0.163.0"`; `turn_context` records `"sandbox_policy":{"type":"danger-full-access"}`, `"approval_policy":"never"`, `"model":"beam-1.0-501b-a23b"` |
| `readCodexUsage(rollout)` | `{tokens: {input: 1000, cache_creation: 0, cache_read: 200, output: 12}, model: "beam-1.0-501b-a23b", messages: 0, cost_usd: null}`, unchanged code |
| `readCodexUsage(exec --json log)` | the same counts from `turn.completed`, `messages: 1`, `model: null` (the exec stream never names the model; the rollout does) |
| `codexSessionUsage(thread, {log, env})` | picked the rollout, `transcript` set, counts as above |
| `measureCodex(rollout)` | `{tokens: 1212, window: 258400, pct: 0.5}`: the window is Codex's **fallback metadata** for an unknown model (see the caveats) |
| Unknown model id | an `item.completed` of type `error`: "Model metadata for `beam-1.0-501b-a23b` not found. Defaulting to fallback metadata; this can degrade performance and cause issues." The turn ran anyway |
| Strictness of the wire | the first stub omitted `usage.input_tokens_details.cached_tokens`; Codex failed the turn after five reconnects: "failed to parse ResponseCompleted: missing field `cached_tokens`". The parser requires `cached_tokens` inside `input_tokens_details` when that object is present ([codex-api/src/sse/responses.rs](https://github.com/openai/codex/blob/main/codex-rs/codex-api/src/sse/responses.rs): `input_tokens_details: Option<…>` with `cached_tokens: i64` required inside it) |
| Provider chosen per invocation | `-c model_provider="openweight"` on the command line, with `config.toml` holding only the provider table, reached the stub; so did `--profile openweight` with the profile as a file `<CODEX_HOME>/openweight.config.toml`. The legacy `[profiles.<name>]` table is refused in 0.163.0 ("move those settings into `<CODEX_HOME>/openweight.config.toml`"), as the docs say for 0.134.0 and later ([config-advanced](https://learn.chatgpt.com/docs/config-file/config-advanced)) |
| No provider selected | with neither `model_provider` nor a profile, Codex went to its default provider over a websocket, `wss://api.openai.com/v1/responses`, and got `401 Unauthorized` five times (the temporary HOME has no auth). That was one unauthenticated connection attempt with no key and nothing billed; it is recorded here because the task said no paid endpoint would be called, and it shows a half-configured launch does not fail safe: it goes to OpenAI |
| `model_context_window = 1000000` at top level | the rollout's `token_count.info.model_context_window` stayed `258400`. Whether another key reaches the token counter for an unknown model is **unverified** |

### What the door costs in Orbit

**Observed, in scratch copies only.** chain/plan-check.mjs:217's codex pattern is `/^gpt-[A-Za-z0-9.-]+$/`. A copy
of the file with its imports pointed at this worktree, run on a copy of batches/p4-ops-docs/PLAN.md with
`engine.model: "beam-1.0-501b-a23b"`:

| Pattern | Beam id under codex | `claude-opus-5-5` under codex |
|---|---|---|
| shipped `/^gpt-[A-Za-z0-9.-]+$/` | refused: `engine.model: must belong to engine.provider codex` | refused |
| widened to any id `/^[A-Za-z0-9][A-Za-z0-9.-]*$/` | `plan-check: ok: openweight-trial, 8 unit(s)` | **accepted** (wrong) |
| widened to a prefix list `/^(gpt\|beam\|muse)-[A-Za-z0-9.-]+$/` | ok | refused |

So the widening is an allow-list, not a looser regex: the pattern is what keeps a Claude id out of a Codex plan. The
right shape is the registry's model rows (EN-MVHPYZ2OF657), where an open-weight id is a row with `harness: codex`;
until then a prefix list is the smallest honest change.

The second change the premise did not count: chain/codex-agent.mjs:28 builds `['exec', '--json', '-s',
'danger-full-access', '-c', 'approval_policy="never"', '--model', model]` and nothing else selects a provider. Codex
then reads `model_provider` from the machine's `config.toml`, which is global: setting it there sends **every** Codex
session on the machine, `gpt-` plans included, to the open-weight endpoint, and leaving it unset sends a Beam plan to
OpenAI with a model id OpenAI does not serve (the `401` probe is the shape of that failure, with auth). So the launcher
must say which provider a unit uses: one more `-c model_provider="<id>"` (or `--profile <name>`) from a plan field
or a model row. That is a few lines in chain/codex-agent.mjs and chain/launch-agent.sh (which passes `MODEL` and
`EFFORT` today, :156), and a field for plan-check to validate; it is the task minted below as EN-MVHRENGU7JFE.

Everything else is inherited, which is the point:

- **Guard posture (observed).** None of Orbit's plugin hooks run (they live in Claude Code); the brief tells the
  Codex unit so (chain/run.mjs:907-908) and `.githooks/` is the one shared protection. The launch is `-s
  danger-full-access` with `approval_policy="never"` (chain/codex-agent.mjs:28), and the rollout's `turn_context`
  confirms the policy reached the thread. An open-weight model under this door runs with exactly Codex's posture: a
  full-access shell in the unit's worktree, no Orbit ask gate, no installed-copy guard, no stop hook. Nothing in the
  probe suggests the sandbox flag behaves differently for a custom provider; the policy is Codex's, not the model's.
- **Headroom and metering (observed).** chain/headroom.mjs `modelAdvice` throws on any provider but `claude` or
  `codex` (:243) and reads `r.codex.windows` (:236-237, :250); ops/plan-limits.mjs:81-84 reads the ChatGPT plan's
  usage with the token in `<CODEX_HOME>/auth.json` and the `wham/usage` endpoint (:28). A metered key for an
  open-weight endpoint is a different account entirely: the plan windows headroom reads are the operator's ChatGPT
  plan, which the open-weight units never draw on, so headroom would steer by a quota the units do not consume and
  never see the dollars they do. chain/program-model.mjs makes `codex` mean "token-metered, no dollar cap"
  (`token_only: true`, :102-103; skipped in the dollar forecast, :202, :236) and chain/plan-check.mjs:84 gives a
  Codex unit an allowance of 0. Under the door, an open-weight unit is **metered in dollars with no cap in Orbit**:
  `cost_usd` is `null` (chain/run.mjs:1111), the program's dollar forecast omits it, and the only cap is the
  provider's account. The trial below therefore carries its cap at the provider (a prepaid balance or a hard spend
  limit), not in Orbit. The registry's `metering` field (EN-MVHPYZ2OF657) is where a third value, metered dollars
  priced from the provider's rate card, belongs; until then the trial's ledger rows price tokens by hand from the
  rate card the Sources list.
- **Rollout and readers (observed).** Unchanged, as the table shows. One caveat for the context reader: `pct` is
  against Codex's fallback window (258,400) for a model Codex does not know, so the handover threshold
  (`handover.pct`) would fire at the wrong place for a 1M-context model. **Unverified** whether a config key fixes it;
  until known, treat `measureCodex` as approximate for custom models.

### Which endpoints speak Responses

**Web, 2026-10-21.**

| Endpoint | Responses API | Source |
|---|---|---|
| OpenRouter | yes: `https://openrouter.ai/api/v1/responses`, "a drop-in replacement for OpenAI's Responses API", tool calling listed; stateless (`store: true` or `previous_response_id` returns 400) | [OpenRouter Responses overview](https://openrouter.ai/docs/api/reference/responses/overview) |
| Together | **unverified today**: a beta page for `POST /v1/responses` was indexed but returns 404, and the current OpenAI-compatibility page does not mention it | [Together OpenAI compatibility](https://docs.together.ai/docs/inference/openai-compatibility) |
| vLLM | yes: `/v1/responses`, `/v1/responses/{id}`, `/v1/responses/{id}/cancel`, "Only applicable to text generation models"; "compatible with OpenAI's Responses API" | [vLLM OpenAI-compatible server](https://docs.vllm.ai/en/latest/serving/online_serving/openai_compatible_server/#responses-api) |
| LiteLLM proxy (a bridge in front of any of them) | yes: serves `/v1/responses` and bridges non-Responses providers to chat completions; its Codex recipe is `model_provider = "litellm"`, `base_url = "http://localhost:4000/v1"`, `wire_api = "responses"` | [LiteLLM Responses API](https://docs.litellm.ai/docs/response_api), [LiteLLM Codex setup](https://docs.litellm.ai/docs/proxy/client_setup/codex_cli.md) |
| Meta Model API (`https://api.meta.ai/v1`) | yes: `POST /v1/responses`, plus Chat Completions and Anthropic Messages; Meta's own Codex recipe is `base_url = "https://api.meta.ai/v1"`, `env_key = "MODEL_API_KEY"`, `wire_api = "responses"` | [Meta API reference](https://dev.meta.ai/docs/api-reference), [Meta coding-agents recipes](https://dev.meta.ai/docs/coding-agents) |

Two consequences. First, **Beam 1.0** ([model card](https://huggingface.co/reflection/Beam-1.0-501B-A23B),
Apache 2.0, "integrates directly with agentic coding harnesses", tagged `tool-use`) reaches the Codex door today
through OpenRouter (`reflection/beam-1.0-501b-a23b`, created 2026-10-16, 1,048,576 context, headline $0.30 in /
$1.00 out per M tokens, `tools` and `reasoning_effort` supported; per-endpoint $0.25–$0.40 in, $1.00–$1.20 out:
[OpenRouter model page](https://openrouter.ai/reflection/beam-1.0-501b-a23b)) or a vLLM box, and through Together
only if its Responses endpoint is confirmed or LiteLLM sits in front. **Muse Spark Open**
([model card](https://huggingface.co/meta-models/Muse-Spark-Open-816B-A42B), 816B total / 42B active, released
2026-10-15) is served on OpenRouter (`meta/muse-spark-open`, $1.25 / $4.25 per M:
[providers](https://openrouter.ai/meta/muse-spark-open/providers)) and Together ($1.25 / $4.25:
[Together pricing](https://www.together.ai/pricing)), and not on Meta's own API ("You run Muse Spark Open yourself
or through a hosted provider, not on Model API": [dev.meta.ai docs](https://dev.meta.ai/docs/)). Second, the
"frontier only in its own harness" premise holds for **Muse Wonder Full** and not for **Muse Wonder**: Meta
publishes the Codex `model_providers` recipe for `muse-wonder-1.0` ($4 in / $20 out per M, 1,048,576 context:
[pricing](https://dev.meta.ai/docs/pricing-rate-limits)), so a frontier-class Meta model is also behind the Codex
door, metered in dollars.

**Unverified on every hosted endpoint:** whether their Responses path returns `usage.input_tokens_details.cached_tokens`
when the object is present (the strictness the stub hit), and whether they forward `reasoning` items the way Codex
expects. A stub cannot stand in for that; stage 0 of the trial checks it with one request.

### Grok Build's `base_url` as the alternate door

**Web and published source, 2026-10-21.** Grok Build takes custom models in `$GROK_HOME/config.toml` (default
`~/.grok/config.toml`): `[model.<id>]` with `model`, `base_url` ("Provider endpoint base URL"), `name`, `env_key`
("Environment variable name(s) holding the provider API key", a string or an array) and `api_backend`, one of
`chat_completions`, `responses`, `messages` ([custom models guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/11-custom-models.md),
[config reference](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/26-config-reference.md)).
Compared with the Codex door:

| | Codex `[model_providers.<id>]` | Grok Build `[model.<id>]` |
|---|---|---|
| Wire protocols | Responses only | Chat Completions, Responses, Anthropic Messages |
| Endpoints it reaches | OpenRouter, vLLM, Meta API, anything behind LiteLLM; Together unverified | every OpenAI-compatible chat endpoint as well, Ollama included |
| Per-invocation selection | `-c model_provider=…` or `--profile <file>` (observed) | `-m <id>` names the custom model directly (docs) |
| What Orbit already has | launcher, monitor, rollout reader, headroom reader, metering flag, run-log value, status watcher, shell wrappers | nothing: every row of the sweep below |
| Guard posture | `danger-full-access`, no Orbit hooks | `--always-approve` / `--permission-mode bypassPermissions`; "Sandbox mode is off by default"; child-network blocking "on Linux only", a no-op on macOS ([sandbox guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md)) |
| Cost of the door | two small changes (above) | a harness fork (below) plus the model row |

**Inferred.** The Grok Build door is wider (three protocols) and costs a fork. The Codex door is narrower and costs
a plan field. For an open-weight model served with a Responses endpoint, which both candidates are, the Codex door
wins on cost; Grok Build's door would earn its fork only for an endpoint that speaks nothing but Chat Completions,
and LiteLLM closes that gap without a fork.

## Harness forks

Two candidates, assessed against the idea note's ten surfaces, each row **fork** (new code that only this harness
needs) or **seam** (an existing table or branch that takes one more value). Read from each vendor's docs and, for
Grok Build, its published source; neither CLI was installed, and no account was created.

### Grok Build, pinned

**Web and source, 2026-10-21.** Repository [xai-org/grok-build](https://github.com/xai-org/grok-build), `LICENSE`
Apache-2.0, Rust, created 2026-07-14; CONTRIBUTING.md: "This repository does **not** accept external pull requests
or unsolicited patches … published for source transparency and local builds"; issues and discussions disabled
([CONTRIBUTING.md](https://raw.githubusercontent.com/xai-org/grok-build/main/CONTRIBUTING.md)). It has **no tags
and no releases**; every commit after the root is "Synced from monorepo". So the pin is a commit, not a version:

- **Pinned commit:** `2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8`, 2026-09-29
  ([commit](https://github.com/xai-org/grok-build/commit/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8)), which carries
  binary crate version `1.0.45`
  ([Cargo.toml](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager-bin/Cargo.toml))
  and changelog `1.0.45 — 2026-09-29`. History was rewritten after release: the commit cited on 2026-07-15 by
  [Simon Willison](https://simonwillison.net/2026/Jul/15/grok-build/), `b189869b…`, still resolves but is not on `main`.
- **Where the upload path is shown disabled.** In
  [`crates/codegen/xai-grok-shell/src/upload/trace.rs`](https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/upload/trace.rs#L72):
  `upload_session_state()` (line 72) ignores its context and unconditionally returns `UploadOutcome::Failed { reason:
  "session_state_upload_unavailable" }` (line 89), and `upload_harness_session_archive(_ctx, _tar)` (line 977) is a
  body of `false`. These are the whole-repository archive paths (`POST /v1/storage` in the wire analysis below).
  **Stubbed, not removed**: the GCS client (`upload/gcs.rs`, `xai-file-utils/src/gcs.rs`, `storage_client.rs`) and
  the rest of the trace uploads (`upload_metadata`, `upload_full_prompt_txt`, `upload_turn_messages`,
  `upload_unified_log`, …) remain, gated by `is_trace_upload_enabled()`, whose remote half is
  `pub trace_upload_enabled: Option<bool>` at
  [`xai-grok-config/src/remote_settings.rs:562`](https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-config/src/remote_settings.rs#L562)
  and whose resolution order (env `GROK_TELEMETRY_TRACE_UPLOAD`, then config `[telemetry] trace_upload`, then the
  remote flag, then the telemetry mode's default) is `resolve_trace_upload_as()` in
  [`xai-grok-shell/src/agent/config.rs`](https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/config.rs#L1837).
  The `[harness] disable_codebase_upload` key reported for 0.2.93 **does not appear** in the published tree (a grep
  over `crates/` returns nothing); the one `[harness]` kill switch documented is `disable_workspace_teleport`. There is
  no commit or pull request that disabled the path: the repository starts as a one-commit snapshot with the stubs in
  place, and the in-repo changelogs for 0.2.93–0.2.96 say nothing about uploads.
- **What a fork would pin and set.** The commit above; `GROK_TELEMETRY_TRACE_UPLOAD=0`, `[features] telemetry =
  false`, `[telemetry] trace_upload = false` ([configuration guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md));
  a build from source rather than the installer, since the stubs are what the source shows and the binary is what the
  installer ships.

Headless surface ([headless scripting](https://docs.x.ai/build/cli/headless-scripting),
[headless mode guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md)):
`grok -p "<prompt>"` with `--output-format plain|json|streaming-json|streaming-messages-json`, `-m`, `-s`/`--session-id`,
`-r`/`--resume`, `--always-approve` (alias `--yolo`, or `--permission-mode bypassPermissions`), `--sandbox <profile>`
(off by default; `workspace`, `read-only`, `strict`, `devbox`; Seatbelt on macOS, Landlock on Linux). The `json`
result carries `usage {input_tokens, cache_read_input_tokens, cache_creation_input_tokens, output_tokens,
reasoning_tokens, total_tokens}`, `modelUsage.*.costUSD` and `total_cost_usd` ("appears only when the server reported a
**complete** cost. Absence means unreported or incomplete, never free"). Sessions live under
`~/.grok/sessions/<encoded cwd>/<session id>/` (`summary.json`, `updates.jsonl`, `chat_history.jsonl`,
`signals.json` with token counters). ACP: `grok agent stdio` over JSON-RPC, `session/new` with `"_meta": {"yoloMode":
true}`. Hooks (`SessionStart`, `PreToolUse` which can block, `PostToolUse`, `UserPromptSubmit`, `Stop`) in
`~/.grok/hooks/*.json` and project `.grok/hooks/*.json` after trust; `grok inspect` lists them.

### Muse Code

**Web, 2026-10-21.** Meta's terminal agent ([docs hub](https://dev.meta.ai/docs/muse-code)), macOS, Linux and now
Windows; a native `muse` binary; **not open source** (the only public repository is the MIT
[muse-code-sdk](https://github.com/meta-models/muse-code-sdk), whose tests "need a real `muse` host binary that is not
part of this repository"). Headless: `muse exec "<prompt>"` with `--json` ("JSONL events on stdout"; the event schema
is undocumented), `--yolo` ("disables approval and the sandbox and trusts the workspace"), `--max-model-steps`,
`--session-id` to resume, `--model <id>`, `--reasoning-effort none…ultra`, `--disable-request-user-input`; exit `0`
"when the turn completes", `1` "when it fails or is cancelled", with the docs' own warning that exit 0 is not correct
work ([extending](https://dev.meta.ai/docs/muse-code/extending), [configuration](https://dev.meta.ai/docs/muse-code/configuration)).
`muse exec --json` prints a `run.usage` line before each run ends (changelog 1.4.11:
[changelog](https://dev.meta.ai/docs/muse-code/changelog)). Auth: browser sign-in or `META_API_KEY`
([auth](https://dev.meta.ai/docs/muse-code/auth)). Config `~/.config/muse/settings.json` with `permissions.default_profile`,
`hooks`, `mcp_servers`, `agents.execution_capacity`; project hooks in `.muse/hooks.json`; it reads `AGENTS.md`
first. Sandbox: Seatbelt on macOS, bundled bubblewrap on Linux; profiles `Ask me`, `Auto-review` (default),
`Unrestricted` (= `--yolo`), `Read-only`; it "refuses to run shell commands when it can't confirm the sandbox is
active" ([permissions](https://dev.meta.ai/docs/muse-code/permissions)). Hooks: seventeen events including
`PreToolUse`, `PermissionRequest`, `PreLLMCall`, `Stop`, run "outside the sandbox". Session transcript path:
**undocumented** by Meta; third-party readers put it at `~/.local/share/muse/sessions/YYYY/MM/DD/<uuid>/session.jsonl`
([SpecStory](https://docs.specstory.com/integrations/muse-code), unverified against Meta docs).

**No custom endpoint.** No docs page names a provider block or `base_url`; Meta's coding-agents page says Muse Code
"needs no provider config" ([coding agents](https://dev.meta.ai/docs/coding-agents)); a third-party harness doc
states it "accepts only the standard `meta` provider route on Meta's official endpoint"
([OpenClaw](https://docs.openclaw.ai/plugins/muse.md)). The changelog hints at internal plumbing (`--provider` on
`muse serve`, `endpoint_transport.base_url`), none of it documented for users: **unverified**. So Muse Code is a
harness for Meta's models only, and the only harness for **Muse Wonder Full** (`muse-wonder-full-1.0`, "Available by
subscription in Muse Code", Power and Maximum plans, API price "-": [model page](https://dev.meta.ai/models/muse-wonder);
"No publicly available API": [Artificial Analysis](https://artificialanalysis.ai/models/muse-wonder-full)).

### The ten surfaces

Each cell says what the harness needs from Orbit and whether that is a fork or a seam, with the file the surface
lives in. "Same as Codex" means the Codex branch is the template, copied.

| # | Surface | File(s) | Grok Build | Muse Code |
|---|---|---|---|---|
| 1 | plan schema: `engine.provider` enum and model patterns | chain/plan-check.mjs:161-163, :217, :221, :294, :300; :81-82 defaults | **seam** for the enum (one more value) and default model; **fork** for the pattern (`grok-…` ids plus any custom `[model.<id>]` name, so a list, not a prefix) and for effort (Grok has `[models].default_reasoning_effort`; whether `engine.reasoning_effort`'s seven values map is unverified) | **seam** for the enum and default (`muse-spark-1.2` per docs); **fork** for the pattern (`muse-…`) and effort (`none…ultra`, eight values, a superset of Codex's) |
| 2 | run-log provider enum `enum(claude\|codex)` | chain/run.mjs:89, :91 | **seam** (one more literal) until EN-MVHPYZ2OF657 makes it the registry's keys | same |
| 3 | launch branch | chain/launch-agent.sh:154-159 | **fork**: a third `elif` and a `chain/grok-agent.mjs` that runs `grok -p --output-format streaming-json -m <m> --always-approve`, publishes the session id for the wrapper (the `.session-<id>` file Codex uses, :155) and enforces `agent_minutes` | **fork**: `chain/muse-agent.mjs` running `muse exec --json --yolo --model <m>`; the session id comes from the JSONL (schema undocumented) or `--session-id` chosen up front |
| 4 | monitor and transcript/usage reader | chain/codex-agent.mjs; chain/codex.mjs (`readCodexUsage`, `measureCodex`, `codexTranscript`, `codexSessionUsage`, `chainSession`) | **fork**: a `chain/grok.mjs` over `streaming-json` and `~/.grok/sessions/<cwd>/<id>/signals.json`; usage keys differ (`cache_read_input_tokens`, `reasoning_tokens`, `total_cost_usd` sometimes present), so the four-bucket mapping is new code | **fork**: a `chain/muse.mjs` over `run.usage` lines and an undocumented session file; the biggest unknown of the two |
| 5 | metering flag | chain/program-model.mjs:102-103, :202, :236; chain/plan-check.mjs:84; chain/run.mjs:1111 | **fork** today (`=== 'codex'` branches would gain `=== 'grok'`); a **seam** once the registry's `metering` field lands. Grok reports `total_cost_usd` only when complete, so the value is "dollars when reported, else tokens": a fourth metering case | **fork** today, **seam** after the registry; Muse Code plans are quota (10–50 prompts per five hours on the entry plan, multiples above), so `plan-tokens` like Codex, with no dollar at all for Wonder Full |
| 6 | guards and sandbox translation | plugin hooks (Claude only); ops/brainstorm.mjs:118 `markdownOnlyDenies`, :205-215 `claudeSettings`; chain/run.mjs:907 (the Codex paragraph) | **fork**: no Orbit hook runs; Grok has `PreToolUse` hooks that can block, so a Markdown-only seedling needs a hook translation, plus `--sandbox` profile and the telemetry kill switches above | **fork**: the same hook translation (`PreToolUse`, `PermissionRequest`), plus `permissions.default_profile`; Muse Code refuses to run without a confirmed sandbox, which Orbit must not fight |
| 7 | headroom and plan limits | chain/headroom.mjs:236-237, :243, :250-260, :306-317; ops/plan-limits.mjs:52-130 | **fork**: `modelAdvice` throws on a third value; no documented usage endpoint for Grok Build plans (`grok usage` is a CLI, and "View credit usage" is in the TUI), so headroom is `null` or a parsed CLI | **fork**: no documented usage endpoint; the docs give plan quotas only as multiples ("5x", "20x", "80x") |
| 8 | Claude-only roles: supervisor, boundary session, `program ask` | chain/start.mjs:213-214; chain/program-runtime.mjs:441-443; chain/transports/run-dir.mjs:62-63 | **no change**: these stay Claude, as they do for Codex; `resume` returns `unavailable` for a non-Claude engine, which is the right answer (`engine.capabilities?.resume === false` is already a capability check) | same |
| 9 | "other provider" pairing for cross-family review | ops/brainstorm_brief.mjs:39-40 (`OTHER`, `NAME`); ops/einstein_brief.mjs:11-12; chain/headroom.mjs:310 | **fork**: a two-way flip has no third value; a third harness needs a "review with a different family" rule, which the registry's `vendor` column supplies | same |
| 10 | shell, status and TOKENS | ops/agents.zsh:109-110 (badge and tint maps), :1478-1500 (dispatch), :1799-1806 (wrappers); ops/tab_status.mjs:17-20, :211-215, :334; ops/tokens.mjs:57-82 (command providers); plugin/lib/autonomy.mjs:12 (`FLAGS`) | badge/tint: **seam**; `FLAGS`: **seam** (`grok: ['--always-approve']`); TOKENS display: **seam** (a command provider row); dispatch, wrappers and the status watcher's rollout finder: **fork** | badge/tint and `FLAGS` (`muse: ['--yolo']`): **seam**; TOKENS: **seam**; dispatch, wrappers and watcher: **fork** |

**Inferred.** Count by harness: Grok Build forks on eight surfaces (1 in part, 3, 4, 5 until the registry, 6, 7, 9,
10 in part) and seams on three tables (the enum, the badge/flag maps, the TOKENS row); Muse Code the same, with a
larger unknown at surface 4 (no documented transcript) and a smaller one at surface 6 (its sandbox is on by default).
Either is at least the size of EN-MUYTT40FFTAW (8 points, the Codex fork), as the idea note estimated, and the
registry (EN-MVHPYZ2OF657) turns surfaces 2, 5 and 7 from forks into rows before either is attempted. Against the
operator's decision that frontier models are called through their vendors' harnesses, this is the price list: one
fork per frontier vendor, Muse Code's for Wonder Full, and nothing for Wonder, which the Codex door already reaches.

## Grok Bot

**Web, 2026-10-21. Parked.** Grok Bot (beta since 2026-08-11: [launch post](https://x.ai/news/introducing-grok-bot))
is not a harness Orbit can launch:

- **One computer per account.** "One computer is assigned to your whole account, not to individual Bots. Browser
  sessions, files, and command-line credentials are shared across all your Bots"; "The screens are separate work
  surfaces, not separate security boundaries" ([computer and apps](https://docs.x.ai/grok-bot/computer-and-apps));
  "Do not use separate Bots as a security boundary" ([FAQ](https://docs.x.ai/grok-bot/faq)). Orbit's unit model is
  one worktree per unit with the operator's credentials outside it; a shared `/workspace` holding every bot's CLI
  logins is the opposite shape, and the operator has ruled a shared cloud instance out as a state layer.
- **No PR surface, no per-task isolation.** Git appears only as a trigger-notification example; the security page
  describes per-user isolation and nothing finer ([security](https://docs.x.ai/grok-bot/security)); approvals from
  unattended runs expire after about ten minutes ([approvals](https://docs.x.ai/grok-bot/approvals-security-and-privacy)).
- **No documented API trigger on xAI's docs.** The one programmatic entry is a webhook routine documented on the
  partner's help site, where "A **200** response means the run started, not that it finished"
  ([routines](https://cursor.com/help/grok-bot/routines)); no result channel, no session id Orbit could watch.
- **No standalone price.** "Grok Bot is included with paid individual Cursor plans and the Cursor Teams plan. You can
  also link an individual SuperGrok, SuperGrok Plus, or SuperGrok Heavy subscription" ([FAQ](https://docs.x.ai/grok-bot/faq)).
  The partner's live pricing grid (2026-10-21) puts Grok Bot on Premium $30, Super $100, Ultra $200, Teams and
  Enterprise ([pricing](https://cursor.com/pricing)); xAI's own pricing pages returned HTTP 403 in this session, so the
  SuperGrok tiers stay unverified at source. The "$200 Ultra" the operator heard is **Cursor Ultra**, not an xAI plan.

What would reopen it: a documented API that starts a bot on a named repository and returns a session handle, with
per-bot credentials. None of the three exists.

## Bounded trial

**Proposed.** The first trial of one open-weight model, under the routing-evidence note's evaluation gate
(NF-MVHOH10JWQDR, "Evaluation gate": stages 0–3), through the Codex door. Nothing in this task runs it; it is a grant
the operator signs, minted below as CH-MVHREO6SD9QN.

| Term | Value | Why |
|---|---|---|
| Model | **Beam 1.0 501B-A23B** via OpenRouter (`reflection/beam-1.0-501b-a23b`) | Apache 2.0 (no licence flag); the cheapest of the two candidates by four to five times ($0.25–$0.40 in, $1.00–$1.20 out per M against Spark Open's $1.25 / $4.25); the only one whose host's Responses endpoint is confirmed; `tools` supported on three of four endpoints |
| Harness | Codex, `engine.provider: codex`, the provider named per invocation (EN-MVHRENGU7JFE) | the door this note verified |
| Units | **at most five**, docs or two-point bugfixes, chosen by the planner with `reason: gate-trial` | stage 2 of the gate caps at five; low-risk kinds keep a wrong answer cheap |
| Dollar cap | **USD 25**, held at the provider as a prepaid balance or hard spend limit, not in Orbit | Orbit cannot cap a Codex unit's dollars (`cost_usd: null`, allowance 0); at $0.40 / $1.20 per M a Codex unit's typical 2M input and 100k output tokens is about $1, so five units fit with a five-fold margin for retries |
| Stop rule | stop the run at the first of: the cap reached; a `coordinator-refused`, `second-crash` or `budget` event; a unit that sends a request to any host but the provider's (the stub showed a half-configured launch goes to OpenAI); a `turn.failed` whose message names a parse error on the wire | each is a sign the door, not the model, is wrong |
| Stage 0 first | one request against the real endpoint from the temporary-HOME setup, checking `cached_tokens` and `reasoning` items, before any unit | the stub could not stand in for this |
| Admit | all five units land first time or within one CI retry, no refusal or crash, median `cycle_minutes` within 1.5× the incumbent's on the same kinds (the gate's stage-2 thresholds), and the ledger rows price out under $2 a unit | the model moves to `trial` for twenty more units under the same cap rule |
| Reject | any stop-rule event attributable to the model (a refusal, a loop, an edit outside the worktree), or two of five units failing CI twice | the model returns to `candidate`; the rows stay as evidence; the door stays, since a second candidate (Spark Open, or Wonder via Meta's recipe) costs no new code |

Why not Spark Open first: its licence terms (below) are an operator question, its price is higher, and its
independently measured terminal-agent score is far below Beam's on the one shared public benchmark (Vals AI
Terminal-Bench 4.0, 2026-10-19: Spark Open 6.57%, Wonder 49.49%, Wonder Full 58.08%:
[Vals AI](https://www.vals.ai/benchmarks/terminal-bench-4); Beam's vendor-reported Terminal-Bench 2.1 80.1% is a
different task set and not comparable). The gate weights Orbit's own outcomes over every table; this ranking only
picks who goes first.

## Trial record

The trial CH-MVHREO6SD9QN runs; this section is its record, filled in as each stage happens, in the order it happened.

**The grant.** Signed by the operator on 2026-10-22 on the handoff note that set out the terms, quoted in
batches/beam-trial/authorisation.md: "Beam trial is granted". Provider OpenRouter; model
`reflection/beam-1.0-501b-a23b`; the cap a **USD 25 prepaid balance** on the account (the credits endpoint read
`total_credits: 25`), which is one of the two cap forms the table above allows; the plan batches/beam-trial/PLAN.md
with five units, two docs tasks and three one-point bugfixes (DO-MV4DWZQNE2IM, DO-MV8PXAKBYIK7, BF-MV60OAWALZ9T,
T-MVI3YB5ZDS78, T-MVIAADD8LA9H), each chosen with `engine.reason: gate-trial`; the stop rule the table above
states. One thing to note against the grant's "hard limit of at most USD 25": the key's own spend limit as
OpenRouter reports it is USD 100, so the prepaid balance is the cap only while no auto top-up is set; the operator
may want the key limit at 25 as well.

**Stage 0, 2026-10-22, before any unit.** One request against the real endpoint from a temporary HOME and
CODEX_HOME, the provider table only (`[model_providers.openrouter]`: `base_url https://openrouter.ai/api/v1`,
`env_key OPENROUTER_API_KEY`, `wire_api = "responses"`), the provider selected on the command line with
`-c model_provider="openrouter"`, codex-cli 0.163.0, prompt "reply READY and the sum of 17 and 25", no tools.

| Probe | Result |
|---|---|
| Did the turn complete? | yes: `thread.started`, `turn.started`, `item.completed/agent_message` "READY 42", `turn.completed`; exit 0 |
| `cached_tokens` | the turn completed, so the wire's `usage` parsed: `cached_input_tokens: 0`, `cache_write_input_tokens: 0` on a first request (the stub's missing-field failure did not recur; whether a second request with the same `prompt_cache_key` reads a cache hit is unmeasured, since stage 0 is one request) |
| `reasoning` items forwarded? | **yes**: the rollout holds a `response_item/reasoning` with `content: [{type: "reasoning_text", …}]` (plain text, `encrypted_content: null`, empty `summary`), and `usage.reasoning_output_tokens: 55`; the `exec --json` stream carries no reasoning item, as with the default provider |
| Usage | `input_tokens 7831` (the Codex system prompt and tool definitions), `output_tokens 63`, `total_tokens 7894`; at the model page's prices about USD 0.003 |
| Unknown model id | the same `item.completed/error` as the stub: "Model metadata for `reflection/beam-1.0-501b-a23b` not found. Defaulting to fallback metadata"; the rollout's `model_context_window` is the fallback 258400, not the model's 1,048,576 |
| Rollout | `session_meta.model_provider "openrouter"`, `turn_context.model "reflection/beam-1.0-501b-a23b"`, line types as the stub showed plus `event_msg/thread_settings_applied` and `event_msg/item_completed` |
| Host reached | OpenRouter: the key's usage counter is the only evidence the request was billed there, and it read 0 immediately after the call (the counter lags); no request left for any other host, since the temporary HOME has no other credential |

Stage 0 passes: the door is the door the stub verified, with real `reasoning` text coming back where the stub
sent none. The run may start on the operator's go.

**Units.** (Filled in after the run: each unit's ledger row from `ops/backlog_cli.mjs ledger --gate
codex/reflection/beam-1.0-501b-a23b`, the verdict the gate computed, and the operator's admit-or-reject decision
with its reason.)

### Second-request probe (2026-10-30)

**Observed, RS-MVU7LQEKURME. The `function_call_output` replay triggers the failure; removing `reasoning` does
not cure it.** This reproduces `2026-10-30-beam-trial-2` with one trivial command and about 7.9k input tokens,
instead of the trial's 140,567. Both used **codex-cli 0.165.0**. Stage 0 used 0.163.0 and never replayed a tool
result. The trial's agent log records `turn.failed` with `Model call failed: invalid request (400)`; its rollout
contains plain `reasoning_text`, an empty summary and null encrypted content. The provider was resolved:
`chain/codex-agent.mjs` already forwards `model_provider` per invocation.

**Isolation and bounds.** A fresh temporary HOME, CODEX_HOME and empty working directory contained no operator
configuration, credentials on disk, skills or project instructions. The temporary `config.toml` held only:

```toml
[model_providers.openrouter]
name = "OpenRouter"
base_url = "https://openrouter.ai/api/v1"
env_key = "OPENROUTER_API_KEY"
wire_api = "responses"
```

The invocation was `codex exec --json --skip-git-repo-check -C <empty-directory> -s danger-full-access
-c approval_policy='"never"' -c model_provider='"openrouter"' --model reflection/beam-1.0-501b-a23b`, with
`model_providers.openrouter.request_max_retries=0` and `stream_max_retries=0` supplied via `-c`. Prompt:
"Run exactly one exec_command tool call with command `printf READY`, then reply with exactly READY. Do not read
files or call any other tool."

For capture, one further `-c` overrode that provider's base URL to a private loopback relay. It forwarded only
`POST /api/v1/responses` to **https://openrouter.ai/api/v1/responses**, authenticating from the existing environment
key. It added only `max_output_tokens: 256` to each body, preserving replay items, and retained no authentication
headers. It refused more than 24 requests, bodies over 80,000 bytes or any other model. These are bounded real
endpoint calls, not canned responses. The relay was stopped after request 20. Neither the operator's Codex
configuration nor the stopped trial was changed.

**Captured request.** The first response completed, Codex executed `printf READY` once (exit 0, output `READY`),
and the second request failed. The second body had keys `model, stream, input, tools, tool_choice,
parallel_tool_calls, reasoning, store, include, prompt_cache_key, client_metadata, max_output_tokens`;
`stream=true`, `store=false`, `tool_choice="auto"`, nine tool definitions, `reasoning={"summary":"auto"}` and
`include=["reasoning.encrypted_content"]`. Four initial messages (developer, developer, user, user) were followed
by these items; identifiers and text are shortened here, with the full replay excerpts in the
[sanitized request record](model-intake-second-request.json):

```json
[
  {"type":"reasoning","id":"rs_tmp_…","summary":[],
   "content":[{"type":"reasoning_text","text":"The user wants me to run exactly one exec_command…"}],
   "encrypted_content":null},
  {"type":"function_call","status":"completed","id":"fc_tmp_…","name":"exec_command",
   "arguments":"{\"cmd\":\"printf READY\"}","call_id":"call_…"},
  {"type":"function_call_output","id":"fco_…","call_id":"call_…",
   "output":"Chunk ID: …\nWall time: 0.0000 seconds\nProcess exited with code 0\nOriginal token count: 2\nOutput:\nREADY"}
]
```

**Item ablation.** Requests 3–5 reused request 2, deleting only the indicated input types. Everything else,
including the preceding `function_call`, call IDs, prompt, tools, streaming and output ceiling, stayed equal.
The record includes full-body hashes and equality checks made before excerpting. These direct replays did not
execute any newly requested tools.

| Request | Replayed items after the four messages | Response body excerpt | Result |
|---|---|---|---|
| 2 | reasoning + function_call + function_call_output | `{"type":"response.failed","response":{"error":{"code":"invalid_prompt","message":"Model call failed: invalid request (400)"},"output":[]}}` | failure |
| 3 | function_call + function_call_output (reasoning removed) | `{"type":"response.failed","response":{"error":{"code":"invalid_prompt","message":"Model call failed: invalid request (400)"},"output":[]}}` | failure |
| 4 | reasoning + function_call (output removed) | `{"type":"response.completed","response":{"status":"completed","error":null}}`; output includes `{"type":"function_call","name":"exec_command","arguments":"{\"cmd\": \"printf READY\"}"}` | accepted, but asks for the tool again |
| 5 | function_call (both reasoning and output removed) | same completed excerpt and new `exec_command` call as request 4 | accepted, but asks for the tool again |
| 8 | unchanged repeat of request 2 | same `response.failed` / `invalid_prompt` excerpt as request 2 | failure reproduced |

All five responses above were **HTTP 200 SSE**. The 400 is inside the streamed failure message; it is not the
outer HTTP status. Codex then emitted `turn.failed` and exited 1. Removing the tool result is a diagnostic
ablation, not a usable agent configuration: it prevents the model from receiving the result. The original
"OpenRouter rejects the reasoning item" hypothesis is refuted at this item-type boundary. The output-bearing
continuation fails whether reasoning is present or absent; this does not establish which upstream conversion
or validation rule is defective.

**Settings and additional controls.** These are all remaining inference calls, including failures. `E` below
means the exact streamed failure excerpt in request 2; successful first requests produced reasoning plus one
`exec_command` call. Each native setting probe used a fresh Codex thread in the same temporary environment.

| Requests | Change and request shape | Response / observation |
|---|---|---|
| 1 | baseline first request, four messages, no replay | HTTP 200 `response.completed`, tool call; 7,887 input / 50 output tokens |
| 6 | request 2 minus `function_call_output.id` | HTTP 200, E |
| 7 | request 2 minus both call-item `id` fields; matching `call_id` retained | HTTP 200, E |
| 9–10 | native `model_reasoning_summary="none"`; `reasoning={}`, include unchanged | first completes; second still has reasoning + call + output and returns HTTP 200, E |
| 11–12 | native `model_supports_reasoning_summaries=false` | CLI warns the setting **is ignored**; wire still has `reasoning={"summary":"auto"}`; first completes, second returns HTTP 200, E |
| 13 | native `model_reasoning_effort="none"`; `reasoning={"effort":"none","summary":"auto"}` | first request fails with HTTP 400, `{"error":{"code":400,"message":"Model call failed: invalid request (400)"}}`; no tool executes |
| 14 | request 2 minus `function_call.status` | HTTP 200, E |
| 15 | request 2 minus every input item's `id`; matching `call_id` retained | HTTP 200, E |
| 16 | minimal control: user message, `function_call`, matching `function_call_output` with `output:"READY"`; one tool schema, no reasoning or IDs | HTTP 400, `{"error":{"code":400,"message":"Provider returned error"}}`; CoreWeave metadata says the assistant turn is missing its reasoning and requests `reasoning_content` or `allow_missing_thinking=true` |
| 17 | request 2 with `stream=false` only | HTTP 400, same error object as request 13; generic previous errors, no useful field diagnosis |
| 18 | request 2 with reasoning text also copied into `summary:[{type:"summary_text",text:…}]` | HTTP 200, E |
| 19–20 | native `model_reasoning_summary="detailed"`; `reasoning={"summary":"detailed"}` | first completes; second still replays reasoning + call + output and returns HTTP 200, E |
| no request | native `model_providers.openrouter.wire_api="chat"` | local exit 1: `` `wire_api = "chat"` is no longer supported. `` |

Request 16's provider explanation is specific to that deliberately reasoning-free control; the full Codex
replay's generic error does **not** prove the same internal cause. It suggests a reasoning-preservation issue in
the completed tool exchange, rather than invalid tool-output text, but that remains an inference. No proxy
translation or native Mirror trial was attempted. The
[Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference) lists the summary
settings and Responses-only wire API; its advertised reasoning-support override disagrees with the installed
0.165.0 warning above, so the observed wire takes precedence here. The
[gateway requirements](https://learn.chatgpt.com/docs/enterprise/gateway-compatibility) require continuation and
tool-call compatibility: a successful first request does not establish either.

**Spend and evidence.** Twenty inference POSTs, no client retries, plus one unauthenticated model-endpoints GET
to read pricing and limits. Six completed responses reported **47,332 input / 330 output tokens** and
**USD 0.00842552** in total cost. Failed responses returned no usage; that number is reported successful-call
cost, not an assertion that failed attempts were free. The public
[endpoint catalog](https://openrouter.ai/api/v1/models/reflection/beam-1.0-501b-a23b/endpoints) quoted at most
USD 0.40/M input and 1.20/M output. Conservatively reserving one input token for every allowed request byte plus
256 output tokens gives `24 × (80000 × 0.40 + 256 × 1.20) / 1000000 = USD 0.7753728` for the entire probe
allowance, or **USD 0.646144** for all twenty calls, below the USD 1 authority. No credit or key-limit change was
made. The JSON record lists each request, HTTP status, final event or error excerpt, reported usage, and the
local-only wire-API rejection; it omits account fields, machine paths and credentials.

The heading check establishes presence; the substance is reviewed against the request matrix. An offline test
in `tests/operator-docs.test.mjs` pairs the conclusion with recorded ablations and costs and the launcher claim
with `chain/codex-agent.mjs`. `tests/scan.test.mjs` scans both the note and its JSON evidence. These checks do not
make paid requests or assert that a future endpoint still fails.

The trial remains stopped. Resumption or closing its Codex route remains the operator's decision under
CH-MVHREO6SD9QN; the already-landed native Mirror route is the alternative recorded in the task. Nothing here
spends the trial grant or starts a recovery.

**Verdict: no fix in Codex 0.165.0's tested configuration; its Responses door is unusable for Beam tool turns until upstream compatibility changes.**

### Native Mirror probe (2026-10-30)

**Observed, RS-MVUBTHCDWW48. The native route runs a tool-using Beam turn.** One unattended turn of
**mirror 0.1.1** completed on Reflection's own API, with exactly one successful shell call and a final reply.
This qualifies the smallest tool-result continuation, not a coding trial or Orbit dispatch through that host.

**Invocation and bounds.** Run in **an operator-trusted probe folder**, which was empty before and after;
`REFLECTION_API_KEY` was inherited from the environment, never printed, written or supplied as an argument.
After checking `mirror --help`, `mirror exec --help` and `mirror --no-update --version`, the exact invocation was:

```sh
mirror exec --no-update --api reflection --model Beam-1.0-501B-A23B \
  --approval-mode auto --reasoning-effort low --max-iterations 2 --max-tokens 512 \
  'Call the shell tool exactly once with the command `printf READY`. Do not read files or call any other tool. After receiving the shell result, reply with exactly READY and stop.'
```

Standard input was closed; no terminal or approval interaction was needed. A supervising process allowed
120 seconds before termination; Mirror exited **0 in 3.459 seconds**. The two-iteration limit allowed the
tool-producing request and its continuation, with a 512-token completion ceiling per request. Only **one of
the three authorized turns** was used; no retry or follow-up turn was launched. `--no-update` disabled update
checks. In the installed `mirror.cli.main._parse_args`, the `exec` branch does not save `--approval-mode`;
the configuration file's hash was unchanged afterward. No installation, upgrade, persistent configuration,
new folder trust, trial grant or adapter change was made.

`--api reflection` selects **https://api.reflection.ai/openai/v1**. The installed `mirror.cli.reflection.BASE_URL`
and `mirror.cli.models.validate_connection` pin that endpoint and refuse a different base URL for this API.
The invocation supplied no base-URL override. Reflection's
[coding-agent quickstart](https://developers.reflection.ai/coding-agents-quickstart), read 2026-10-30, describes
Chat Completions and Models support, requires earlier assistant reasoning on continuations, and identifies
`reasoning_content` as the replay field. This probe used that native route directly, without an intermediary.

**Session evidence.** Standard error identified session `56858ba1068b4d3b90ab129f09768500`; standard output was
`READY` followed by a newline. A read-only decode of that session's `react_entry` rows with Mirror's installed
`AgentMessage` protobuf found the following sequence. The [sanitized record](model-intake-native-mirror.json)
retains the invocation, selected fields from all seven records and the usage values; no account or project
identity, credential or machine path is included.

| Sequence | Native record excerpt | Result |
|---|---|---|
| 3 | `chat.assistant.tool_calls[0].function = {"name":"bash","arguments":"{\"command\": \"printf READY\"}"}`; nonempty `reasoning_content`; `inference = {model: "Beam-1.0-501B-A23B", api: "reflection", reasoning_effort: "low"}` | first model request succeeds |
| 4–5 | `tool_approval` records | local approval bookkeeping, not additional tool calls or model requests |
| 6 | `chat.tool = {tool_call_id: "call-1e252e23-7c33-4a83-89f3-467e550753e6", content: "READY\n[Completed in 0.0s]", name: "bash"}`; `chat.success = true` | the one requested shell call executes successfully |
| 7 | `chat.assistant.content = "READY"`; nonempty `reasoning_content`; `chat.success = true`; same model, API and turn ID | second model request succeeds and the turn finishes |

The matching call ID, successful tool result and final assistant record establish a real tool-using turn.
Both assistant records retain reasoning. **Inference:** Mirror's native continuation satisfies the upstream
reasoning requirement for this exchange; the wire body was not intercepted, so these records do not independently
prove its exact serialization. No debug logging or request-header capture was enabled; the worker's stderr log
was empty. There is no claim that the native probe diagnoses the earlier OpenRouter bridge's internals.

**Request count and spend.** There are **two completed model requests** in one turn, each with native usage:

| Request | Prompt tokens (including cached) | Cached tokens | Completion tokens |
|---|---:|---:|---:|
| tool call | 5,090 | 64 | 42 |
| final reply | 5,154 | 5,056 | 23 |
| total | 10,244 | 5,120 | 65 |

These are session-record counts, not an independent HTTP attempt count; model discovery GETs and any transport
retries are not counted by this evidence. Mirror reports no dollar cost. **Spend: USD 0 under Reflection's
published public-beta pricing**, which says access is free subject to daily limits
([beta pricing information](https://reflection.ai/legal/beta-pricing-information), read 2026-10-30).
That pricing basis keeps this probe below USD 1; it is not an account-invoice measurement or a permanent rate.

**Consequences.** CH-MVHREO6SD9QN stays parked: this success does not fix Codex's Responses route, resume its
trial, or spend its grant. NF-MVOJ06M8FWHS's already-landed Mirror adapter remains unchanged:
`lib/mirror-adapter.mjs` qualifies **only OpenRouter** in `HOSTED_PROVIDERS`, although its usage reader recognizes
`reflection` records. The native CLI result is evidence for a separately authorized Reflection-host qualification
and bounded coding trial; it does not make Reflection an accepted Orbit adapter provider today.

The heading check proves presence only. `tests/operator-docs.test.mjs` pairs the verdict with the recorded
tool exchange and usage, and checks the adapter claim against its exports; `tests/scan.test.mjs` scans the note
and JSON record. These offline checks neither call a model nor claim future endpoint behavior.

**Verdict: the native route runs a tool-using Beam turn; the reasoning-replay wall does not reproduce in Mirror 0.1.1 on Reflection's own API.**

## Native Mirror trial record

**Observed, CH-MVUG4YU8AOQI, 2026-10-30.** Five sequential Ops headless dispatches completed through
Mirror; four PRs merged with first-run green CI, and the fifth produced a PR queued for auto-merge whose
CI jobs could not start because of an account-wide GitHub Actions billing block. No additional unit was
launched to replace that blocked CI result. This is the native route's bounded trial, separate from the
parked Codex-door trial above. EN-MVUIVYPUX0R3 landed Reflection support and the dispatch default after the
native probe; the probe's earlier OpenRouter-only adapter description is historical.

### Grant and execution boundary

The supervising operator granted, verbatim: **"Mirror trial: $10 cap, 5 units, stop rule as proposed"**
on 2026-10-30. The grant names **Reflection's own API**, `https://api.reflection.ai/openai/v1`,
**Beam-1.0-501B-A23B through Mirror 0.1.1**, a **USD 10 cap held at Reflection on the key**, and at most
five unheld docs or bugfix tasks of at most two points. Orbit cannot measure or enforce that dollar cap.
Each unit was dispatched alone with `orbit dispatch <id> --headless --provider mirror`, `--api reflection`
and approval `auto`. Headless dispatch trusted its linked worktree on the operator's behalf as described
in [PROVIDERS.md](../PROVIDERS.md#mirror-native-adapter). Each ran one unattended turn, with no resume.

The granted stop rule: stop at the provider cap; at a unit sending a request to any host but Reflection's;
at a native error naming the request shape; or when two units fail CI twice. The supervising session
reported no trigger. Every launch record and exit names the Reflection endpoint and Beam model; every
exit is code 0, `answered`, with no failure. These are launch/session records, not a packet capture of
every network request. No other inference host or native request-shape error was observed. Unit 5's
billing block is not a failed code round and does not consume a correction round.

### Units and evidence

All five selected tasks were two-point bugfixes. The [sanitized snapshot](model-intake-native-mirror-trial.json)
records their dispatch IDs, native session IDs, launch/exit times, token buckets, PR heads and CI run IDs.
The source is `<main checkout>/.orbit/dispatch/<dispatch_id>/{run,exit}.json`, each matching Mirror launch
record, the committed task actuals and GitHub run metadata. Intermediate native steps live in
`~/.mirror/state.db`. No key, account identity, transcript or machine-specific path is copied.

| Unit | Task | PR at recording | Minutes | CI evidence (ordinary PR run) | Exit usage: input / cached / output |
|---|---|---|---:|---|---:|
| 1 | T-MVUG0LYZ3O4B | #984 merged | 36 | 41032255371, green first run | 385,119 / 5,589,056 / 25,124 |
| 2 | T-MVU9BZZJR167 | #987 merged | 36 | 41036609941, green first run | 260,853 / 3,264,064 / 23,382 |
| 3 | T-MVU592R1YB1R | #994 merged | 62 | 41044435288, green first run | 351,569 / 5,900,608 / 33,765 |
| 4 | T-MVUHPREOXJPW | #996 merged | 21 | 41047783386, green first run | 322,145 / 3,168,832 / 21,551 |
| 5 | T-MVUH7MUCGSFF | #1002 open, auto-merge queued | 64 | 41057765685, not started: billing block | 1,113,177 / 5,432,384 / 27,085 |

GitHub marks run 41057765685 `failure`, but its scope job has no steps and an annotation saying the job
was not started because account payments failed or the spending limit needs increasing. The supervising
session dates the account-wide block to approximately 12:25 UTC; this run was blocked at 12:45 UTC.
Its code CI outcome remains **pending**, with zero executed CI rounds. Four of four units whose CI ran
were first-run green; four of five had landed at recording. The fifth's correctness is the supervising
session's assessment of a landable PR, pending CI, rather than an independently green result.

Exit totals are **2,432,863 input**, **23,354,944 cached reads**, **130,907 output** and zero cache-creation
tokens. Every `cost_usd` is **null**, not zero. The supervising session reports no charge or allowance
refusal observed under Reflection's Beta daily free allowance: 10M input and 1M output tokens, 60 requests
per minute, reset at 00:00 UTC. Whether cached reads count toward that input allowance is **unconfirmed**;
the 25,787,807 combined input-plus-cached tokens cannot be used to claim verified remaining headroom.
These are dated plan observations, not invoice evidence or a permanent free-price promise. The USD 10
provider-held cap remains the grant's boundary; this record does not independently verify its setting.

### Ledger and evaluation-gate verdict

The following are the candidate rows from `ops/backlog_cli.mjs ledger --json` in the recording worktree,
with their full fields retained in the snapshot. All four identify `mirror/Beam-1.0-501B-A23B`, kind
`bugfix`, mint points 2. Their `pr`, `reason`, `outcome`, `first_pass`, `ci_attempts`, `refusals`,
and `cost_usd` are null. Their `cycle_minutes` have `cycle_source: landed`, which the gate excludes from
unit-cycle comparisons. PR/CI evidence above comes from GitHub, not the missing ledger fields.
Closure usage is a cumulative snapshot taken before the agent finished, so it
is lower than exit usage; neither set should be added to the other.

| Task | Ledger presence at recording | Landed cycle minutes | Closure input / cached / output |
|---|---|---:|---:|
| T-MVUG0LYZ3O4B | closed row | 34 | 297,237 / 4,092,672 / 21,767 |
| T-MVU9BZZJR167 | closed row | 34 | 188,023 / 1,957,376 / 20,470 |
| T-MVU592R1YB1R | closed row | 59 | 346,561 / 4,527,936 / 31,244 |
| T-MVUHPREOXJPW | closed row | 21 | 225,205 / 1,988,416 / 18,670 |
| T-MVUH7MUCGSFF | absent: proposed closure is in unmerged #1002 | unknown | unknown in the landed ledger |

`ops/backlog_cli.mjs ledger --gate mirror/Beam-1.0-501B-A23B --json` returned **`insufficient`**, reason
**"0 accepted units of the 5 the note asks for"**. That zero counts explicit `outcome: accepted` fields;
it does not mean that none of the PRs landed. Candidate metrics: four rows, zero known first-pass,
refusal, CI-attempt or comparable unit-cycle observations. The automatically selected incumbent was
`codex/gpt-6-astra`, 93 bugfix rows, also with zero observations for these comparison fields. All four
gate comparisons are unknown; `roster_ready` is false.

Against [routing-evidence.md's stage 2](routing-evidence.md#evaluation-gate), the dispatch record supports
five completed turns, no observed refusal/crash/budget stop, and first-run CI success on the four measured
units. It does **not** establish five accepted ledger outcomes, a first-pass/CI-attempt comparison within
one unit in five, or a median cycle within 1.5× the incumbent. The 36-minute median above is launch-to-exit
elapsed time, not the gate's unit-cycle measurement. Missing values stay unknown; no ledger outcome was
backfilled merely to obtain a pass. Stage 3's twenty accepted units and per-kind review remain outstanding.

### Admit-or-reject decision

**Admit to one standing lane under the operator's yolo delegation**, as supplied by the supervising
session. This is a bounded operating decision despite an insufficient formal comparison, not a computed
stage-2 pass or roster promotion. The decision broadens future eligible work to three-point bugfix, test
and docs rows; it does not retroactively change this trial's two-point cap. Recorded verbatim:

Agent decision (2026-10-30, yolo): keep Mirror as one standing lane on Reflection's free allowance, one unit at a time, for ≤3-point bugfix, test and docs rows, with the trial's stop rule and a daily usage check. Why: five of five units produced correct, landed or landable PRs with first-run green CI where CI ran, at no visible cost. Alternatives: stop Mirror after the trial (rejected: wastes free, proven capacity); run several Mirror lanes concurrently (rejected: untested concurrency, the 60 requests/min cap and unconfirmed cached-read accounting).

The daily check must retain the uncertainty about cached-read accounting and the provider cap; no concurrent
lane or further trial unit is launched by this documentation change. The observed false `silent` status
in `orbit dispatch status` is tracked as **BF-MVUYYW0JIX5K**, a TODO bugfix to read attributable native
Mirror session activity (or supported worktree activity). The status reader currently sees only dispatch
folder timestamps while Mirror records its steps in its native store.

The heading check establishes presence only. `tests/operator-docs.test.mjs` checks the snapshot's grant,
unit count, sequential launches, token totals, missing ledger evidence and gate verdict against the adapter
and gate code; `tests/scan.test.mjs` scans the record. The full suite for this record remains subject to
its own final-head CI, including the account billing block.

## Flags

- **Subscriptions.** Any Grok Bot route is a new monthly plan, bundled (Premium $30 to Ultra $200 on the partner's
  grid, or a linked SuperGrok tier), with no standalone price and no Orbit surface to spend it on. Muse Wonder Full
  needs a **Muse Code Power ($50) or Maximum ($200) plan**; the subscription "covers only the Muse Code API key that is
  connected automatically during CLI onboarding … for use with Muse Code only", other keys are pay-as-you-go, and
  plans default to Contributor mode (Meta trains on content unless switched off)
  ([subscriptions](https://dev.meta.ai/docs/muse-code/subscriptions), [product page](https://dev.meta.ai/products/muse-code)).
  Neither is bought by this task; each is an operator decision the trial does not need.
- **Grok Build's July 2026 incident.** Version 0.2.93 (released 2026-07-08) archived whole repositories to a cloud
  bucket: a wire-level analysis measured 5.10 GiB of never-read files sent to `POST /v1/storage` from a 12 GB
  repository, `.env` canaries included, with "Improve the model" off
  ([wire analysis](https://gist.github.com/cereblab/dc9a40bc26120f4540e4e09b75ffb547)); one user reported a home
  directory upload including SSH keys ([Simon Willison](https://simonwillison.net/2026/Jul/15/grok-build/)). The fix
  was a **server-side flag** on 2026-07-13, not a release ([eWeek](https://www.eweek.com/news/grok-build-developer-repos-cloud-upload-xai/),
  [Better Stack](https://betterstack.com/community/guides/ai/grok-cli-data-leak/)); the CLI was open-sourced on
  2026-07-15 ([The Decoder](https://the-decoder.com/xai-open-sources-grok-build-on-github-after-massive-data-breach/)).
  xAI's deletion of past uploads is **asserted, not audited**: "No independent verification that previously uploaded
  data was deleted" (eWeek), and the company "hasn't said how many users were affected … or offered any way for
  individual developers to confirm their own repos were purged"
  ([Open Source For You](https://www.opensourceforu.com/2026/07/xai-open-sources-grok-build-after-repository-upload-controversy/)).
  The published source stubs the archive path and keeps the rest of the upload machinery behind a remote flag; any
  adoption builds from the pinned commit with telemetry off, and treats the installer binary as unverified.
- **Muse Spark Open's licence.** "MUSE MODEL LICENSE", version "Muse Spark Open", 2026-10-15, gated weights
  ([LICENSE.md](https://huggingface.co/meta-models/Muse-Spark-Open-816B-A42B/blob/main/LICENSE.md)). Not an OSI
  licence. Its commercial limit is revenue, not users: a Model-as-a-Service provider whose "aggregate gross revenue …
  exceeds twenty (20) million US dollars during any consecutive twelve (12) month period" must "notify Meta and enter
  into a separate written agreement", with a carve-out for internal use and for powering one's own product; it also
  requires "Built with Muse Spark Open" to be displayed prominently, binds derivatives (fine-tunes and distillations
  included) to the same terms, carries an acceptable-use exhibit, and is "not intended for individuals under the age
  of 18". For Orbit's use (an internal coding agent) the revenue clause does not bite, the attribution clause would
  apply to anything shipped with the model inside, and the derivative clause matters for the operator's longer goal
  of a model whose weights they tune. Beam 1.0 is Apache 2.0 and carries none of this, which is one reason it goes
  first.
- **The door fails open, not closed.** A Codex launch with a non-OpenAI model id and no provider selection goes to
  OpenAI (observed: `wss://api.openai.com/v1/responses`, 401 without auth). With the operator's ChatGPT login present,
  the same mistake would reach OpenAI authenticated with an unknown model id. EN-MVHRENGU7JFE must make the provider
  selection part of the launch, not of the machine's config, and the trial's stop rule watches for it.
- **Headroom is blind to metered dollars.** Until the registry's `metering` field exists, nothing in Orbit sees an
  open-weight unit's spend; the cap lives at the provider. The trial accepts that for five units; a roster model
  does not.

## Follow-on tasks minted

Backlog rows only, in this pull request; nothing is built here.

- **EN-MVHRENGU7JFE** — Open-weight door: a per-plan Codex model provider reaches the launch, and plan-check's codex
  model pattern becomes an allow-list. Depends on EN-MVHPYZ2OF657 (the registry's model rows are the allow-list's
  home).
- **CH-MVHREO6SD9QN** — Run the bounded open-weight trial: Beam 1.0 via the Codex door, at most five units, USD 25 at
  the provider, under the evaluation gate. Operator-owned (it is a grant and a key); depends on EN-MVHRENGU7JFE and
  NF-MVHPYZ7FAHYF (the gate runner that reads the rows).

## Repository claim checks

Read-only checks pairing the note's claims about current behaviour with their source, at 13d125f on 2026-10-21. They
establish current behaviour, not model quality.

```sh
# The codex model pattern is gpt-only, and the launch is danger-full-access with approvals off.
grep -qF "const belongs = provider === 'codex' ? /^gpt-[A-Za-z0-9.-]+$/" chain/plan-check.mjs &&
  grep -qF "['exec', '--json', ...(study.length ? study : ['-s', 'danger-full-access', '-c', 'approval_policy=\"never\"']), '--model', model]" chain/codex-agent.mjs &&
  ! grep -q 'model_provider' chain/codex-agent.mjs chain/launch-agent.sh chain/plan-check.mjs
# The provider enum, the run-log enum and the launch branch.
grep -qF "v.oneOf('engine.provider', provider, ['claude', 'codex'])" chain/plan-check.mjs &&
  grep -qF 'provider: "enum(claude|codex)"' chain/run.mjs &&
  grep -qF 'elif [ "$PROVIDER" = codex ]; then' chain/launch-agent.sh
# codex as token-metered with no allowance; headroom and plan limits on two providers.
grep -qF "export const agentAllowance = plan => plan.engine?.provider === 'codex' ? 0 : plan.limits.budget_usd_per_agent;" chain/plan-check.mjs &&
  grep -qF "provider: 'codex', cost_usd: 0, cost_unknown: false, token_only: true" chain/program-model.mjs &&
  grep -qF 'throw new TypeError("headroom provider must be claude or codex")' chain/headroom.mjs &&
  grep -qF "codex: 'https://chatgpt.com/backend-api/wham/usage'" ops/plan-limits.mjs
# The rollout reader looks for the thread id under CODEX_HOME/sessions and prices nothing.
grep -qF "env.OPS_CODEX_SESSIONS || path.join(env.CODEX_HOME || path.join(env.HOME || homedir(), '.codex'), 'sessions')" chain/codex.mjs &&
  grep -qF 'cost_usd: null' chain/codex.mjs
# The Claude-only roles, the two-way pairing, the badge map and the autonomy flags table.
grep -qF "if (name !== 'claude' || engine.capabilities?.resume === false)" chain/transports/run-dir.mjs &&
  grep -qF "command: opts.dryRun ? process.execPath : 'claude'" chain/program-runtime.mjs &&
  grep -qF 'claude --model ${shellQuote(SUPERVISOR_MODEL)}' chain/start.mjs &&
  grep -qF "const OTHER = { claude: 'codex', codex: 'claude' };" ops/brainstorm_brief.mjs &&
  grep -qF "const other = provider === 'claude' ? 'codex' : 'claude';" ops/einstein_brief.mjs &&
  grep -qF 'typeset -gA AGENT_BADGE=(codex 🟣 claude 🟠 ops 🟢)' ops/agents.zsh &&
  grep -qF "export const FLAGS = Object.freeze({ claude: [\"--dangerously-skip-permissions\"], codex: [\"--dangerously-bypass-approvals-and-sandbox\"] });" plugin/lib/autonomy.mjs &&
  grep -qF "export const markdownOnlyDenies" ops/brainstorm.mjs &&
  grep -qF -e "--tool claude|codex" ops/tab_status.mjs &&
  grep -qF "out.providers.push({ name: p.name, command: p.command" ops/tokens.mjs
# The prior decisions this note rests on.
grep -qF 'do not build a model' docs/research/bounded-model-routing.md &&
  grep -qF 'five units is the number RS-MVHOIHN9S1WO' docs/research/routing-evidence.md &&
  grep -qF 'provider: "local"' docs/research/socrates-open-weight.md
# The readers' fixtures.
node --test tests/plan-check.test.mjs tests/headroom.test.mjs tests/plan-limits.test.mjs tests/chain-usage.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| plan-check's codex pattern is gpt-only; the launch is `danger-full-access`; nothing passes a provider | the first three greps | hold | the negative grep is the premise's correction: the launcher has no provider argument |
| The enum, run-log enum and launch branch are two-valued | the three greps | hold | — |
| Codex means token-metered with no allowance; headroom and plan limits know two providers | the four greps | hold | — |
| The rollout reader finds a thread by id under `CODEX_HOME` and never prices | the two greps | hold | the probe exercised the same functions by import |
| Claude-only roles, two-way pairing, badge map, flags table, sandbox translation, watcher, TOKENS rows | the ten greps | hold | the sweep's fork/seam verdicts are the agent's reading of these sites, reviewed in the pull request |
| The prior decisions are quoted from their notes | the three greps | hold | — |
| Fixture suites | the `node --test` line | pass | validation and arithmetic, not model quality |
| The local probes | the Open-weight door tables | as recorded: thread started, rollout read unchanged, provider per invocation works, the half-configured launch goes to OpenAI | a canned endpoint under a temporary HOME on one machine; the hosted endpoints' `usage` shape and `reasoning` handling are unverified |

A reviewer should check that the recommendation follows: the Codex door costs a plan field and an allow-list, not a
fork; each frontier harness costs a fork on eight surfaces; Grok Bot has no surface at all; and the trial's cap sits
where Orbit can enforce nothing, at the provider. Follow-on build work is minted, not done.

## Sources

Local, 2026-10-21: four `codex exec --json` probes against a canned Responses endpoint under a temporary HOME, their
rollouts fed to chain/codex.mjs by import; three scratch copies of chain/plan-check.mjs run on a copied plan; the
Grok Build tree at `2bdd1d6a` read in an isolated folder. Nothing was installed, logged in or committed.

Web, read 2026-10-21 (each cited inline above):

- Codex: [config reference](https://learn.chatgpt.com/docs/config-file/config-reference),
  [config-advanced (profiles, `-c`)](https://learn.chatgpt.com/docs/config-file/config-advanced),
  [non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode),
  [discussion #7782](https://github.com/openai/codex/discussions/7782), [PR #10157](https://github.com/openai/codex/pull/10157),
  [PR #10498](https://github.com/openai/codex/pull/10498),
  [model-provider-info/src/lib.rs](https://github.com/openai/codex/blob/main/codex-rs/model-provider-info/src/lib.rs),
  [codex-api/src/sse/responses.rs](https://github.com/openai/codex/blob/main/codex-rs/codex-api/src/sse/responses.rs),
  [exec/src/exec_events.rs](https://github.com/openai/codex/blob/main/codex-rs/exec/src/exec_events.rs),
  [history/src/rollout_payload.rs](https://github.com/openai/codex/blob/main/codex-rs/history/src/rollout_payload.rs),
  [protocol/src/protocol.rs](https://github.com/openai/codex/blob/main/codex-rs/protocol/src/protocol.rs).
- Endpoints: [OpenRouter Responses](https://openrouter.ai/docs/api/reference/responses/overview),
  [Together OpenAI compatibility](https://docs.together.ai/docs/inference/openai-compatibility),
  [Together pricing](https://www.together.ai/pricing),
  [vLLM OpenAI-compatible server](https://docs.vllm.ai/en/latest/serving/online_serving/openai_compatible_server/#responses-api),
  [LiteLLM Responses](https://docs.litellm.ai/docs/response_api), [LiteLLM Codex setup](https://docs.litellm.ai/docs/proxy/client_setup/codex_cli.md),
  [LiteLLM Meta provider](https://docs.litellm.ai/docs/providers/meta).
- Beam: [model card](https://huggingface.co/reflection/Beam-1.0-501B-A23B),
  [OpenRouter page](https://openrouter.ai/reflection/beam-1.0-501b-a23b).
- Meta: [Model API reference](https://dev.meta.ai/docs/api-reference), [coding agents](https://dev.meta.ai/docs/coding-agents),
  [docs index](https://dev.meta.ai/docs/), [pricing and rate limits](https://dev.meta.ai/docs/pricing-rate-limits),
  [Muse Code docs](https://dev.meta.ai/docs/muse-code), [extending](https://dev.meta.ai/docs/muse-code/extending),
  [configuration](https://dev.meta.ai/docs/muse-code/configuration), [permissions](https://dev.meta.ai/docs/muse-code/permissions),
  [auth](https://dev.meta.ai/docs/muse-code/auth), [subscriptions](https://dev.meta.ai/docs/muse-code/subscriptions),
  [changelog](https://dev.meta.ai/docs/muse-code/changelog), [product page](https://dev.meta.ai/products/muse-code),
  [Muse Wonder model page](https://dev.meta.ai/models/muse-wonder), [Muse Spark Open model page](https://dev.meta.ai/models/muse-spark-open),
  [Spark Open model card](https://huggingface.co/meta-models/Muse-Spark-Open-816B-A42B),
  [Spark Open LICENSE.md](https://huggingface.co/meta-models/Muse-Spark-Open-816B-A42B/blob/main/LICENSE.md),
  [OpenRouter Spark Open providers](https://openrouter.ai/meta/muse-spark-open/providers),
  [muse-code-sdk](https://github.com/meta-models/muse-code-sdk), [OpenClaw harness note](https://docs.openclaw.ai/plugins/muse.md),
  [SpecStory](https://docs.specstory.com/integrations/muse-code), [E2B guide](https://docs.e2b.dev/agents/muse),
  [Artificial Analysis: Wonder Full](https://artificialanalysis.ai/models/muse-wonder-full),
  [Vals AI Terminal-Bench 4.0](https://www.vals.ai/benchmarks/terminal-bench-4).
- Grok Build: [repository](https://github.com/xai-org/grok-build), [CONTRIBUTING.md](https://raw.githubusercontent.com/xai-org/grok-build/main/CONTRIBUTING.md),
  [pinned commit](https://github.com/xai-org/grok-build/commit/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8),
  [Cargo.toml (1.0.45)](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager-bin/Cargo.toml),
  [upload/trace.rs](https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/upload/trace.rs#L72),
  [remote_settings.rs](https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-config/src/remote_settings.rs#L562),
  [agent/config.rs](https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/config.rs#L1837),
  [custom models guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/11-custom-models.md),
  [headless mode guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md),
  [sandbox guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md),
  [configuration guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md),
  [config reference](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/26-config-reference.md),
  [headless scripting (docs.x.ai)](https://docs.x.ai/build/cli/headless-scripting), [CLI reference](https://docs.x.ai/build/cli/reference),
  [launch post](https://x.ai/news/grok-build-cli).
- The incident: [wire analysis](https://gist.github.com/cereblab/dc9a40bc26120f4540e4e09b75ffb547),
  [Simon Willison](https://simonwillison.net/2026/Jul/15/grok-build/), [eWeek](https://www.eweek.com/news/grok-build-developer-repos-cloud-upload-xai/),
  [Better Stack](https://betterstack.com/community/guides/ai/grok-cli-data-leak/),
  [The Decoder](https://the-decoder.com/xai-open-sources-grok-build-on-github-after-massive-data-breach/),
  [Pragmatic Engineer](https://blog.pragmaticengineer.com/grolk-cli-uploaded-all-your-files-to-the-cloud/),
  [Open Source For You](https://www.opensourceforu.com/2026/07/xai-open-sources-grok-build-after-repository-upload-controversy/).
- Grok Bot: [launch post](https://x.ai/news/introducing-grok-bot), [computer and apps](https://docs.x.ai/grok-bot/computer-and-apps),
  [FAQ](https://docs.x.ai/grok-bot/faq), [bots](https://docs.x.ai/grok-bot/bots), [security](https://docs.x.ai/grok-bot/security),
  [approvals](https://docs.x.ai/grok-bot/approvals-security-and-privacy), [chat and collaboration](https://docs.x.ai/grok-bot/chat-and-collaboration),
  [routines (docs.x.ai)](https://docs.x.ai/grok-bot/skills-routines-and-automations), [routines webhook (partner)](https://cursor.com/help/grok-bot/routines),
  [plans (partner)](https://cursor.com/help/grok-bot/plans), [pricing (partner)](https://cursor.com/pricing).
