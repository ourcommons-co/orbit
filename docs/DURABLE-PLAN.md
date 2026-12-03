# Durable live plans

[Documentation index](README.md)

`orbit plan` is the explicit, local contract for one active plan per canonical Git worktree. It works with
Claude, Codex and Mirror, including when native checklist tools are disabled or unavailable. The CLI itself does not
install hooks, enable tools, restore model context or change provider configuration. In Claude Code, the plugin's
[durable-plan hook](#claude-code-adapter) captures successful native task updates and restores the plan at session
boundaries. The [in-tab view](OPS-MENU.md#plan-the-agent-tabs-durable-plan) (`orbit plan view`, `wt plan`) renders it
through the shared observer. Dispatch belongs to the later [initiative components](plans/durable-agent-plans.md).

The authoritative file is private user state:
`~/.local/state/orbit/plans/<sha256-common-git-dir>/<sha256-worktree-root>/record.json`.
Keys hash full canonical paths, including punctuation. Linked worktrees share a repository key and have separate
records. Separate clones are separate repositories. The observer is a disposable projection; deleting/rebuilding
its database cannot delete this record. This version deliberately does not honor `XDG_STATE_HOME` or inherited
`ORBIT_*`/`GIT_*` project identity overrides. Resolve identity from the current Git worktree every time.

## Explicit CLI

Every command supports `--json`. Read commands accept only that flag and optional `--plan <id>`:

```sh
orbit plan show --json
orbit plan history --plan <id> --json
```

Without `--plan`, show/history select the active plan. With it, a retired plan remains readable. JSON show and
mutation output is `{record, plan}` (mutations also return `replayed`); history is `{record, revisions}`.
Human output prints the revision, lifecycle, worktree, goal and steps, including advisory routing state.

All mutations take `--input <file.json|->` and `--expected-revision <n>`. Use `--plan <id>` whenever a ledger
already exists, even when creating after retirement. Input `-` reads bounded JSON from stdin. The first create
uses expected revision `0` without a plan ID. The following example can be run inside a scratch Git worktree:

```sh
orbit plan create --expected-revision 0 --input - --json <<'JSON'
{
  "writer": {"provider": "codex", "session_id": "session-one"},
  "reason": "Start the task's explicit plan",
  "goal": {"text": "Deliver the task", "source": {"kind": "task", "ref": "T-EXAMPLE"}},
  "bindings": [{"kind": "task", "id": "T-EXAMPLE"}],
  "steps": [
    {"id": "implement", "text": "Implement", "status": "in_progress"},
    {"id": "verify", "text": "Verify", "status": "pending", "depends_on": ["implement"]}
  ]
}
JSON
```

Save the returned plan ID and revision. The mutation verbs are:

| Verb | Input besides `writer`, `reason`, optional `event_id` |
|---|---|
| `create` | Required `goal`, `bindings`, `steps`; optional `extensions`, `pr`. Refuses an existing active plan. |
| `update` | Optional `goal`, full live `steps` array, `pr`, `replan: true` ([PlanFence](#planfence)); omitted fields stay unchanged. No extension editing. |
| `attach` | Required `binding: {kind, id}`. Adds that binding and explicitly attaches the supplied writer/session. |
| `retire` | No other fields. Tombstones the plan, even with incomplete steps. |
| `replace` | Same payload as create. Atomically retires the old plan and creates a new identity, using two revisions. |
| `revise` | Required `assignments` array. Appends decisions for the listed live stages only. |
| `receipt` | Required `receipt` object. Appends an immutable execution-reference summary. |

The store has one more operation with no `orbit plan` verb: `status`, with a required `status` object, replaces
`extensions.status` whole (version 1). Only the drain writes it, from a run's state record
([final.json](DRAIN.md#the-state-record)); earlier blocks stay in history.

For example, put a progress payload in `progress.json`, then use
`orbit plan update --plan <id> --expected-revision <n> --input progress.json --json`.
`writer` is always `{provider, session_id}` and `reason` is nonempty text. `create` attaches its writer to its
initial bindings. Other mutations require an attached writer; `attach` is the explicit session handover path.
Attachment is a local state action, not a grant, authentication mechanism or proof of acceptance. A newly
attached task does not inherit another task's stage assignment. The authorized integration must check scope
before attaching or revising an assignment for the new binding.

Native adapters may supply a successful event ID. An exact retry of the same operation, payload, writer,
plan ID and expected revision returns the current snapshot with `replayed: true`, without adding history.
Reusing that event ID with different content or replaying it after retirement is a conflict. This idempotency
is for updates to an existing plan; create/replace retry by rereading the ledger, not by creating again.

Exit status is `0` for success, `2` for invalid/untrusted input or local I/O failure, `3` for stale revision,
writer conflict, uncertain commit, a [fence refusal](#the-append-rule) or a first `replan-required`, `4` for no
active/known plan, and `5` for a `validate` that is blocked. Error messages never echo raw input.
On `3`, reread and reconcile; do not blindly substitute the new revision. An invalid mutation leaves the last
committed bytes unchanged. A directory-sync failure after rename is explicitly uncertain: reread before retry.

## Version 1 schema

The ledger is `{version: 1, identity, revisions: [snapshot, ...]}`. Each revision is a complete immutable snapshot.
Only the last snapshot can be active; if it is retired there is no active plan. Revision numbers increase across
plan lifetimes in the same ledger, preventing retirement/recreation from causing an ABA compare-and-swap match.
`parent_revision` is `revision - 1`, with `0` before the first snapshot. Revisions are never automatically pruned.

| Snapshot field | Contract |
|---|---|
| `version`, `plan_id` | Schema version `1`; new random identity for every create/replace. |
| `identity` | Canonical absolute `repository` (common Git directory), `worktree` root and `git_dir`. Validated against Git registration and linked-worktree backlink. |
| `revision`, `parent_revision` | Store-assigned monotonic ledger revision and preceding revision. |
| `lifecycle` | `active` or `retired`. Only explicit retire/replace changes it. |
| `goal` | `{text, source: {kind, ref}}`; provenance is required, previous goals stay in history. |
| `steps`, `current_step` | Ordered live steps followed by retained tombstones; current is the sole `in_progress` ID or null. |
| `bindings` | Nonempty unique array of `{kind: "task"|"run"|"initiative", id}`. |
| `attachments` | Unique `{writer: {provider, session_id}, binding}` pairs. |
| `extensions` | Optional-at-create object, empty by default; named objects with a positive `version`. |
| `pr`, `branch` | PR text or null; branch at creation (detached HEAD is recorded explicitly). Metadata, not checklist status. |
| `writer`, `created_at`, `updated_at` | Last writer and ISO timestamps. Writer is provenance, not a security credential. |
| `event` | Store-owned `{operation, reason, id, request_hash}`. Hash binds idempotent update retries to the exact request. |
| `derived_from` | Store-owned citation of the plan's inputs ([PlanFence](#planfence)). Absent on records from before it. |

Each step is `{id, text, status, depends_on, native_ids, semantic_revision, requirements_ref}`, with optional
`result` (short text or a `§sha` handle, at most 512 characters) and `external_job_id` (an identifier such as a pull
request or CI run, `pr:12`). Omitting either keeps it, null clears it, and neither is a semantic change. Step IDs may be
supplied explicitly; new steps without IDs receive random IDs. Status is `pending`, `in_progress`, `completed`,
`blocked` or stored `deleted`. Dependencies use IDs and must be acyclic. A native identity is
`{provider, session_id, task_id}`; each native identity belongs to exactly one step, including deleted ones.
The store does not guess from titles or array positions. Adapters without unique stable mappings must withhold
bindings and request explicit reconciliation. New whole-array items without IDs are new steps.

Full-array updates omit deleted steps. The store retains their last data, native mappings and assignment history
as tombstones; deleted IDs cannot be revived. On existing steps, omitted dependency/native/reference fields
are preserved. New native mappings append; they cannot silently move to another step. Reorder and a presentation
rename preserve identity and assignments. To declare a semantic text change, pass `semantic_change: true` on that
step; changing `requirements_ref` or dependencies also increments its semantic revision. Changed goals invalidate
all stage semantic revisions. Callers must classify semantic changes truthfully and identify any dependent stages
whose accepted inputs changed; the store does not infer requirements from prose.

Bounds: 256 total live/deleted steps, 4096 characters per string, 200 characters per identifier, 256 KiB input
and snapshot, 8 MiB ledger, 2048 ledger revisions, 1024 routing decisions and 1024 receipt references per snapshot,
20 levels of nested JSON. IDs use letters, digits and `._:/@+-`; fields are bounded plain text. Control characters
(except newline), ANSI sequences, bidi controls, prototype keys, unsupported core versions, duplicate IDs,
invalid current steps, cycles and unknown core fields are refused. Unknown extension versions remain opaque.

## PlanFence

A plan is computed from other records, so it says which, and a check compares them before anyone acts on it. It
compares lineage, not freshness: a base branch that moved on alone is no mismatch.

### derived_from

Create and replace record the plan's inputs, read from its worktree and the running Orbit, under the writer lock:

| Input | What it cites | Null when |
|---|---|---|
| `task_file_sha` | sha256 of the first `task` binding's file (else the first `initiative`'s) under the project's `backlog.dir`, leaving out the fields its life writes: `status`, `owner`, `stream`, `blocked_reason`, `actuals`, `route` and each criterion's `done` | no such binding or file |
| `deps` | `{id: status}` of that task's `depends_on`; a task with no readable file has status null | no task file |
| `base_sha` | The fork point: `git merge-base origin/<branches.base> HEAD`, or the local base branch without that ref | neither ref exists |
| `kind_template_sha` | sha256 of `templates/kinds/<kind>.md` in the running Orbit | the task has no kind |
| `pack_revision` | sha256 of `packs/implement-<kind>.md` in the running Orbit | no pack for that kind yet |

For `task_file_sha`, when the task exists on disk, has a clean `git status --porcelain` relative to HEAD, and
exists at the fork point (`base_sha`), hash the fork-point content. Committed branch investigation notes, Agent
decision sections and `spec.effects.writes` progress therefore do not invalidate the plan. Uncommitted edits
(staged or unstaged), untracked task files and files absent at the fork point use disk content. A missing disk
file stays missing; Git never resurrects it. Task changes merged from `origin/<base>` advance the fork point and
still invalidate the citation. Dependency status and kind inputs continue to read the worktree.

Every later revision carries the citation unchanged, including those native capture writes, so progress never clears
a mismatch. The plan cites new inputs only on `update` with `"replan": true` or on `replace`: that is the agent saying
it reread them. A null cites nothing and is not compared. A record from before this field keeps none until it is
replaced, and validates as `no-citations`.

### orbit plan validate

```sh
orbit plan validate [--plan <id>] [--check] [--json]
```

Run it before a protected action. It writes no revision and takes no writer, so it moves nobody's compare-and-swap.

| Exit | State | Meaning |
|---|---|---|
| 0 | `current` | Every cited input matches. Clears the mismatch count. |
| 0 | `no-citations` | An older record with no `derived_from`. |
| 3 | `replan-required` | The first mismatch: reread each input it names, then `update` with `"replan": true`. |
| 5 | `blocked` | The second consecutive mismatch for this citation, and every one after it, until a replan or a match. |
| 2, 4 | | Unreadable state or unwritable count, or no active plan (a retired plan included). Neither passes. |

`--json` prints `{plan_id, revision, state, changed, consecutive}`; each `changed` row is `{input, cited, current}`,
with one row per dependency as `deps.<id>`. A cited input that can no longer be read is a change with `current: null`.
The count lives in `fence-state.json` beside the record. It is disposable: losing it costs one more
`replan-required`. `--check` previews the same next state and exit code without writing or clearing the count.
The drain calls `validate --check` before a launch ([its pre-launch protocol](DRAIN.md#the-pre-launch-protocol)),
then calls advancing `validate` only after dispatch finds a worker run. A refused dispatch spends no strike; the
next tick can still launch the first replan continuation. The drain creates the task's plan at dispatch; land adopts it later.

### The append rule

`orbit plan create`, `update` and `replace` refuse with exit 3, leaving the record unchanged, when a revision:

- names a **step id twice** in an update's array (on create or replace it stays the store's `invalid`, exit 2);
- **only appends at the tail**, with the goal and every prior live step byte-identical. An appended plan is a rival
  value for the same key: rewrite the status instead, so that the same revision also changes a prior step;
- leaves **`## Status` or `## Next` in more than one copy** across the goal and the live steps' text (any heading
  level, either case);
- changes a **pinned section silently**: a `## Pinned...` section of the goal or a step, heading through the line before
  the next heading of its level or higher, must stay byte-identical (trailing whitespace aside) or be declared.
  `semantic_change: true` on the step declares a step's, and `"replan": true` declares any, the goal's included.

An update with neither `goal` nor `steps` is not checked, and neither is `replan: true` an exception to the tail rule.
The fence belongs to the CLI, not the store: native capture records what its client already did, so a Claude or Codex
task added at the tail still lands.

## Routing-reference extension v1 (D3)

The [Router baseline](superpowers/specs/2026-11-02-model-routing-design.md#d3-shared-interface-baseline) owns
select/revalidate/revise behavior, implemented over this encoding by [`resolveStage`](ROUTER.md#persisted-assignments-select-revalidate-revise).
A profile's `model` may carry a bracketed context suffix, as Orbit's roster ids do (`claude-opus-5-5[1m]`). This is its persistence encoding, not router activation or selection policy.
Absence of `extensions.routing` is fully supported. Version 1 is
`{version: 1, assignments: [...], receipts: [...]}`; only revise/receipt can append to it. Create accepts unknown
extension versions for preservation but cannot inject version 1 decision history. Unrelated writes preserve
every extension. Unsupported routing versions are preserved and report `unsupported`, never execution eligibility.

Each assignment input contains:

```json
{
  "step_id": "implement",
  "step_revision": 1,
  "binding": {"kind": "task", "id": "T-EXAMPLE"},
  "scope": "task acceptance v1",
  "role": "implementation",
  "requested": {"provider": "codex", "model": "qualified-profile", "effort": "high"},
  "mode": "fixed",
  "operator_lock": true,
  "acceptance_ref": "acceptance:v1",
  "policy_ref": "policy:v1",
  "qualification_ref": "qualification:v1",
  "input_refs": ["requirements:v1"],
  "recovery_refs": [],
  "provenance": {"kind": "operator", "ref": "decision:one"}
}
```

Model names here are fixture labels, not recommendations. Mode is `fixed`, `automatic` or `override`; effort may
be null (unknown). An assignment may also carry `admission`, `qualification_authority` and `qualification_reference`
([what admitted it and on whose authority it is qualified](ROUTER.md#operator-grants)); earlier records have none. The store adds `plan_id`, `plan_revision`, per-step increasing `decision_revision` and the
mutation `reason`. Step and binding must belong to this plan and `step_revision` must match current semantics.
References are opaque bounded text; the store never fetches them or treats them as approval. Materially different
child requirements need their own assignment. The latest decision for a step is its current intent; earlier
decisions remain immutable, as do decisions for unaffected steps.

Execution-reference input is `{attempt_id, dispatch_key, step_id, decision_revision, receipt_ref, actual,
observation}`. `actual` is a separate `{provider, model, effort}` or null; observation is `confirmed`, `unknown`
or `mismatch`. A null actual is always unknown. `receipt_ref` points at the launcher's immutable receipt;
the plan stores no full attempt log. Receipt summaries append once per attempt ID and reference an existing
decision, including an older revision. They cannot overwrite requested intent or previous attempts. This
store does not independently verify claimed observations or prove the linked receipt exists.

Read state is `unassigned`, `unsupported`, `needs_revalidation`, `needs_revision` or `invalidated`.
There is deliberately no `authorized` state. Rename/reorder/progress retain decision revisions; semantic
changes require explicit revision; deletion/retirement invalidate eligibility. New task attachment alone
does not transfer an assignment. Dispatch, restore and checklist progress must not rerun suitability prediction.
Before execution, the caller revalidates scope, accepted inputs/contracts, qualification, capabilities, authority,
grant, availability and native session identity. Unavailability holds visibly or uses an already-authorized
qualified fallback with its own receipt. A stored plan never grants launch, spending, budget renewal or acceptance.

## Claude Code adapter

The Orbit plugin registers `plugin/hooks/durable-plan.mjs` (logic: `lib/durable-plan-claude.mjs`) on SessionStart,
UserPromptSubmit and PostToolUse for `TaskCreate|TaskUpdate`. In a worktree without an active plan it does nothing,
and on a machine without `~/.local/state/orbit/plans/` it stops before running Git. It never blocks a session:
it always exits 0. It never edits provider settings, `CLAUDE_ENV_FILE`, a model or an effort, and it does not run
any text from the plan. A plan is still created explicitly (`orbit plan create`, or by whoever dispatches the task).

**Attachment.** A session gets the plan only when it is attached to it. Attachment is recorded in the plan, through
the store's `attach` operation, and comes from one of three verifiable facts. The first is the same Claude session
(compaction, resume, a later prompt), including a resume in a new Claude process. The second is a `/clear` in the
Claude process an attached session ran in. The third is `ORBIT_PLAN_BINDING=<task|run|initiative>:<id>` in the
environment of a session launched for that work. A Claude writer is `{provider: "claude", session_id: "<session>@<pid>"}`.
A matching folder alone never attaches. A new startup session without a binding gets a short note that a plan
exists, and no steps. A binding naming another task, a plan made on another branch, an unreadable record, and a
session from another process after `/clear` are each withheld. Each shows the operator one `Orbit plan withheld
(<reason>)` line. A retired plan is never restored. A session that received it is told once that it is retired or
replaced.

**Capture.** Only a successful PostToolUse becomes a revision. That means a `TaskCreate` result with a task id, or a
`TaskUpdate` result with `success: true`, from an attached session. Pre-events, `PostToolUseFailure`, denied or
failed results, `TaskCreated` and `TaskCompleted` change nothing. `TaskCompleted` is a veto point, and Orbit does
not use it. The hook records `claude:<tool_use_id>` as the event id, so a replayed event adds nothing, and a late
update for a deleted step is ignored. A new native task becomes a new step with id
`claude-<scope hash>-<task id>`. To track an existing plan step instead, the agent puts `orbit-step:<id>` in the
TaskCreate description. The restore capsule says so. Several step names, an unknown step or an already tracked
step are withheld. A native rename is a presentation change that keeps the step's identity and assignments. Use
`orbit plan update` with `semantic_change` for a real requirement change. A delete leaves a tombstone. An update
for a task with no recorded step is withheld, and so is one that would make two steps current. The agent is told
why, and nothing is guessed from titles. Native ids are scoped to the session, or to the Orbit-pinned task list.
Any other pinned list may be shared with another worktree, so its updates are withheld as a collision.

**Restore.** SessionStart (`startup`, `resume`, `clear`, `compact`) gives an attached session a capsule of at most
1600 bytes. It holds the plan id and revision, worktree, branch, binding, goal, current step, done and remaining
steps, and the record's location. Step text is quoted as data, and a new user request takes precedence. The
session's delivered revision is cached in the plan directory's `claude-delivered/`; losing the cache costs only one
redundant delivery. UserPromptSubmit re-sends the capsule when another writer changed the revision, and is silent
otherwise. The session's own captured updates do not trigger a re-send.

**Routing.** When `extensions.routing` exists, the capsule lists each live step's latest assignment by step id:
requested profile, decision revision, mode, lock and `routingState` (always `needs_revalidation` or
`needs_revision`). The last execution receipt is listed separately as actual. Assignments of deleted steps are
reported as withheld. An unsupported version is reported and preserved. Capture writes only `steps`, so it cannot
reset or move an assignment. No boundary re-selects, revises, renews a grant or applies a setting. The router
revalidates before any execution.

**Task tools and the fallback.** Claude's task tools are off by default for newer models (Opus 4.7, Sonnet 4.6,
Haiku 4.5 and earlier have them). `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` is the operator's per-launch opt-in, and Orbit
never sets it. Claude Code 2.1.309 does not report the model to SessionStart. Without that flag the capability is
then `unknown`, and the capsule names the fallback: record progress with `orbit plan update`. `orbit plan claude-env
[--model <id>] [--json]` prints `export CLAUDE_CODE_TASK_LIST_ID=orbit-plan-<hash>` for the active plan, only when
the tools are on. The list id is derived from the worktree and plan id. Each plan lifetime gets a new list, so a
completed plan's tasks never come back. To opt out, do not create a plan. Removing the plugin's hook entry also
stops capture and restore; the record and CLI keep working.

### Real-client smoke

Run on 2026-11-03 with Claude Code 2.1.309 and `--model opus` (`claude-opus-5-5`) at `--effort low`. It used a
scratch Git repository under `$TMPDIR`, with a project `.claude/settings.json` that registered this hook through a
wrapper. The wrapper logged stdin and set `HOME` to a scratch directory, so no real plan or setting was touched.
Each arm used `--setting-sources project`, empty MCP, `--permission-mode acceptEdits`, the task tools enabled with
the `claude-env` pin, and `--max-budget-usd 0.75`. The plan was created first by a `codex`
writer: `seed` completed, `write` "Write SMOKE-41 into proof.txt" current, bound to `task:T-SMOKE`.

| Arm | Steps | Observed | Cost (client-reported USD) |
|---|---|---|---:|
| 0 | Startup in a scratch folder under `~/.claude` | Write refused by Claude's sensitive-path rule. The model created task 1 for the current step. The hook withheld it as a second current step, and the model reported that message. This arm motivated `orbit-step:<id>` | 0.1281 |
| 1 | Startup with `ORBIT_PLAN_BINDING=task:T-SMOKE`, "continue with the current step" | Attached (revision 2). The model linked its task with `orbit-step:write` (r3), wrote `SMOKE-41`, and completed the task (r4, the step completed) | 0.1176 |
| 2 | `--resume` with no remaining step | Re-attached from a new process (r5). The model reported no current step and created nothing | 0.1373 |
| 3 | A `codex` writer adds current step `rewrite` "Overwrite proof.txt with RESUME-77" (r6), then `--resume` | Re-attached (r7). The model wrote `RESUME-77`, linked task 2 with `orbit-step:rewrite` (r8), and completed it (r9) | 0.2138 |

The total was 0.5968 USD. The payloads matched the fixtures. PostToolUse carried `tool_use_id`, the TaskCreate
result was `{task: {id, subject}}`, and the TaskUpdate result was `{success, taskId, updatedFields, statusChange}`.
SessionStart had no `model` field. Headless mode cannot type `/clear` or `/compact`, so those boundaries rest on
the fixture tests and the research probe (C2–C5). This is one run, not a reliability rate. To repeat it from a dev copy (`$ORBIT` = its root), with a
fresh `$S` from `mktemp -d "$TMPDIR/orbit-plan-smoke-XXXX"`:

```sh
mkdir -p "$S/home" "$S/repo/.claude" && cd "$S/repo" && git init -q && git commit -q --allow-empty -m seed
printf '#!/bin/bash\ntee -a %s/events.jsonl | HOME=%s/home exec node %s/plugin/hooks/durable-plan.mjs\n' "$S" "$S" "$ORBIT" > "$S/hook.sh"
chmod +x "$S/hook.sh"   # register $S/hook.sh in .claude/settings.json: SessionStart, UserPromptSubmit,
                        # PostToolUse matcher TaskCreate|TaskUpdate; plus "enabledPlugins": {}
HOME="$S/home" "$ORBIT/bin/orbit" plan create --expected-revision 0 --input plan.json   # binding task:T-SMOKE
PIN=$(HOME="$S/home" CLAUDE_CODE_ENABLE_TODO_TOOLS=1 "$ORBIT/bin/orbit" plan claude-env --model claude-opus-5-5)
env "${PIN#export }" CLAUDE_CODE_ENABLE_TODO_TOOLS=1 ORBIT_PLAN_BINDING=task:T-SMOKE claude -p \
  "Continue with the current step of the restored Orbit plan, tracking it with your task tools." \
  --setting-sources project --model opus --effort low --permission-mode acceptEdits \
  --allowedTools Read,Write,TaskCreate,TaskUpdate,TaskList,TaskGet --strict-mcp-config \
  --mcp-config '{"mcpServers":{}}' --max-budget-usd 0.75 --output-format json
```

Then change the plan with `orbit plan update` as another writer, repeat with `--resume <session_id>`, and compare
the marker file with `orbit plan history --json`. The JSON result's `total_cost_usd` is the cost evidence.

## Dispatch application

`orbit plan route` applies a stage's recorded assignment to a new dispatch (`lib/durable-plan-dispatch.mjs`,
[EN-MVZ2GQPWX1P7](../backlog/en-mvz2gqpwx1p7.md)):

```sh
orbit plan route --step build --binding initiative:EN-EXAMPLE --input route.json --out decision.json --json
```

The input is `{writer, request, ctx, refs, fallbacks, reason}`: the attached writer, the Router request and the
caller's facts for [`resolveStage`](ROUTER.md#persisted-assignments-select-revalidate-revise).
[`orbit router request`](ROUTER.md#the-route-input) produces it from the project's live sources, naming what it could not
read; its `--dispatch` file carries the writer, refs, fallbacks and reason. Run `orbit plan route` in the plan's worktree,
or pass `--plan`.

An absent route `--input` file exits `2` with `--input: missing file` and the quoted input path on stderr,
empty stdout, no decision output and no durable-plan writes. Existing and dangling symlinks and inputs writable
by group or others remain refused; the owned-file checks and bounded JSON read still apply.

- **Inheritance is explicit.** `--binding` must be one the plan carries, or the stage holds (`scope-unbound`).
  A new task or initiative dispatched under that binding reuses the stage's recorded choice. Unrelated work, with its
  own plan and binding, decides for itself; no machine-wide setting is ever inherited.
- **Reuse never predicts.** A still-eligible recorded choice is revalidated and reused, with nothing written, after a
  new session, clear, compaction or resume. A new choice (no assignment yet), a material change to the step or an
  operator lock appends one decision for that stage with `revise`. Earlier decisions and the other stages stay.
- **Stale writers record nothing.** When another writer moved the plan, the dispatch holds (`plan-stale`, exit 3):
  reread and route again.
- **Unavailable is visible.** A choice that is no longer eligible holds and launches nothing, unless an
  already-authorized recorded fallback is eligible. The fallback runs under its own receipt and never becomes the
  stage's requested intent.
- **The decision file is not a grant.** `--out` writes `{outcome, choice, reasons, plan}`, which the
  [launch sites](ROUTER.md#launch-sites) apply only when the project's `router.mode` and current gate evidence allow.
  Headless dispatch takes it as `--router-decision` (or `ORBIT_ROUTER_DECISION`), BATCH as the run folder's
  `router-decision.json` and an interactive launch through `ORBIT_ROUTER_DECISION`.
- **Requested and actual stay apart.** At completion the headless monitor appends one receipt for the routed stage and
  decision revision, using the same native observation as the launch log. A receipt with `observation: unknown` carries a null actual.

Mirror uses the explicit plan CLI. For a qualified routed Mirror launch, the headless monitor reads the native
inference record for the stage receipt.

## Lifetime and recovery

State directories are owned by the current user and private (0700 from `plans/` down); the ledger is a private
regular file (0600), never a symlink or hardlink. Existing shared HOME ancestors may be 0755 but cannot be
writable by other users. A writer creates `writer.lock/` exclusively, checks plan ID and revision under the lock,
writes and fsyncs a same-directory temporary file, atomically renames it, then fsyncs the directory. Readers see
either complete version. Failed writes before rename retain the previous file. Replacement commits retirement
and new identity together. Local filesystems with atomic rename and directory fsync are required; network
filesystems are not qualified.

An abandoned lock is never stolen on a timeout or reused PID. Inspect `writer.lock/owner.json` and establish
that no writer is alive, preserve the ledger, then explicitly remove only that abandoned lock directory.
Uncommitted `.write-*` files after a killed process can then be removed. Retry only after reading current state.
This recovery is an operator action, not an automatic CLI override. A held lock does not block reads.

For corrupt, oversized, foreign or unsupported records, reads and writes refuse and preserve evidence. Restore
a known-good backup only after stopping writers and retaining the damaged file for inspection; do not edit
individual history rows to manufacture continuity. If no backup exists, explicitly archive the damaged ledger
outside its keyed directory before creating a new plan; new identity does not inherit assignments. At the size
or revision bound, preserve the old ledger and continue in a new worktree. There is no automatic pruning or
silent overwrite. Worktree move/deletion does not migrate or remove history; a new canonical path requires a
new explicitly created plan. Retire before deleting a worktree when possible. No plan is discovered by branch
name alone, and finishing checklist steps does not retire it or accept a task.

## Trust boundary and disabled-provider fallback

This is local user-owned data, not permission to execute its text. Do not store credentials, whole prompts,
transcripts or speculative model reasoning. Use concise goals and references. Symlink paths, foreign Git identity,
untrusted file modes and malformed data are refused, but a malicious process with the same user's filesystem
permissions can tamper with that user's files. Session IDs and writer labels are audit provenance, not an ACL.
Trusted callers still validate external approval, policy and grants; renderers and restore hooks must treat all
text as quoted data and bound their output. No network call occurs, and no provider config is edited.

When capture is disabled, an agent explicitly calls create/show/update/attach/retire with the same schema.
Mirror has this fallback too. `show` does not claim context delivery. Native `/goal`, plan-mode approval and
one-shot `/handoff` remain separate; this command changes none of them. Which boundaries load a handoff and which leave
this plan to be read is in [/handoff's brief](../plugin/commands/handoff.md#which-boundaries-load-it); a handoff's
narrative or old model/effort choice never restores a grant or applies a route. The next `orbit update` makes the CLI
available; to opt out, do not create a plan. No automatic capture or background work starts.

## Codex adapter

Codex support is opt-in and qualified for **codex-cli 0.166.0 and 0.167.0** only (`QUALIFIED_VERSIONS` in
`lib/durable-plan-codex-capability.mjs`). Run
`orbit plan codex-capability --json` in the project. It prints the capability and a proposed
`.codex/hooks.json` fragment for SessionStart, UserPromptSubmit and successful PostToolUse of `update_plan`.
Merge those entries with existing project hooks yourself, keeping other hooks; the command never writes config,
installs hooks, copies credentials or grants trust. Review the generated command normally in Codex. Hook content
changes require another review. Do not use a hook-trust bypass. With no plan the hook exits without discovery.

Native capture additionally needs these operator-selected project settings in `.codex/config.toml`:

```toml
[features]
hooks = true
[tools.update_plan]
enabled = true
```

In 0.166.0 and 0.167.0 `update_plan` was unavailable without the explicit tool opt-in. Orbit never enables it. Discovery runs
`codex --version`, then bounded local app-server `initialize`, `config/read` with layers, and `hooks/list`.
It uses the selected raw layer and origin because that version's typed config response omits `tools.update_plan`.
All three adapter hooks must be enabled, project-sourced and trusted for their current content. Discovery requests
no credential material and makes no RPC writes, model calls or thread creation. Unknown versions, malformed/disabled layers,
missing or untrusted hooks and discovery failures produce the explicit fallback. Qualification describes the
persisted configuration visible to this invocation; per-launch `-c`, profiles and other surface overrides are
not inferred from an event. Put the opt-in in the trusted project layer; runtime-only opt-ins may remain unknown.
This is checklist capability qualification, not qualification or application of a model/effort assignment.

**Attachment and boundaries.** The writer is `{provider:"codex", session_id:"<native-thread-id>"}`.
A same-thread resume, compaction or prompt retains attachment across processes. A fresh thread, including
`/clear` and native plan approval into a new thread, gets no checklist from the working directory or a previous
goal alone. It needs an explicit `orbit plan attach` for authorized work or
`ORBIT_PLAN_BINDING=task:<id>` (also run/initiative) from its authorized launcher. A mismatched task identity or
branch withholds it. This environment value records task identity; it is not dispatch permission. A successful
tool event cannot auto-attach a new thread. SessionStart startup/resume/clear/compact restores the latest attached
revision; UserPromptSubmit restores changed revisions and invalidates a retired/replaced delivery. Unchanged
prompts deliver no context. The bounded capsule is at most 4096 UTF-8 bytes (not a measured token limit), quoting
the current step, done/left steps, binding, plan revision and routing intent. Full history remains in
`orbit plan show --json`. `codex-delivered/` is a disposable delivery/baseline cache; loss requires restoration
before native capture can continue.

**Whole arrays and stable stages.** Only a successful PostToolUse with `tool_name:"update_plan"`,
`tool_response:"Plan updated"` and a tool-use identity captures the complete `tool_input.plan` array.
Pre-events, failures, unknown statuses, malformed/truncated input and disabled/unknown capabilities never replace
a good plan. Replayed event IDs are ignored even after intervening progress. Capture requires the revision last
delivered to this thread to remain current: external plan or qualification changes require restoration and
explicit reconciliation first. Compare-and-swap conflicts are reported; the hook never blindly retries old arrays.

The native schema has no stable step ID field. Prefix each existing step string with
`[orbit-step:<canonical-id>]`, for example `[orbit-step:build] Rename this presentation title`.
The adapter validates each marker against the canonical store before preserving its reference. Rename/reorder
and duplicate titles preserve identity only through those explicit unique IDs, never title matching or array
position. Unmarked entries are new steps with new IDs; omitted old steps become tombstones. Their routing
assignments and receipts stay authoritative history and are visibly withheld, never copied to the new steps.
Duplicate, ambiguous, unknown or deleted markers withhold the entire replacement and name the CLI fallback.
Presentation renames preserve semantics; materially changed requirements use `orbit plan update` with
`semantic_change: true`. The checklist cannot revise routing assignments.

**Authority.** Native `/goal` is user-controlled thread objective, status, budget/accounting and continuation,
separate from the Orbit checklist's attributed goal text. The adapter never creates, resumes, completes or clears
a goal, reads/writes its database, or applies model/effort. Clear followed by no goal remains no goal; restoring a
checklist never renews a budget or continuation. Native plan approval transfers approved prose into a fresh
implementation thread; it does not establish an Orbit attachment, preserve future checklist changes or grant
another launch. Restored routing decision revisions and old execution receipts are intent and history only.
Stale semantics report `needs_revision`; current assignments still report `needs_revalidation`. The router
revalidates scope, qualification, capabilities, authority and availability before execution, including native
session identity and applicable grants. No restore or progress event reruns suitability prediction. A materially
different child needs a separate assignment. Unavailability holds visibly or uses an already-authorized,
qualified fallback with its own receipt; the adapter never launches it.

**Explicit fallback and opt-out.** On unsupported Codex versions/surfaces or Mirror, use
`orbit plan show --json`, explicitly attach only authorized work, and publish progress using `orbit plan update`
with the shown plan ID and expected revision. This preserves the same routing history and authority limits.
Mirror native hook/activity parity is unqualified. To opt out, remove only Orbit's project hook entries or do not
create a plan. No global provider configuration changes ship with `orbit update`.

### Codex qualification evidence

On 2026-11-03, `codex --version` returned `codex-cli 0.166.0`. Actual `codex --help` and
`codex exec --help` exposed `--config <key=value>`, `--ignore-user-config`, `--ephemeral`, `--json` and
the hook-trust bypass option; the adapter never uses that bypass. Sources:
[official hook configuration, trust and payloads](https://learn.chatgpt.com/docs/hooks),
[official configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference), and the pinned
[0.166.0 update_plan handler](https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/core/src/tools/handlers/plan.rs).
The [original interactive probes](research/durable-plan.md#reproduction-harness) establish the
clear/compact/goal observations; subprocess action tests exercise those boundaries against the production adapter.

On 2026-11-10, `codex --version` returned `codex-cli 0.167.0`. The client arm below, re-run unchanged against it,
passed: discovery reported `enabled`, SessionStart delivered INITIAL-41, the actual `update_plan` returned Plan updated
and the production hook committed CLIENT-84 at r3, with zero client-reported tokens, through the same origin-and-layer
path. The live arm was not re-run for 0.167.0: it
measures the model's use of the explicit fallback, not the client.

Two bounded qualifications separate client compatibility from model behavior:

| Arm | Bound and observed outcome | Exact client-reported tokens |
|---|---|---|
| `durable-plan-codex-client.mjs` | Actual installed client, scratch HOME/CODEX_HOME, generated project hooks reviewed through normal supported hash trust; loopback scripted Responses, no credentials or model. Two responses, 30-second process bound. SessionStart delivered INITIAL-41; actual update_plan returned Plan updated; production hook committed CLIENT-84 at r3. | input 0, cached 0, cache-write 0, output 0, reasoning 0 (fixture-client, not a model-cost claim) |
| `durable-plan-codex-live.mjs` | Authenticated gpt-6.1-sol/low, one ephemeral read-only turn, 60-second wall bound, requested final output under 30 words. Explicit fallback supplied the quoted checklist; model returned CURRENT-84 rather than OLD-MARKER. Existing authentication used in place; no credential copying or global config mutation. | input 18,422; cached input 9,088; cache-write input 0; output 62; reasoning output 0 |

Cached input is a subset of input. Neither arm claims an enforced model-token budget. The authenticated arm
initially ended on a harness assertion expecting a plan event: exec JSON exposed none, despite the correct
marker and successful client exit. That assertion was removed; its retained observations qualify the fallback only, not authenticated model-driven hook delivery. The fixture-client arm independently proves actual native
capture and normal hook trust. Clear/manual compact remain subprocess actions plus the original interactive
research, not a new interactive reliability rate. Final cross-component integration belongs to the umbrella.
Both scripts take `--out <new-evidence.json>`; neither is part of CI or run implicitly.
