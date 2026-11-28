# Codex app-server: Morse protocol spike

[Documentation index](../README.md)

Observed on 2026-11-17 with the installed **codex-cli 0.169.0**, macOS 26.6.2 arm64, model
`gpt-6.1-sol`, effort `low`. Research base: `ca79c4b6fdb5e9ab2452a464962fa7de1117150f`.
This records real model turns, not a fixture server or a claim derived from the generated schema. No production
code or capability qualifications were changed. The verdict is about what the protocol can demonstrate; the
operator's version-specific qualification still belongs to the later probe task.

## Method and raw record

Spawn `codex app-server` with piped stdin/stdout and inherited installed authentication/configuration. The
transport was the default stdio transport: one JSON object per line, without a `jsonrpc` member or Content-Length
header. Send `initialize`, await its response, then notify `initialized`. Requests and responses have an `id`;
notifications do not. Request ids are local to a connection/direction: the server's first question had id **0**.
The client must distinguish a server request (`method` plus `id`) from a reply to its own call.

The probe client used a fresh scratch cwd outside any repository, read-only sandbox, approval policy `never`,
a short replacement base instruction, and synthetic questions answered by the client. No approval prompt was
accepted. There were six sequential children and three durable scratch threads. Children shared the same installed
Codex state directory; none was ephemeral.

Precise tally: **eight** accepted turns: six completed, one interrupted, one still pending when the 90-second
observation limit expired and its child was stopped. One additional `turn/start` was rejected before starting.
All six children were explicitly stopped with stdin EOF and SIGTERM and exited with code 0, signal null.
The probe did not spawn shell tools or writer descendants, so it does not prove worktree transfer safety.

[Selected raw exchanges](morse-codex-app-server.jsonl) retain the complete JSON messages for the calls discussed
here, their responses, question/resolution/start/completion notifications, and child exit observations, in received
order. Streaming deltas, account/MCP startup notifications and the model-list exchange are omitted. The note's
blocks copy messages from that record. Only path values are normalized: `<scratch>` is the requested cwd,
`<canonical-scratch>` its macOS canonical spelling, and `<codex-home>` the installed state directory. These are
redaction tokens, not runnable paths. Thread/turn/item ids, texts, nulls, timestamps and other fields are unchanged.
`direction:lifecycle` records the probe's child exit callback, not an app-server notification. The record is a
selected transcript, not a full stdout capture; an omitted notification cannot prove its absence.

For schema cross-checks the installed binary also accepted `codex app-server generate-json-schema --experimental
--out <directory>` (replace the directory placeholder) and `codex features list`. The latter reported
`default_mode_request_user_input` as under development and false. Schema inspection alone is not runtime evidence.
Design map: not applicable; this note reports protocol observations rather than a design-map rationale.

## Handshake, model and effort at thread start

The initial handshake had no experimental capability:

```jsonl
{"id":1,"method":"initialize","params":{"clientInfo":{"name":"orbit_morse_spike","title":"Orbit Morse protocol spike","version":"0.1.0"}}}
{"id":1,"result":{"userAgent":"orbit_morse_spike/0.169.0 (Mac OS 26.6.2; arm64) ghostty/1.4.0 (orbit_morse_spike; 0.1.0)","codexHome":"<codex-home>","platformFamily":"unix","platformOs":"macos"}}
{"method":"initialized","params":{}}
```

Set the model with `thread/start.model` and the effort through
`thread/start.config.model_reasoning_effort`, not a top-level `effort` property. This successful request used
the same `serviceName` as Orbit's existing client. The complete response in connection 1, id 3 of the raw record
returned `model:"gpt-6.1-sol"` and `reasoningEffort:"low"`, a non-ephemeral thread, and its persisted rollout path.
The probe's first real turn then completed. The installed generated `TurnStartParams` separately names `effort`
as a turn override; that override was not exercised here. `collaborationMode.settings.reasoning_effort` below
is yet another spelling, used only for the Plan-mode probe.

