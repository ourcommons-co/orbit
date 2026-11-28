# Transports for the program's typed messages

Research for RS-MUW7E0VR154Q, checked 2026-10-06. **Verified** means documentation or repository code
was inspected, or an observation was measured; **inferred** means a design judgement, not a vendor guarantee.
Runtime filenames below are artifacts of a run, not checked-in files. The measurement records the pre-protocol implementation. **Implementation update (2026-10-07):**
NF-MUW7E3BY1O7Q implements the typed run log, supervisor polling and ended-session adapter in
[docs/PROGRAM.md section 7](../PROGRAM.md#7-the-message-protocol); the measurements remain historical.

## Requirements

The operator requires:

| Requirement | What must hold |
| --- | --- |
| Unified open protocols | One inspectable event contract across transports; reuse open standards where they fit. |
| Deterministic routing | Identify the program, run, recipient, unit and question explicitly; log delivery outcomes and expire unanswered questions. |
| No loops | Only the program initiates; one question permits at most one answer, never another question. |
| No shared-state clashes | Serialize protocol writes and state checks; keep agent work and transcripts under one writer. |
| Vendor-pluggable | A Codex engine or reviewer must be able to participate without Claude-only messaging tools. |

The run log must remain authoritative across versions. A transport acknowledgment is not an answer, a message
is not operator permission, and a deadline must survive a process restart. Latency and extra model usage decide
whether an optional wake-up mechanism is worth adding.

## Candidates

### Orbit's run-dir events

**Verified (code):** [chain/run.mjs](../../chain/run.mjs) appends `log.jsonl` through `appendEvent` after
`validateEvent`. The common fields are `ts`, `event`, `session_id`; unknown extension events validate only those
common fields. `node chain/run.mjs log <run> <event> --json '<fields>' --session <id>` is the existing writer.
[docs/BATCH.md section 8](../BATCH.md#8-the-run-log-event-contract) documents this shipped local contract.
It is open repository code, not an industry-standard wire protocol.

**Verified (code):** `node chain/run.mjs next <run> --wait 2` waits up to **two minutes**, reloads every
**5,000 ms** by default, and returns early when `decide` stops saying `wait`. `CHAIN_WAIT_POLL_MS` overrides
the cadence for tests. The [supervisor brief](../../chain/briefs/SUPERVISOR.md) uses this as its decision point
with `--wait 9` in the foreground (updated 2026-10-15 to leave room below the tool's ten-minute limit).
No model turn is needed for each internal poll. `STOP` is the run's boundary-stop control
file; the separate runs-level `HOLD` controls account allowance. Neither interrupts an active unit.

**Verified (code, updated 2026-10-07):** The four typed events are enforced by `EVENTS`, and `next` returns
`answer` for an open, unexpired supervisor question. `appendEvent` now takes a per-run `withLock` around
validation, writer/correlation/deadline checks and append. `readLog` tolerates an incomplete final append, but
rejects malformed earlier JSON. The original measurement below predates these changes.

**Inferred verdict:** Adopt for every version. Open/unified and vendor-pluggable: **yes**, through the same
writer CLI. Deterministic routing and no loops: **conditional** on typed IDs, authorized writers, one open
question and deadline checks. No clashes: **conditional** on a per-run lock around validation and append,
including duplicate-answer rejection; append-only by itself is insufficient. Use the existing `withLock`
primitive in [plugin/lib/state.mjs](../../plugin/lib/state.mjs), not a second writable inbox.

### Resuming an ended agent's session

**Verified (vendor):** `claude -p --resume <session> --fork-session --session-id <new-uuid> --output-format json`
is documented, non-experimental CLI functionality. It loads an existing conversation into a new session and
returns a result when that invocation finishes. This requires the original transcript to be available to that
CLI; it is not live delivery to an exited process. [CLI reference](https://code.claude.com/docs/en/cli-reference).

**Verified (local experiment):** [RS-MUW7DP91NJDN's verdict](resume-finished-session.md#verdict) found that
forks recalled transcript-only information and preserved the original transcript byte-for-byte; plain resume
mutated it. Questions cost about $0.006 warm and $0.065 after 90 minutes for that 25k-token context. Hooks ran
again under the fork ID, could inject unrelated context, and required cleanup. Reported cumulative cost and
budget included inherited spend. These are observations on 2.1.285, not universal CLI billing guarantees;
the flags are documented in the [CLI reference](https://code.claude.com/docs/en/cli-reference).

**Inferred verdict:** Adopt after inspecting free run evidence, only once the original process has exited.
Open/unified: **conditional**, wrap the invocation in run-log question/answer events. Deterministic routing:
**yes with guards**, bind run/unit to the recorded session, not a fuzzy session name. No loops: **yes with one
bounded invocation**. No clashes: **conditional**, fork, verify process exit, restrict tools, clean up only the
fork's hooks, and never ask it to edit unit files. Vendor-pluggable: **conditional**, make resume an engine
capability; an engine without it reports unavailable rather than silently asking an unrelated fresh agent.
Missing transcripts, hook failures, budget exhaustion and late answers become logged outcomes.

### Claude Code cross-session messaging

**Verified (vendor):** `ListAgents`/`SendMessage` are documented and not labelled experimental. Local delivery
uses a per-session socket; current docs also support cloud/other-machine delivery through Remote Control,
subject to authentication and connectivity. The first pass's “local-only” claim is outdated. Active receivers
read between tool calls; idle receivers start a turn. Print-mode sessions can receive; bare sessions cannot.
Inbound controls can hold or refuse messages. Accepted queues are bounded to 50; repeated messages can be
dropped and bursts refused. There is no documented end-to-end execution guarantee.
[Cross-session messaging](https://code.claude.com/docs/en/cross-session-messaging).

**Inferred verdict:** Optional idle-session nudge only, default off. Open/unified and vendor-pluggable: **no**
as the protocol; **yes** as a disposable adapter behind logged events. Deterministic routing: **conditional**
on exact recorded session identity and matching run; discovery by display name is insufficient. No loops:
**no** intrinsically; forbid replies to nudges. No clashes: **no** intrinsically; receivers must reread and
answer through Orbit. It cannot shorten a foreground `next` wait. Socket acceptance must never mark a question
answered or suppress polling. These judgements follow the delivery semantics in the
[messaging documentation](https://code.claude.com/docs/en/cross-session-messaging) and the measurement below.

### Claude Code agent teams

**Verified (vendor):** Experimental, opt-in, interactive-only and one team per session. With `-p`, named agents
remain ordinary subagents even when teams are enabled. Teams use local mailbox JSON and local task storage.
Messages are automatically delivered; send success means the mailbox write succeeded. Malformed entries are
removed; disk failures refuse writes. In-process teammates are not restored by session resume, task status can
lag, and shutdown waits for the current request/tool call. Task-claim locking does not protect source files.
[Agent teams](https://code.claude.com/docs/en/agent-teams).

**Inferred verdict:** Exclude from the program transport. Open/unified: **no**, a second coordination contract.
Deterministic routing: **partial**, named teammates but a session-bound lifecycle. No loops: **no**, peers can
initiate. No clashes: **partial**, task claiming is protected, shared edits are not. Vendor-pluggable: **no**.
Neither another engine nor another machine fixes this mismatch. Reconsider only as an optional interactive
workflow after reliable headless lifecycle support and isolation exist, with all protocol outcomes still logged
by Orbit. This assessment follows the [documented restrictions](https://code.claude.com/docs/en/agent-teams).

### A2A protocol

**Verified (vendor):** v1.0.0 was released on 2026-03-12 and announced as the first stable version.
[Release](https://github.com/a2aproject/A2A/releases/tag/v1.0.0),
[announcement](https://a2a-protocol.org/v1.0.1/announcing-1.0/).
A2A and MCP are now hosted by AAIF.
[Foundation update](https://www.linuxfoundation.org/blog/linux-foundation-newsletter-september-2026).

**Verified (specification):** Agent Cards describe endpoints/capabilities; Task, Message, Part and Artifact
describe exchanges. The three standard bindings are JSON-RPC over HTTP, gRPC and HTTP+JSON/REST. Results arrive
by response, polling, streaming or webhook; model scheduling remains implementation-specific. Disconnections,
duplicates, unsupported capabilities and authentication failures need handling. Webhooks recommend request
timeouts of 10–30 seconds. **Inferred from the schema:** no task/question deadline field equivalent to Orbit's
timeout exists; “A2A has no timeout” is too broad.
[Versioned specification](https://a2a-protocol.org/v1.0.1/specification/).

**Inferred verdict:** Open/unified and vendor-pluggable: **yes** at a network boundary. Deterministic routing:
**conditional** on an authenticated endpoint and persisted ID mapping. No loops and no clashes: **not supplied**;
Orbit must retain its writer, idempotency and deadline rules. Adopt only for an actual remote agent service or
an engine whose usable interface is A2A. A second local engine that can call the writer needs no network layer.
Its payload concepts fit the log; its standard RPC bindings do not make a file an A2A endpoint. A custom binding
would require implementing the protocol's semantics, not merely renaming fields.
[Specification and binding requirements](https://a2a-protocol.org/v1.0.1/specification/).

### MCP

**Verified (vendor):** MCP connects agents to tools/resources; A2A's maintainers describe A2A as the agent
collaboration layer. [A2A/MCP comparison](https://a2a-protocol.org/latest/topics/a2a-and-mcp/).
The published MCP 2025-11-25 transport spec defines local stdio and Streamable HTTP using JSON-RPC; requests
are handled by the server, with optional streaming notifications. Disconnects can lose messages unless optional
resumption is supported; an HTTP session may expire and require initialization again.
[MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports).
MCP's task extension is explicitly **experimental**, with deferred results, input-required states and a retention
TTL that permits deleting results. It is not a question-answer deadline.
[MCP tasks](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/tasks).

**Inferred verdict:** Open/unified and vendor-pluggable: **yes** as an optional tool facade. Deterministic routing:
**conditional**, RPC IDs correlate calls, while Orbit still needs durable question IDs. No loops and no clashes:
**not supplied**, enforce them inside the exposed writer. No v1 server is necessary. Add one when an engine can
call MCP but cannot access the run CLI; expose the existing contract rather than introducing another task store.
This follows the [tools-versus-agents distinction](https://a2a-protocol.org/latest/topics/a2a-and-mcp/).

## Measurement

**Verified (local experiment, 2026-10-06):** one paired trial on macOS, Claude Code 2.1.285,
`claude-sonnet-5-5`. A real interactive receiver used `acceptEdits`, a scoped Bash allowance for the probe,
and `crossSessionInbound: accept`. Its Bash call specified `timeout: 180000`, `run_in_background: false`.
A separate print-mode sender used `ListAgents` and `SendMessage` to the uniquely named scratch receiver only.
Their observed behavior here is not a delivery SLA; documented configuration is in the
[CLI reference](https://code.claude.com/docs/en/cli-reference).

Two fixture runs used [tests/helpers/project.mjs](../../tests/helpers/project.mjs)'s `makeProject`, the existing
`plans/two-unit/PLAN.md` inside [the fixture project](../../tests/fixtures/project/plans/two-unit/PLAN.md),
and a separate `CHAIN_RUNS_DIR`. Each had an explicit research-only `authorisation.md` and an `agent-launched`
event pointing to a harmless sleeping process. No unit agent ran. The receiver was instructed to wait, then
record one `answer` through the existing log writer and finish with READY. This exercises the interactive
`next` wait, not `supervise --dry-run`'s model-free supervisor.

For the message lane, a wrapper called the **unmodified** exported `main(['next', run, '--wait', '2'])` from
`chain/run.mjs`. Another process logged a question and the sender nudged the receiver during the foreground
wait. For the file lane, another process logged the question about one second after waiting started; there was
no nudge. Because typed questions are not implemented, this lane used a **scratch prototype**, with the same
five-second cadence and two-minute limit, whose additional operation before `decide` was:

```js
// Inside the scratch next loop; loadRun and decide come from chain/run.mjs.
const ctx = loadRun(run);
const question = ctx.entries.find(e => e.event === 'question'
  && !ctx.entries.some(a => a.event === 'answer' && a.question_id === e.id));
if (question) {
  console.log(JSON.stringify({ action: 'answer', question }));
  break;
}
const action = decide(ctx);
// Return a non-wait action or at the deadline; otherwise sleep 5000 ms and reload.
```

Both questions were unexpired, addressed to this receiver and alone in their run. They used `id`, `to`, `unit`,
`text`, `timeout_minutes: 5`, `context_id`; the existing writer accepted them as extension events. The prototype
does **not** test authorization, expiration or concurrent writes, and is not shipping the protocol early.
To repeat: create two fresh fixtures as above, import the driver only after setting `CHAIN_REPO_ROOT` and
`CHAIN_RUNS_DIR`, log a live sleeper with `main(['log', ...])`, and have an interactive receiver run the two
loops in foreground tools. Send once from another session during the first loop, append once during the second,
timestamp before/after each operation, then terminate the two sleepers and exit the scratch sessions.

The [sanitized measurement record](program-transports-measurement.json) retains millisecond timestamps and
per-request usage. “Acts” means the receiver starts the command that appends its answer. Sender tool-call
timestamps bound enqueue overhead; queue removal is the closest recorded delivery-to-model boundary, not a
measurement of when model reasoning starts.

| Measured interval | Messaging + existing next | File question + prototype next |
| --- | ---: | ---: |
| Full foreground wait | 120.023 s | 5.008 s |
| Question committed → wait returns | 119.760 s | 3.814 s |
| Question committed → receiver acts | 122.268 s | 6.444 s |
| SendMessage call → receiver acts | 114.594 s | not applicable |
| SendMessage call → queued acknowledgment | 0.185 s | not applicable |
| Receiver queue residence | 112.159 s | not applicable |
| Wait returns → receiver acts | 2.508 s | 2.630 s |

The receiver's extra response work was **two model requests per lane**: one to invoke the answer writer, one
to finish with READY. This continued the active turn; no separate idle wake-up was measured. Counts exclude
startup, the request that launched the wait, the sender, and the next lane's launch. Deduplicate transcript
assistant records by message ID before summing, as [ops/tokens.mjs](../../ops/tokens.mjs) does.

| Response work | Input | Cache write (1h) | Cache read | Output | Estimated USD |
| --- | ---: | ---: | ---: | ---: | ---: |
| Message receiver | 4 | 983 | 95,895 | 204 | 0.025159 |
| File receiver | 4 | 612 | 97,545 | 227 | 0.024235 |

**Verified pricing / calculated estimate:** use $2/input, $4/one-hour cache write, $0.20/cache read and
$10/output per million tokens for Sonnet 5.5; five-minute writes were zero. These match
[chain/prices.json](../../chain/prices.json) and the
[vendor pricing table](https://platform.claude.com/docs/en/about-claude/pricing).
This is API-equivalent usage, not a subscription invoice. The small cost difference is not evidence of a
transport saving: the second lane reused the same roughly 48k-token receiver context and a later warm prefix.

**Inferred:** the nudge cannot interrupt this foreground tool; question-aware polling can return within one
poll interval plus scheduling time without paying for a model poll. One pair establishes this mechanism, not
a latency distribution or reliability rate. Tool backgrounding, idle wake-up, ten-minute waits, other engines,
remote delivery and cold caches were not measured. Require repeated idle wake-up trials with incremental cost
before enabling a nudge for a project; retain polling/deadlines even then.

## Recommendation

1. **Every version:** keep the typed run-log contract authoritative; the run dir is v1's transport and the local
   record behind later adapters. Read existing artifacts before spending a model turn. Add question handling
   inside `next`'s poll loop, returning `answer` before ordinary `wait`.
2. **Version one:** question live supervisors through that action; question ended agents through an engine
   resume adapter, always forking the Claude session after exit. Carry decisions into the next handover.
3. **After v1:** messaging earns only an opt-in idle wake-up, sending “check the run dir” with run/question
   identity, never protocol content or replies. The foreground-wait measurement does not justify enabling it.
   Add A2A for an actual remote agent boundary, or MCP for tool access an engine requires. Agent teams stay out.

The original proposed fields follow; the four schemas are now enforced with the additional fields in
[the run-log contract](../BATCH.md#82-events). Every line keeps
`ts`, `event`, `session_id`; its containing directory identifies `run_id`.

| `event` | Required payload fields | Authorized writer |
| --- | --- | --- |
| `question` | `id` (UUID), `to` (`supervisor` or `agent`), `unit` (integer or null; required integer for agent), `text`, `timeout_minutes` (positive integer), `context_id` (program ID) | Program only |
| `answer` | `question_id`, `text`, `via` (`run-dir` or `resume`); for resume also `agent_session_id`, `fork_session_id`, `cost_usd` (incremental number or explicit null if unknown) | Addressed supervisor, or the program's ask adapter on behalf of the ended agent |
| `freeze` | `reason`, `context_id` | Program only |
| `decision` | `text`, `question_id` (UUID or null), `context_id` | Program only |

Under one per-run lock, check the registered program/supervisor session, recipient and unit; resolve an answer
only against `question.id` in that run. Allow at most one open question. Refuse unknown, duplicate, mismatched
or late answers. The deadline is persisted `question.ts + timeout_minutes × 60,000`; expiry at or after that
instant closes it unanswered. Report `question-timeout` to the program and log its resolution as a `decision`
referencing the question. A timeout never authorizes an automatic re-question/reply loop. Transport retries
keep the same identity and deadline. Session IDs are a local cooperative guard, not authentication against a
malicious process with filesystem access; a network adapter must authenticate before invoking the writer.

Answers inherit the question's deadline. Freeze and decision are durable directives, not requests awaiting
replies: do not expire them. Bound each delivery attempt, retain the event on failure, and retry idempotently.
Freeze must log its reason and create `STOP`, stopping at the next unit boundary; replay must repair a crash
between append and file creation. Decision does not silently remove STOP or authorize a new launch.

**Verified names / inferred mapping:** borrow A2A's task, message, context ID and input-required vocabulary,
not its wire format. `context_id` maps to `contextId`; a question is an Orbit task, and each question/answer is a
message with text in a Part. The waiting program lane resembles `INPUT_REQUIRED`
(`TASK_STATE_INPUT_REQUIRED` in v1 JSON).
[Normative A2A schema](https://raw.githubusercontent.com/a2aproject/A2A/v1.0.0/specification/a2a.proto).
Do not equate a question ID with a message ID: a later adapter assigns distinct `messageId` values, persists
Orbit question ID ↔ remote `taskId`, and preserves context across both. A2A task IDs belong to the server, so
the mapping cannot assume it accepts Orbit's UUID. The input-required analogy is local; map remote states
according to which participant actually needs input. Orbit's timeout, writer restrictions, freeze and decision
remain its own rules. [Task lifecycle](https://a2a-protocol.org/v1.0.1/topics/life-of-a-task/).

Implementation update (NF-MV6MG0V3W85G): the run next poll now refreshes backlog dependency facts before deciding
when queued_files are pending. Queue observations enter the log once per supervisor round; a new ejected head
triggers a fresh diff through the runner before any successor hold. The foreground next --wait lifetime is unchanged.