```jsonl
{"id":3,"method":"thread/start","params":{"cwd":"<scratch>","model":"gpt-6.1-sol","config":{"model_reasoning_effort":"low"},"approvalPolicy":"never","sandbox":"read-only","serviceName":"orbit_morse","baseInstructions":"You are running a bounded protocol experiment. Follow the user instructions exactly. Do not access files or network, call shell tools, or change anything. Questions have synthetic answers supplied by the test client.","developerInstructions":"Use request_user_input when explicitly asked. This experiment is authorized; the client will immediately answer synthetic questions."}}
{"id":3,"result":{"thread":{"id":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","environments":[{"environmentId":"local","cwd":"<scratch>","runtimeWorkspaceRoots":["<scratch>"]}],"extra":null,"sessionId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","forkedFromId":null,"attachedToThreadId":null,"parentThreadId":null,"preview":"","ephemeral":false,"section":null,"sectionEnteredAt":null,"projectId":null,"historyMode":"paginated","modelProvider":"openai","model":"gpt-6.1-sol","reasoningEffort":"low","createdAt":1794892547,"updatedAt":1794892547,"recencyAt":1794892547,"status":{"type":"idle"},"path":"<codex-home>/sessions/2026/11/17/rollout-2026-11-17T16-15-47-01a1e7ee-c46c-7962-96ae-5c27ea3cd742.jsonl","cwd":"<scratch>","cliVersion":"0.169.0","originator":"orbit_morse_spike","source":"vscode","canAcceptDirectInput":true,"threadSource":null,"agentNickname":null,"agentRole":null,"gitInfo":null,"name":null,"daybreakEnabled":null,"turns":[]},"model":"gpt-6.1-sol","modelProvider":"openai","serviceTier":null,"disabledPluginIds":[],"cwd":"<scratch>","runtimeWorkspaceRoots":["<scratch>"],"instructionSources":[],"approvalPolicy":"never","approvalsReviewer":"user","sandbox":{"type":"readOnly","networkAccess":false},"activePermissionProfile":null,"reasoningEffort":"low","multiAgentMode":"explicitRequestOnly"}}
```

At the research base, `lib/morse/codex-client.mjs` takes `model` but has no effort parameter or config mapping.
The proposed launch task must add that mapping before it can promise the Router's effort is applied.

## User-input capture and accepted answer

### Default mode without an opt-in: no question request

The baseline `turn/start` explicitly asked the model to call `request_user_input`. Stderr reported
`ERROR codex_core::tools::router: error=request_user_input is unavailable in Default mode`.
The turn completed with `PARSER=unavailable`; no question arrived. The raw call and completion were:

```jsonl
{"id":4,"method":"turn/start","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","input":[{"type":"text","text":"Call request_user_input with one question: id parser, header Parser, question Which parser?, and options yaml (Use YAML) and json (Use JSON). Wait for the answer, then reply exactly PARSER=<answer>. This is a protocol probe with a synthetic client answer, so you must use the tool rather than ask in prose."}]}}
{"method":"turn/completed","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turn":{"id":"01a1e7ee-f331-78e2-97b0-db0eb38a1d1f","rootTurnId":"01a1e7ee-f331-78e2-97b0-db0eb38a1d1f","items":[{"type":"agentMessage","moderation":null,"id":"msg_038a10fc3259cadf016afbe315f4b087d0a4d54c2990d8f232","text":"PARSER=unavailable","phase":"final_answer","memoryCitation":null,"delivery":null,"questions":null,"startedAtMs":1794892566008,"completedAtMs":1794892566070}],"itemsView":"summary","status":"completed","error":null,"startedAt":1794892559,"completedAt":1794892566,"durationMs":6910}},"emittedAtMs":1794892566087}
```

Thus the current client's startup sequence alone cannot demonstrate capture/answer for an execution worker.
A prompt asking harder for the tool is insufficient.

### Plan mode: blocking question, envelope accepted

Connection 2 tried `turn/start.collaborationMode` without the experimental handshake and received:

```jsonl
{"id":4,"method":"turn/start","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","input":[{"type":"text","text":"Call request_user_input: id parser, header Parser, question Which parser?, options yaml (Use YAML) and json (Use JSON). After the tool response reply exactly PARSER=<answer>."}],"collaborationMode":{"mode":"plan","settings":{"model":"gpt-6.1-sol","reasoning_effort":"low","developer_instructions":null}}}}
{"error":{"code":-32600,"message":"turn/start.collaborationMode requires experimentalApi capability"},"id":4}
```

Connection 3 opted in, resumed the same persisted thread, and selected Plan mode on the next turn:

```jsonl
{"id":1,"method":"initialize","params":{"clientInfo":{"name":"orbit_morse_spike","title":"Orbit Morse protocol spike","version":"0.1.0"},"capabilities":{"experimentalApi":true}}}
{"id":3,"method":"turn/start","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","input":[{"type":"text","text":"Call request_user_input: id parser, header Parser, question Which parser?, options yaml (Use YAML) and json (Use JSON). After the tool response reply exactly PARSER=<answer>."}],"collaborationMode":{"mode":"plan","settings":{"model":"gpt-6.1-sol","reasoning_effort":"low","developer_instructions":null}}}}
{"method":"item/tool/requestUserInput","id":0,"params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turnId":"01a1e7ef-c266-7992-9a3d-acd7e3017ce4","itemId":"call_14bb84ca70eb41dbbfa0bb842719012e","questions":[{"id":"parser","header":"Parser","question":"Which parser?","isOther":true,"isSecret":false,"options":[{"label":"yaml","description":"Use YAML"},{"label":"json","description":"Use JSON"}]}],"isBlocking":true,"autoResolutionMs":null}}
{"id":0,"result":{"answers":{"parser":{"answers":["json"]}}}}
{"method":"serverRequest/resolved","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","requestId":0},"emittedAtMs":1794892616874}
{"method":"turn/completed","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turn":{"id":"01a1e7ef-c266-7992-9a3d-acd7e3017ce4","rootTurnId":"01a1e7ef-c266-7992-9a3d-acd7e3017ce4","items":[{"type":"agentMessage","moderation":null,"id":"msg_039fd82fc655b24d016afbe34b3ca887d08ce917f75ae053a4","text":"PARSER=json","phase":"final_answer","memoryCitation":null,"delivery":null,"questions":null,"startedAtMs":1794892619294,"completedAtMs":1794892619403}],"itemsView":"summary","status":"completed","error":null,"startedAt":1794892612,"completedAt":1794892619,"durationMs":7197}},"emittedAtMs":1794892619421}
```

The observed method is `item/tool/requestUserInput` (the bridge also accepts the unobserved alias
`tool/requestUserInput`). Correlate `threadId`, `turnId`, `itemId` and request `id`; answer keys are question
ids, not question text. The accepted result is exactly `{answers:{parser:{answers:["json"]}}}`, without an
extra result wrapper inside it. The enclosing response copies the server request id. The bridge's guessed shape
in `lib/morse/codex.mjs` is correct for this observation. Resolution followed the reply, and the completed
assistant message `PARSER=json` proves consumption beyond transport acceptance. No malformed envelope,
multi-select, multiple questions, secret answer or free-text answer was tested.

### Default mode with a thread-scoped feature: answer also accepted

A new thread in connection 5 used the nonexperimental handshake and this thread config. This did not change the
installed config file or switch collaboration modes. Its request reported **isBlocking:false**, while the Plan
request above reported true. An immediate synthetic answer was consumed:

```jsonl
{"id":2,"method":"thread/start","params":{"cwd":"<scratch>","model":"gpt-6.1-sol","config":{"model_reasoning_effort":"low","features.default_mode_request_user_input":true},"approvalPolicy":"never","sandbox":"read-only","baseInstructions":"You are running a bounded protocol experiment. Follow user instructions exactly. Do not access files, network or shell tools. Questions have synthetic answers supplied immediately by the client."}}
{"method":"item/tool/requestUserInput","id":0,"params":{"threadId":"01a1e7f0-4eed-73b1-a0d8-95f2058b1876","turnId":"01a1e7f0-6b18-7892-89b3-5826f9caffeb","itemId":"call_a140c9bf025646c28f548b331d6a3c15","questions":[{"id":"parser","header":"Parser","question":"Which parser?","isOther":true,"isSecret":false,"options":[{"label":"yaml","description":"Use YAML"},{"label":"json","description":"Use JSON"}]}],"isBlocking":false,"autoResolutionMs":null}}
{"id":0,"result":{"answers":{"parser":{"answers":["yaml"]}}}}
{"method":"serverRequest/resolved","params":{"threadId":"01a1e7f0-4eed-73b1-a0d8-95f2058b1876","requestId":0},"emittedAtMs":1794892659721}
{"method":"turn/completed","params":{"threadId":"01a1e7f0-4eed-73b1-a0d8-95f2058b1876","turn":{"id":"01a1e7f0-6b18-7892-89b3-5826f9caffeb","rootTurnId":"01a1e7f0-6b18-7892-89b3-5826f9caffeb","items":[{"type":"agentMessage","moderation":null,"id":"msg_0367a6842535a4f9016afbe37569c887d08afb70a1d5f4cf0b","text":"DEFAULT_PARSER=yaml","phase":"final_answer","memoryCitation":null,"delivery":null,"questions":null,"startedAtMs":1794892661476,"completedAtMs":1794892661542}],"itemsView":"summary","status":"completed","error":null,"startedAt":1794892655,"completedAt":1794892661,"durationMs":6193}},"emittedAtMs":1794892661661}
```

Connection 6 repeated that config but deliberately withheld an answer, even asking the model to finish without
waiting. A question with `isBlocking:false, autoResolutionMs:null` arrived, but no `turn/completed` arrived
within the probe's **90-second** wait. The client then closed the child. This is a bounded observation, not proof
of an unlimited wait or automatic expiry. Do not interpret `isBlocking:false` as a promise the turn will finish
unanswered, or as permission to answer after the server has cleared a request. The raw record includes that
connection's request and eventual child exit; it contains no synthetic timeout notification from the server.

## Interrupt: request cleared, turn ended, process stayed alive

In connection 3 a second Plan-mode question was deliberately left unanswered. The client interrupted that exact
turn. In the recorded receive order, the empty RPC response preceded turn completion, then request resolution:

```jsonl
{"method":"item/tool/requestUserInput","id":1,"params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turnId":"01a1e7ef-e610-7b11-8fcd-b5423e51eba4","itemId":"call_77e6c3df9f1c4518878a1adbdf2da9b9","questions":[{"id":"stop_probe","header":"Pause","question":"Which colour?","isOther":true,"isSecret":false,"options":[{"label":"blue","description":"Use blue"},{"label":"green","description":"Use green"}]}],"isBlocking":true,"autoResolutionMs":null}}
{"id":6,"method":"turn/interrupt","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turnId":"01a1e7ef-e610-7b11-8fcd-b5423e51eba4"}}
{"id":6,"result":{}}
{"method":"turn/completed","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turn":{"id":"01a1e7ef-e610-7b11-8fcd-b5423e51eba4","rootTurnId":"01a1e7ef-e610-7b11-8fcd-b5423e51eba4","items":[],"itemsView":"notLoaded","status":"interrupted","error":null,"startedAt":1794892621,"completedAt":1794892624,"durationMs":2675}},"emittedAtMs":1794892624011}
{"method":"serverRequest/resolved","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","requestId":1},"emittedAtMs":1794892624011}
```

The matching `turn/completed` has `status:"interrupted"`, `error:null` and empty items. The turn really ended;
`turn/interrupt` is not a suspension that later continues that turn. Resolution here is cancellation evidence,
not evidence an answer was applied. The child still had null exitCode/signalCode after completion. It exited only
when the probe explicitly closed stdin and sent SIGTERM (connection 3's lifecycle record). The launcher must
observe matching completion, stop/reap the child and check other cwd holders before releasing any worktree.
Only the pending-question case was exercised, not interrupting a shell command, descendant writers or a hung child.

## Resume after exit, second turn, injected notice and wake

After connection 1's completed turn, its child was explicitly stopped and exited code 0. A fresh child with the
same installed state directory initialized and accepted `thread/resume` by the original thread id. Its complete
response retained that id, the original completed turn, model and low effort:

```jsonl
{"id":2,"method":"thread/resume","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742"}}
{"id":2,"result":{"thread":{"id":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","environments":[{"environmentId":"local","cwd":"<scratch>","runtimeWorkspaceRoots":["<scratch>"]}],"extra":null,"sessionId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","forkedFromId":null,"attachedToThreadId":null,"parentThreadId":null,"preview":"Call request_user_input with one question: id parser, header Parser, question Which parser?, and options yaml (Use YAML) and json (Use JSON). Wait for the answer, then reply exactly PARSER=<answer>. This is a protocol probe with a synthetic client answer, so you must use the tool rather than ask in prose.","ephemeral":false,"section":null,"sectionEnteredAt":null,"projectId":null,"historyMode":"paginated","modelProvider":"openai","model":"gpt-6.1-sol","reasoningEffort":"low","createdAt":1794892547,"updatedAt":1794892566,"recencyAt":1794892559,"status":{"type":"idle"},"path":"<codex-home>/sessions/2026/11/17/rollout-2026-11-17T16-15-47-01a1e7ee-c46c-7962-96ae-5c27ea3cd742.jsonl","cwd":"<canonical-scratch>","cliVersion":"0.169.0","originator":"orbit_morse_spike","source":"vscode","canAcceptDirectInput":true,"threadSource":null,"agentNickname":null,"agentRole":null,"gitInfo":null,"name":null,"daybreakEnabled":null,"turns":[{"id":"01a1e7ee-f331-78e2-97b0-db0eb38a1d1f","rootTurnId":"01a1e7ee-f331-78e2-97b0-db0eb38a1d1f","items":[{"type":"userMessage","id":"01a1e7ee-f578-7dc1-8d62-3769b1ea3d76","clientId":null,"content":[{"type":"text","text":"Call request_user_input with one question: id parser, header Parser, question Which parser?, and options yaml (Use YAML) and json (Use JSON). Wait for the answer, then reply exactly PARSER=<answer>. This is a protocol probe with a synthetic client answer, so you must use the tool rather than ask in prose.","text_elements":[]}],"startedAtMs":1794892559737,"completedAtMs":1794892559737},{"type":"reasoning","id":"rs_038a10fc3259cadf016afbe315f4b887d094ef88d8270e5780","summary":[],"content":[],"startedAtMs":1794892565976,"completedAtMs":1794892565977},{"type":"agentMessage","moderation":null,"id":"msg_038a10fc3259cadf016afbe315f4b087d0a4d54c2990d8f232","text":"PARSER=unavailable","phase":"final_answer","memoryCitation":null,"delivery":null,"questions":null,"startedAtMs":1794892566008,"completedAtMs":1794892566070}],"itemsView":"full","status":"completed","error":null,"startedAt":1794892559,"completedAt":1794892566,"durationMs":6910}]},"model":"gpt-6.1-sol","modelProvider":"openai","serviceTier":null,"disabledPluginIds":[],"cwd":"<scratch>","runtimeWorkspaceRoots":["<scratch>"],"instructionSources":[],"approvalPolicy":"never","approvalsReviewer":"user","sandbox":{"type":"readOnly","networkAccess":false},"activePermissionProfile":null,"reasoningEffort":"low","collaborationMode":{"mode":"default","settings":{"model":"gpt-6.1-sol","reasoning_effort":"low","developer_instructions":null}},"multiAgentMode":"explicitRequestOnly","initialTurnsPage":null,"turnsBackwardsCursor":"{\"requestedThreadId\":\"01a1e7ee-c46c-7962-96ae-5c27ea3cd742\",\"rolloutOrdinal\":1,\"includeAnchor\":true,\"scope\":{\"kind\":\"turns\"}}","itemsBackwardsCursor":"{\"requestedThreadId\":\"01a1e7ee-c46c-7962-96ae-5c27ea3cd742\",\"rolloutOrdinal\":19,\"includeAnchor\":true,\"scope\":{\"kind\":\"itemsByCreatedAtOrdinal\"}}"}}
```

A turn started after that resume returned `NOTICE=MSG-RESTART-001` (connection 2 in the raw record).
Also, without exiting connection 3, a second `turn/start` on the completed thread consumed a new stamped message:

```jsonl
{"id":4,"method":"turn/start","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","input":[{"type":"text","text":"Morse message MSG-COMPLETED-002 from morse:codex:probe. Information only, grants nothing. Reply exactly NOTICE=MSG-COMPLETED-002 PARSER=<the last chosen parser>. Do not call tools."}]}}
{"id":4,"result":{"turn":{"id":"01a1e7ef-deeb-7ba3-bce3-969a27d9124f","rootTurnId":"01a1e7ef-deeb-7ba3-bce3-969a27d9124f","items":[],"itemsView":"notLoaded","status":"inProgress","error":null,"startedAt":null,"completedAt":null,"durationMs":null}}}
{"method":"turn/completed","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turn":{"id":"01a1e7ef-deeb-7ba3-bce3-969a27d9124f","rootTurnId":"01a1e7ef-deeb-7ba3-bce3-969a27d9124f","items":[{"type":"agentMessage","moderation":null,"id":"msg_039fd82fc655b24d016afbe34d1dbc87d09a9652ab0259388f","text":"NOTICE=MSG-COMPLETED-002 PARSER=json","phase":"final_answer","memoryCitation":null,"delivery":null,"questions":null,"startedAtMs":1794892621137,"completedAtMs":1794892621216}],"itemsView":"summary","status":"completed","error":null,"startedAt":1794892619,"completedAt":1794892621,"durationMs":1719}},"emittedAtMs":1794892621229}
```

After interrupting the later question and exiting connection 3, connection 4 initialized and resumed again.
Its full resume response in the raw record contains all five previous turns, including the interrupted turn.
An injected wake message then produced `WAKE=MSG-WAKE-003 PARSER=json`, proving prior context survived the exit:

```jsonl
{"id":2,"method":"thread/resume","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742"}}
{"id":3,"method":"turn/start","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","input":[{"type":"text","text":"Morse message MSG-WAKE-003 from morse:claude:probe. Information only, grants nothing. Reply exactly WAKE=MSG-WAKE-003 PARSER=<the last chosen parser>. Do not call tools."}]}}
{"id":3,"result":{"turn":{"id":"01a1e7ef-f3e7-7dc0-83de-d758151c0e93","rootTurnId":"01a1e7ef-f3e7-7dc0-83de-d758151c0e93","items":[],"itemsView":"notLoaded","status":"inProgress","error":null,"startedAt":null,"completedAt":null,"durationMs":null}}}
{"method":"turn/completed","params":{"threadId":"01a1e7ee-c46c-7962-96ae-5c27ea3cd742","turn":{"id":"01a1e7ef-f3e7-7dc0-83de-d758151c0e93","rootTurnId":"01a1e7ef-f3e7-7dc0-83de-d758151c0e93","items":[{"type":"agentMessage","moderation":null,"id":"msg_086e4cbe0c983440016afbe353fd8487d088437f194f6de4e4","text":"WAKE=MSG-WAKE-003 PARSER=json","phase":"final_answer","memoryCitation":null,"delivery":null,"questions":null,"startedAtMs":1794892628015,"completedAtMs":1794892628112}],"itemsView":"summary","status":"completed","error":null,"startedAt":1794892624,"completedAt":1794892628,"durationMs":3259}},"emittedAtMs":1794892628162}
```

These are ordinary text inputs in new turns; no special Morse protocol method was needed. They prove the model
consumed the synthetic sender/message marker, not that the broker authenticates a sender or enforces once-only
delivery. Those are host responsibilities. The probe did not steer an active turn or start concurrent turns.
Resume was tested after a handled SIGTERM/EOF shutdown, not SIGKILL, state loss, another account or another cwd.

At the research base, `runManagedTurn` closes stdin and kills its child at `turn/completed`; it has no
`thread/resume` path. Therefore an idle-session notice or wake needs a retained connection or a replacement child
that initializes, resumes the recorded thread id, then starts the message turn. A fresh thread is not a resume.

## Dependent work and checks

The **proposed** launch mode in [EN-MWK1WJIIDJXP](../../backlog/en-mwk1wjiidjxp.md) now requires the observed model/
effort mapping and a scoped Default-mode input feature with a version/configuration qualification and CLI fallback.
It must not substitute Plan mode for a worker implementing a task. The **proposed** messaging/transfer work in
[EN-MWK1WJSTM602](../../backlog/en-mwk1wjstm602.md) now preserves the thread across completion/restart, serializes
message turns, distinguishes delivered from applied, and explicitly reaps the interrupted child before writer checks.
The later qualification probes should reproduce the successful and stale/cancelled paths in this record; this
research did not mutate their qualification store, operator grants, stages or installed checkout.

`tests/morse-codex.test.mjs` replays the observed blocking and Default-mode questions through the real bridge,
checks its answer against each recorded accepted response, and checks that the interrupted request goes stale
without a reply. `tests/operator-docs.test.mjs` pins the note's observed results to the raw record. These are
offline regression checks of recorded evidence; they do not rerun the installed model or replace PR review of
this note's substance. Operator help is unchanged; this introduces no Orbit command.

## Verdict

Labels are protocol feasibility on **0.169.0 under the configurations above**, relative to the existing managed
client at the research base. “Provable with a change” means the raw protocol worked but the current Orbit path
needs implementation work. None grants a capability qualification or proves a transfer safe.

| Capability | Verdict | Evidence and required change |
| --- | --- | --- |
| capture | provable with a change | Real correlated question arrived in Plan mode and feature-enabled Default mode. Default startup without the feature cannot ask; the launch task must opt into and qualify that scoped configuration. |
| answer | provable with a change | Existing envelope is provable unchanged: resolution plus PARSER=json / DEFAULT_PARSER=yaml. Reachable execution-mode capture, version gating and cancellation handling are still required around it. |
| pause | provable with a change | Interrupt returned {}, cleared the question and ended the matching turn as interrupted. The launcher must stop/reap the still-live child and prove no writers before releasing ownership; those writer checks were not demonstrated here. |
| notice | provable with a change | A new turn on a completed thread quoted MSG-COMPLETED-002. The one-turn wrapper currently exits at completion; retain or resume the thread and track delivery. |
| wake | provable with a change | Fresh child resumed the persisted thread and quoted MSG-WAKE-003 with PARSER=json. Add resume-by-id and incarnation/ownership checks; restart after a hard crash remains not provable from this run. |
