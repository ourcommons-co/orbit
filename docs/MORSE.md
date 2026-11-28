# Morse: the project coordinator

[Documentation index](README.md)

Morse is one project's coordinator, named for the telegraph's Samuel Morse. Enrolled workers (Claude Code, Codex,
Mirror) send it their questions and messages. Morse answers what the operator's grant delegates, hands everything else to
the operator in FOR YOU, and, at later stages, launches eligible backlog work and coordinates worktree handovers. Morse
proposes; host code decides whether a proposal may apply. It never approves a permission prompt and never changes a
repository rule.

Code: `lib/morse/`, `ops/morse.mjs` (`orbit morse`), its panel (`ops/morse_panel.mjs`, `ops/morse_home.mjs`,
`ops/morse_terminal.mjs`), the Ops row (`ops/morse_row.mjs`), `plugin/hooks/morse.mjs`. Tests: `tests/morse-*.test.mjs`;
`tests/morse-doc.test.mjs` holds this page's stage, cost and capability tables to the code.

## Turning it on

Open **MORSE** in Ops, or run `orbit morse` in a terminal. Opening the panel reads records; it neither starts
inference nor submits an answer. Choose **Start Morse for this project** to review and save the local settings
and project-lead grant, then start a background host. The default is **Suggestions only**: 20 shared reasoning
turns/hour, with a $10/day provider estimate limit. An existing grant and its limits are preserved. A revoked
or expired grant needs explicit replacement through `orbit morse grant project-lead`; retry never renews it.
Closing the panel leaves the host running. **Stop Morse** fences the host and preserves workers and records.

Setup writes local journal records, never tracked configuration. Repository `morse.enabled: false` disables
activation; an explicit repository `morse.stage` is the maximum local stage. Settings can choose a lower stage;
a change takes effect when the host restarts. Existing projects with `morse.enabled: true` continue to enroll
sessions. Sessions already open before activation need a new start to enroll.

Choose the worker harness for this project on this machine with `orbit morse start --provider codex` or
`orbit morse start --provider claude`. Morse remembers that choice across starts, including starts from the panel.
Until you save a choice, Morse uses the project's `morse.provider` setting, falling back to `claude`.
To switch a running host, run `orbit morse stop`, then `orbit morse start --provider <provider>`.

```bash
orbit morse                         # operator panel: questions, conversation, activity, sessions, settings
orbit morse start                   # save default local setup if absent; start or attach to a host
orbit morse status                  # readable process health and waiting questions
orbit morse status --json           # existing automation contract
orbit morse status --details        # protocol identifiers, revisions and delivery fields
orbit morse grant project-lead --exclude T-EXAMPLE --workers 2
orbit morse run                     # foreground host; immediate startup acknowledgment, then readable activity
orbit morse run --once --json       # one tick, existing JSON contract
orbit morse stop                    # stop only the verified host; workers remain
```

In a project with Morse enabled (`morse.enabled`, or the local setup Start Morse saves), `orbit status` prints a
`morse:` line, and `orbit status --json` the same under `morse`: whether the host is live (`hostLive`, below), the
stage it runs at (the configured stage when it is not running), the grant's revision and expiry or what is wrong with
it, how many questions wait and how many of those are the operator's, and each documented capability the stage needs
(`answer` from the answer stage on, `pause` too at transfer) that has no probe for the installed client's version, with
the probe to run. An unreadable journal reads `unavailable`, never a stopped host. A project without Morse gets no line.

For each registered project with Morse enabled, `orbit update --check` names the running host by generation and pid,
even if its last heartbeat is old or it has never recorded one. When an update moves Orbit's checkout, a host started
before the update still runs the old code. The warning tells the operator to run `orbit morse stop`, then
`orbit morse start`. Only hosts started from the version that introduces `host-exit.json` onward can leave the exit
note described in "Broker and state".

Qualifications hold for one client version ("Harness capabilities"), so a Claude or Codex self-update can turn
answering, pause and transfers off. The update names each lapsed qualification and the probe that qualifies it again.
Restarting the host and running probes are operator actions. The warnings leave the update's exit code unchanged.

The panel distinguishes Starting, Running, Stopped, Unresponsive and Status unavailable using PID plus process
birth identity and a separate atomic progress file. It never kills an unrelated reused PID. An unverified legacy
foreground host must be stopped in its own terminal. Failed startup preserves setup; inspect the reported
`host.log` and retry. Permission enforcement still depends on the operator terminal and existing repository rules.

### Stages

Each stage includes the ones before it, and needs what the stages before it need (Settings, or `orbit morse run
--stage` within repository policy).

On `schedule` and `transfer`, the operator's `--stage` overrides the saved local stage for one command.
It never raises the stage above the repository's `morse.stage`. Morse refuses a higher value and names the ceiling.

| Stage | Morse does | Needs before it is switched on |
| --- | --- | --- |
| `observe` (default) | Records every question, triages it, and shows its recommendation in FOR YOU. It applies nothing. | A live grant (Start Morse saves the default project-lead grant). No probe. |
| `answer` | Also decides the clarifications and implementation decisions the grant delegates, and delivers the answer. | The grant's `answer-clarification` and `answer-decision` (the project-lead grant has both). Each session's client version, recorded at enrollment, with `answer` probed for that version where it is documented: `orbit morse probe claude answer` for an interactive Claude session, `orbit morse probe codex answer` under `morse.codex: app-server`. `orbit morse ask` needs no probe. |
| `coordinate` | Also launches eligible tasks under the grant, one launch per tick of the running host (or `orbit morse schedule`), through the shared admission. | The grant's `launch` (the project-lead grant has it) and its `workers`, capped by the drain grant's ("Launches"). |
| `transfer` | Also hands worktrees between sessions whose harnesses can prove their writers stopped. | A grant made with `--transfer`, `pause` probed for each predecessor's client version (`orbit morse probe claude pause`, `orbit morse probe codex pause`), a passing `orbit morse probe transfer`, and `morse.stage: transfer` where the repository caps the stage ("Switching transfers on, and back off"). |

The observe stage is not free. For each question the grant would let Morse take and no rule settles (an earlier
applied answer on the same task, or a current suggestion), the host runs a paid reasoning turn: one isolated
`claude -p` call on `morse.model` (default `claude-opus-5-5`), bounded at 5 minutes ("Reasoning"). The defaults
bound how many: one turn per tick of the host (every 30 seconds), 2 attempts per question, 20 reasoning turns an hour
and $10 a day of provider estimates, shared with conversation and reviews. `orbit morse grant project-lead` sets only
`--workers`; the reasoning limits are the grant's defaults. Stop Morse ends the turns.

Stopping Morse (`orbit morse stop`) ends new decisions and launches, keeps the journal, and returns every waiting
question to the operator. It kills no worker, unlocks no worktree and deletes nothing.
A stop also cancels an owned host still starting: its launch key is revoked before the journal stop, and
registration rechecks that key under the journal lock. Even a host paused after its initial ownership check
cannot register or tick after the stop returns. Only the launch with a matching process birth identity is
signalled; a later explicit start can launch a replacement.
The stopped host finishes its current tick before it exits. Running `orbit morse start`
straight after a stop waits for the stopped host to exit, then starts a new one. If the host is still exiting after
15 seconds, the command names its pid and tells you to start again once it has exited. A reasoning turn can take up
to five minutes. The host records the same stop
however it ends: Ctrl-C, a kill, a closed terminal (SIGHUP) or an error; `--once` records it after its tick and leaves
the waiting questions for the next run. A host that ends without recording it (killed outright, or the machine slept
through it) is still not trusted: the host writes a heartbeat to the journal each tick, and every reader (the Claude
hook, `orbit morse status`, FOR YOU) takes Morse as running only while the journal says so, its process is alive and its
heartbeat is younger than two intervals and a reasoning turn (`hostLive` in `lib/morse/host.mjs`).

## Sessions

A session Morse can hear from is **enrolled**: it has an address, `morse:<provider>:<native id>`, and a credential for
its current **incarnation**. Each enrollment is a new incarnation and retires the earlier one, so a restarted process
that reuses an id holds no authority until it enrolls again. Task, run, worktree and terminal are separate fields of the
session's record (`SessionRef`); a tab or a pid is never an address.

The dispatch monitor retires its Claude or Codex incarnation when the provider exits, on success, failure or signal.
Interactive Claude uses its enrolled credential to retire on SessionEnd. Opening the panel or console sweeps for
missed ends and refreshes decisions affected by expired guidance before drawing. The console repeats the check
when its terminal reports regaining focus. The session list shows which processes the last check could verify.
Status, HOME and the Ops preview show the recorded enrollment count. To run the same session sweep manually,
use `orbit morse sessions --prune` from an operator terminal. It prints each retirement and its reason. It checks the worktree and the live provider processes, including
native session IDs, terminals and dispatch monitors. An inconclusive process observation keeps the enrollment.
An exited Codex app-server with a recorded thread can still receive mail for a wake. The host re-enrolls it when the
wake starts and retires that incarnation when the wake ends. Compaction keeps a resumable thread with pending mail.

- A headless run `orbit dispatch --headless` starts is enrolled at launch (`lib/morse/launch.mjs`), with
  `ORBIT_MORSE_DIR`, `ORBIT_MORSE_TOKEN` and `ORBIT_MORSE_SESSION` in its environment and a Morse section in its brief.
- A Claude Code session started in the project is enrolled by the plugin's SessionStart hook, which keeps the credential
  in `~/.config/orbit/morse/sessions/<session id>.json` (mode 0600) for its hooks and exports it to its shell through
  `CLAUDE_ENV_FILE`. A resumed session enrolls again. If its shell still holds the retired incarnation's credential,
  session commands use the active kept credential of the same Claude address and Morse directory. An active environment
  credential stays its launcher's. With no environment credential, commands find the kept credential through the first
  Claude ancestor's session record, then fall back to `CLAUDE_SESSION_ID` and `CODEX_THREAD_ID`; they never borrow an
  outer Claude process's record.
- `orbit morse enroll --provider <p> --native <id> [--mode <m>] [--task <id>] [--parent <session>]` enrolls anything
  else; a child names its enrolled parent.
- Sessions Morse did not enroll still show in FOR YOU as they always have. Morse answers nobody it did not enroll.

The credential tells sessions apart and fences stale incarnations. It is not a defence against another process of the
same user, which can read it. A headless run never inherits its caller's credential or launcher (the dispatch drops
`ORBIT_MORSE_*` and `ORBIT_ADMISSION_*`), and a Claude session takes a launcher's credential only when it names that very
session. The operator's commands (answer, respond, close, grant, run, stop, qualify, schedule, enroll, sessions --prune) need a terminal on
stdin, which an agent's shell tool does not give it, and are refused inside an enrolled session or a dispatched run. A
shell without its token is identified through the same kept-credential lookup as session commands (first Claude
ancestor's session record, then `CLAUDE_SESSION_ID` and `CODEX_THREAD_ID`), only while its enrollment is active. If that
lookup cannot be read, the existing token, dispatch and terminal checks still apply. In a Claude session the
rule-bypass guard refuses them too, `env -u` and all. That is attribution, not authentication: a
process of the same user can forge a terminal.

## Asking Morse

The answering path that holds for every harness is a command whose output is the answer:

```bash
orbit morse ask "Which parser should the importer use?" --option yaml --option json --blocked "the importer"
#  exit 0: the answer is printed (from Morse or the operator) and recorded as applied
#  exit 3: still waiting; its id is printed: carry on, then `orbit morse await <id>`
#  exit 4: closed without an answer: decide within your own rules, or route the task
orbit morse await <id> [--wait <s>]
orbit morse cancel <id>
orbit morse send <session> "<text>"   # a message to another enrolled session, through the broker
orbit morse inbox                     # messages for this session
```

The wait is `morse.askWaitSeconds` (default 100), within the shell tool's own two-minute limit. The question's id is printed to stderr before the wait, so a wait the tool cuts short leaves the worker its question to `await`, not to ask again.

## Broker and state

Morse's state is `<main>/.orbit/morse/` (`ORBIT_MORSE_DIR` overrides it): `journal.jsonl`, an append-only journal with
one writer at a time (a lock whose dead or overdue holder is taken over), fsynced, one line per transaction, so a crash
keeps all of a transaction or none; `checkpoint.json`, the state folded in once the journal passes 4 MB, pruned of settled
history (resolved questions kept 30 days for reuse); and `snapshot.json`, the reduced state rewritten after each append.
Intake is acknowledged only after it is in the journal. A torn last line is cut back on the next append; an unreadable
line elsewhere, a gap in the numbering, or a record of an unknown version, is an error, and every surface says so instead
of showing an empty queue.

A host that encounters a newer journal record, an unknown record type or a newer checkpoint stops and writes
`host-exit.json` atomically beside the journal. The note records the generation, pid, process birth, time and
version error, with the restart command also printed to stderr (`host.log` for a background host). The host leaves
the journal intact. Every host-state reader uses the note once it can read the journal and confirm the matching
generation's process is gone. The next host folds the reason into the journal as `host.stopped` in the same transaction
as its own `host.started`, then removes the note.

The broker stamps each message's sender from its credential: a worker cannot speak as another worker, as Morse or as the
operator, and a recipient must be an active session or a resumable app-server thread of the same project. Message bodies are bounded (4 KB, the run
inbox's limit); larger evidence travels as references.

**What Morse receives and sends.** `orbit morse log --messages [--session <address>] [--task <id>] [--since <ISO-time>]
[--json]` prints every message and question exchange on record, oldest first: its time, the sender as the broker stamped
it, the recipient or purpose, the kind, the task, the body and its receipt (pending, delivered and when, or applied for an
answer, with the answer's rationale). Bodies are printed as data, escape sequences and control characters removed;
credentials never appear, since no record holds one. It reads `messages.jsonl` (below), the checkpoint and the live
journal, runs no model and writes nothing, so it needs no terminal. The panel's **Messages** view shows the same
records, newest first: one row per exchange (sender → recipient, kind, task, age), the body and receipt trail in its
detail, filtered by session or task, and the rotated log read only when asked for older records.

**`messages.jsonl`, the message log.** Compaction prunes delivered messages after 7 days and settled questions after
30. Before it does, the store appends the messages and questions being pruned to `<morse dir>/messages.jsonl`, so
compaction loses none of them. Nothing else writes it: a send or an ask is one journal line, as before, with no extra
write, fsync or lock. The log is local, mode 0600 under the git-ignored `.orbit/`. It rotates at
`morse.messageLog.maxBytes` (default 8 MB) into at most `morse.messageLog.keep` files (default 4: `messages.jsonl`,
then `messages.1.jsonl` … oldest), so it stays under about 32 MB, and drops records older than `morse.messageLog.days`
(default 90) whenever it is written ([CONFIG.md](CONFIG.md)). Should a log write fail, the journal is left whole and the
next append compacts again.

**Each store's size.** `orbit morse status --details` (and `--json`, as `stores`) lists the journal, checkpoint,
snapshot, evidence, transcripts, reviews and message log, each with its size and what bounds it: a cap (the journal's
64 MB, a transcript's 2 MB, the log's `maxBytes` × `keep`) or its compaction point and pruning rule. A store past its
cap is one Morse attention row in FOR YOU, naming the store.

A question has two states. Its **decision**: open, proposed (Morse recommends), escalated (the operator's), decided,
resolved, closed, cancelled or stale. Its **delivery**: none, pending, delivered, applied, failed or uncertain. Resolved
means applied: the provider took the answer, or the operator closed it.

- One decision per question revision: a duplicate, a restart or a race accepts one.
- The operator's answer supersedes Morse's unapplied one. Over an applied answer it is a correction: a new revision,
  the earlier decision kept in the question's history.
- A changed plan revision, or a provider request the provider cleared, makes the question's revision stale: its
  unapplied answer is dropped, or the question closes as stale.
- An external action is recorded as intended before it is made, with an idempotency key, and completed as applied,
  failed or uncertain. Each tick of the host settles one left intended or uncertain before it acts again ("Launches").
  One it cannot settle is escalated and stays listed until the operator settles it.

The run inbox (docs/DRAIN.md, "The run inbox") stays its run's store of record. The host bridges it: a run's `clarify`
and `help` become Morse questions, once each, and the answer goes back as an ordinary Orbit notice in that run's inbox;
reading the notice applies it. `status` and `report` become messages to Morse, folded per sender in `orbit morse status`.

## Triage

| Class | Who decides |
| --- | --- |
| failure, operator intervention | the operator, always |
| permission or access | the operator, always: a permission prompt is never an ordinary question |
| ownership or handoff | Morse, if the grant allows ownership coordination |
| scope or priority | Morse, if the grant gives scope-editing authority |
| delegated implementation decision | Morse, under the grant |
| factual clarification | Morse, under the grant |
| information, status | nobody: recorded and folded |

The class comes from the words and the options; a sender's declared class can raise it, never lower it, so a permission
request worded as a clarification is a permission request. The queue orders failures and ownership first, then by how
many tasks wait on the question's task, then by age: an hour of waiting lifts a clarification above a fresh ownership
question, so nothing low waits forever.

## Grant

A grant is the operator's, recorded in the journal (`orbit morse grant project-lead`) and checked by host code at every
action: its objective, the action classes it allows, the tasks it excludes, its limits (workers, reasoning turns per
hour, reasoning attempts per question, dollars per day), whether it allows scope edits, and when it expires. A revoked or
expired grant, an excluded task, a blocked, deferred, done or operator-routed task, or a failure or permission question is
refused whatever a proposal says. Scope changes go through the backlog's own workflows and never weaken acceptance
criteria to make a task pass. `orbit morse grant revoke` revokes it.

Repeat `--only <task-id>` on `orbit morse grant project-lead` to name the tasks Morse may launch or wake.
An exclusion takes precedence even if `--only` names the same task. Morse can still answer questions on other
tasks under the grant. Each revision uses the flags you supply. Omit `--only` to drop the launch limit, just
as omitting `--exclude` drops the exclusions. An absent or empty `only` list allows the whole eligible backlog.

## Reasoning

For a question no rule settles, the host runs one bounded `claude -p` turn (`morse.model`), isolated (no tools, MCP or
settings), with the question, its task, the grant, the decisions on record and the cited evidence. Everything a worker
wrote is quoted as data. The turn returns a typed `DecisionProposal` (answer or escalate, with rationale, evidence and
alternatives), which the host validates: the answer must fit the question's options, the question and grant revisions
must still be current, and the grant must still allow it. One turn runs at a time; each question gets at most the
grant's attempts; the rolling budget stops turns before the limit. A question answered and applied before on the same
task is answered the same way without a turn.

## Harness capabilities

What Morse relies on a session for is in `MORSE_CAPABILITIES` (chain/harnesses.mjs), per harness and launch mode:
discover, notice, wake, capture, answer, continue, pause, keep-ownership and evidence. `qualified` holds on every version
(Orbit's own mechanism, proven by its tests); `documented` holds only for a client version a probe recorded. The
registry, row for row (`probe`: documented, qualified per client version by `orbit morse probe <harness> <capability>`,
with `--mode headless` for Claude headless; `qualify`: documented, recorded only by `orbit morse qualify`; blank:
unsupported):

| Harness, mode | discover | notice | wake | capture | answer | continue | pause | keep-ownership | evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude interactive | qualified | qualified | probe | qualified | probe | | probe | qualified | qualified |
| claude headless | qualified | qualified | | qualified | qualified | qualify | probe | | qualified |
| codex interactive | qualified | | | | | | | | |
| codex exec | qualified | qualified | | qualified | qualified | | | | qualified |
| codex app-server | qualified | probe | probe | probe | probe | qualify | probe | | qualify |
| mirror exec | [qualified](#mirror) | | | | | | | | qualified |
| mirror acp | | | | qualify | | | | | |
| antigravity exec | [qualified](#antigravity) | | | | | | | | qualified |

```bash
orbit morse capabilities [--harness <h>] [--mode <m>] [--version <v>]
orbit morse probe claude answer|wake|pause [--mode interactive|headless] [--wait <s>]
orbit morse probe codex capture|answer|pause|notice|wake [--wait <s>]
orbit morse probe transfer [--wait <s>]       # the transfer rehearsal ("Transfers"), no capability
orbit morse qualify <harness> <mode> <capability> --version <v> --evidence "<what the probe observed>"
```

`orbit morse capabilities` reads the installed client's version (`<harness> --version`, as enrollment does) unless
`--version` names another, and shows each documented capability as `probed` or `unprobed` for that version alone: a
probe recorded for another version does not count, and an unprobed row names the probe to run. Anything else is
unsupported, and its fallback is the operator's route: the question stays in FOR YOU. The registry's `resume` field is
not evidence of any of these. docs/PROVIDERS.md, "Morse", has each capability's evidence.

`orbit morse probe` qualifies a documented Claude or Codex capability from what a scratch session does
(`lib/morse/probe.mjs`); the Codex probes are in "Codex" below. It runs the installed `claude` in a scratch git repository outside any Orbit project, in the
mode the registry row is for (`interactive`, the default, in your terminal; `headless` as `claude -p`), with none of
this shell's `ORBIT_*`, `CI` or headless markers, so the ask guard stays out of it. The session's settings add the
probe's own hooks, which record what the client reports in a folder beside the repository. The probe compares what it
observed with what it sent:

- **answer**: the session calls AskUserQuestion; the probe's PreToolUse hook answers it with `allow` and
  `updatedInput.answers` (the path the Morse hook uses), with a label the probe picked. Observed when PostToolUse reports
  `tool_response.answers` equal to the answers the hook sent. Nobody answers anything.
- **wake**: the session replies READY and goes idle. Your one step: send it the message the probe prints, which carries
  a fresh `probe-msg-` id, from another Claude session (Orbit has no cross-session sender of its own). Observed when a
  new turn of that session, after it went idle, quotes the id.
- **pause** (interactive or `--mode headless`) runs the release's writer check from the scratch session's shell after
  the session writes a file and pauses. The check excludes its own `lsof`. It records helpers such as a stdio MCP
  server or the keep-awake helper separately when they descend from the paused client in its own process group.
  They act at that client's request. If the check cannot identify its client or the client runs the checking tool
  call in the same group, every other cwd holder counts. A refusal lists each writer by PID and command when known.
  Qualification still requires no other writer and two equal worktree snapshots taken a second apart.

A match records the qualification itself (harness, mode, capability, client version, the evidence, `source: probe`) and
exits 0. A mismatch, a session that ends or runs past `--wait` (300 seconds) without the observation, or a client whose
version changed during the probe records nothing and exits 1, naming the reason and leaving the scratch files for a look;
a capability no probe drives, or a client whose version cannot be read, is refused (exit 2). The probe is the operator's,
like `qualify`: it needs a terminal and is refused in an agent's shell. A live probe spends a paid session, so the tests
drive the comparison over a fixture client instead (tests/morse-probe.test.mjs). A qualification holds for one
client version: after a client update the probed rows read `unprobed` again, and the probes need running again.
`orbit morse qualify` still records typed evidence (`source: operator`) for a capability no probe drives.

### Claude Code

The plugin's Morse hook (`plugin/hooks/morse.mjs`, `lib/morse/claude.mjs`):

- **AskUserQuestion** (PreToolUse): the question becomes a Morse question. Where answering is probed for the client's
  version and Morse is running (`hostLive`: a dead or silent host is not waited on), a decision within `morse.hookWaitSeconds` (default 45) answers it with `allow` and
  `updatedInput.answers`, the documented hook path (https://code.claude.com/docs/en/hooks). Otherwise, and always for a
  permission question, the hook does nothing and the question shows as usual. Its allow cannot defeat another hook's
  denial: deny wins, so where the ask guard refuses the question (a headless or dispatched session, or a yolo question it
  denies) the hook steps aside at once, and the guard's refusal points the worker to `orbit morse ask`. PostToolUse
  records Morse's answer as applied, or the answer the tool reports from the prompt as the operator's. Answers a session
  wrote into its own AskUserQuestion input are never the operator's: the question is closed as answered by the session.
- **Messages**: at each turn boundary, unread Morse messages for the session, each stamped with its sender, as information
  that grants nothing.
- **Inbound delivery**: a Claude launch Morse enrolls gets `crossSessionInbound: accept` merged into its own `--settings`
  (`morse.inbound`, default `accept`; `unchanged` leaves it). That setting is the recipient's for every sender, not a
  project allowlist, and a peer's message still cannot approve a permission prompt
  (https://code.claude.com/docs/en/cross-session-messaging); managed settings win over it. The broker's checks stay.

### Codex

A headless `codex exec` run asks with `orbit morse ask`. To run headless Codex under `codex app-server` instead, set
`morse.codex` to `app-server` in the project's `.orbit/config.json` (with `morse.enabled: true`; docs/CONFIG.md). The key
is absent or `exec` by default, which keeps `codex exec` and its argv unchanged. With it on, `orbit dispatch --headless
--provider codex` runs one managed turn through `runManagedTurn` (`lib/morse/codex-client.mjs`, `lib/morse/codex.mjs`),
enrolled in the `app-server` mode, with the run folder an exec run has: `run.json` (`codex_mode: app-server`, its
`session` the thread id once started, kept for messaging and resume), `events.jsonl` (the server's messages),
`final.md` (the turn's last agent message), the launch log's receipt, and `exit.json` (the turn's `state` and the
process's own exit). The Router's model is `thread/start.model` and its effort `thread/start.config.model_reasoning_effort`;
the adapter's other `-c` settings become thread config, and a flag with no app-server form (anything but `-m`, `-c` and
yolo's bypass, which is approval `never` with a full-access sandbox) refuses the launch before it starts.

Each `item/tool/requestUserInput` request becomes a question, correlated by thread, turn, item and request id, and its
answer is sent while the request is pending; a request the server clears (`serverRequest/resolved` first, the turn
ending, or the process exiting) closes its question as stale and gets no late reply. A request's `isBlocking: false`
is not taken to mean the turn will finish unanswered. A question marked `isSecret` never enters the journal: it is noted
in `stderr.log` and left unanswered. Default mode can ask only when the thread's own config sets
`features.default_mode_request_user_input` (under development in the client): Orbit sets it per thread, never in the
user's config, and only on a build Default-mode questions were observed on: codex-cli 0.169.0, the build the research
note observed (docs/research/morse-codex-app-server.md), or the enrolled version a capture probe below recorded on this
machine (`capability('codex', 'app-server', 'capture')`). On any other build the session asks with `orbit morse ask`,
as under exec, and the run's `stderr.log` says so.
Morse's own answer is sent only where `capability('codex', 'app-server', 'answer')` is supported for the session's
enrolled version (`orbit morse probe codex answer` recorded for it); otherwise the question is handed to the operator,
and only the operator's answer goes back. Approval requests are permission questions: only the operator's decision answers
them. SIGTERM to the run's monitor interrupts the turn (`turn/interrupt`), which ends it as `interrupted`: a failed run,
never a successful one. Plan mode, which asks blocking questions, is not used: it is no mode for a worker implementing a
task. Capture, answer, notice, wake and pause hold for a client version once its probe below has recorded them;
continue and evidence, which no probe drives, need `orbit morse qualify`. An interactive Codex tab stays observable in
FOR YOU and is never driven.

**Probes.** `orbit morse probe codex <capability>` runs the installed `codex app-server` in a scratch git repository
(read-only sandbox, approval `never`, none of this shell's `ORBIT_*` markers) as its own client, and writes every line
each way, the child's exit and its own steps to `events.jsonl` in the probe folder; the verdict is read from that log
alone. There is no step for you, and the mode is `app-server` (the only one with these rows). Each observes:

- **capture**: a turn asked to call `request_user_input`, with the thread's `features.default_mode_request_user_input`
  on, as Orbit sets it. Observed when an `item/tool/requestUserInput` request for that thread arrives with a question.
- **answer**: the same request, answered with one of its own options at random in the envelope Morse sends. Observed
  when `serverRequest/resolved` for it follows the response, the turn completes, and its final message carries the
  chosen label and no other.
- **pause**: the request is left pending and the turn interrupted. Observed when `turn/interrupt` is acknowledged, the
  turn then completes `interrupted`, the child exits on stdin closing and SIGTERM (a SIGKILL fails the probe), and
  afterwards no process holds the repository as its cwd (lsof).
- **notice**: a completed turn, then a message turn on the same thread, stamped as Morse delivers one, carrying a fresh
  `probe-msg-` id. Observed when that turn quotes the id.
- **wake**: a completed turn, the child stopped, then a replacement child that resumes the thread by id
  (`thread/resume`) and starts the message turn. Observed when the first child had exited before the resume, the
  resumed thread is the same one, and the new turn quotes the id.

Until capture, answer and notice are probed for the installed build, leave `morse.codex` at `exec`; until pause is,
Codex takes no part in transfers. The scratch thread is the client's own, so it stays in the client's session history.
Default mode asks on the builds the user-input feature was observed on (`USER_INPUT_BUILDS`) and on any build whose
capture probe is recorded here: a capture probe recorded for a newer build lets a dispatch there ask through the server.

**Messages.** The run is a managed session (`runManagedSession`), not a turn that ends the connection. A message sent with
`orbit morse send` to an app-server session waits for its next **turn boundary**: a turn has completed (`turn/completed`
for that turn) and none is running. Then every unread message for the session goes in one new turn on the same thread,
its text stamping each message's sender and id as the Claude hook's does, and the messages are marked delivered (via
`codex-app-server`) only once `turn/start` succeeded; a failed `turn/start` leaves them pending. Turns are serialized:
nothing is injected into a running turn, and the next starts only after the matching completion. Delivery is the RPC's
acceptance, not proof the model applied the message; the turn's completed output is where a probe looks for its id. A
session whose child has exited is woken by a replacement child that initializes, resumes the recorded thread by id
(`thread/resume`, the same Codex state and cwd) and then starts the message turn; a fresh `thread/start` would lose the
conversation. The headless monitor delivers what arrives during its turns and ends at the first idle boundary, so a
message sent after the run ended waits for a wake. An exec session gets no turn from Orbit: it reads `orbit morse inbox`.

**Wakes.** At the coordinate stage, with a grant that allows `launch`, the host wakes such a session itself
(`lib/morse/wake.mjs`): each tick, after the questions and before its launch, it takes the session with the oldest
unread message whose run has exited (`exit.json` written) and whose thread `run.json` records as its `session`. The wake
is admitted as a launch is (below): the task must have no live headless run, and the wake counts against the worker
ceiling, the grant's workers or the drain cap when lower, as a run does. The host then enrolls a new incarnation of the
session, so the earlier token holds no authority, and starts a detached wake process in the run folder, which resumes
the thread in a replacement child (`runManagedSession` with the thread and no brief, the run's worktree as cwd and its
route's Codex home) and delivers the messages at its first boundary. Each wake costs one paid turn on the run's
account, more if messages arrive while it runs, and while its process lives (`wake.json`, until `wake-exit.json` for the
same wake) the run counts as live for every launcher. A sender never spends a turn: `orbit morse send` only records the
message. A wake whose `turn/start` fails, or that ends any way but completed, leaves the messages pending; the next tick
reports it (`wake-failed`), and the session is not woken again for 15 minutes. An exec session and a run still live are
left alone; a session with no thread recorded, or whose worktree is gone or under another Orbit lock, is reported
(`wake-held`) and not woken. At observe or answer, or without such a grant, the host wakes nothing.

**Its worktree.** The headless launch reserves the worktree as `orbit:session=codex:<launch ms>`; once the session is
enrolled, the monitor moves that reservation to `orbit:session=codex:<enrolled native id>` (`adoptReservation`,
plugin/lib/worktree-owner.mjs), so a transfer request finds its owner. Any other lock is left as it is.

### Mirror

A headless Mirror run uses its adapter's `mirror exec` launch. Dispatch records the native conversation ID in
`record.json`, which qualifies the `discover` capability. Dispatch does not enroll it with Morse, so the default
headless brief omits the Morse section and `orbit morse ask` refuses the run. The host bridges its run inbox
("Broker and state"). A `clarify` or `help` sent there becomes a Morse question, and the answer returns as an Orbit
notice. Orbit has no ACP client: the `acp` row is the Mirror CLI's
documented capture, which only `orbit morse qualify` records, and no launch uses it. Automatic approval is never a
question protocol.

### Antigravity

A headless Antigravity run (`orbit dispatch --headless --provider antigravity --profile <id>`) uses its adapter's
`agy -p` launch. Dispatch records the conversation ID the stream names in `run.json`, which qualifies the `discover`
capability, and the adapter's outcome in `exit.json`, which qualifies `evidence`. Dispatch does not enroll it with
Morse: one unattended turn has no way to ask, so it routes what only the operator can decide and finishes the rest.

## Mint proposals

An enrolled session that finds work it may not mint offers it to the operator:

```bash
orbit morse propose-mint --title "<title>" --summary "<what and why>" [--why "<evidence>"] [--type EN|BF|NF|...] [--task <origin id>] [--json]
```

- **Bounded and stamped.** A `MintProposal` (lib/morse/contracts.mjs, a closed contract) holds the title (up to 120
  characters), the summary (up to 2,000), why (up to 1,000), the work type and the task it came from (`--task`, else the
  session's own task). The broker stamps it with its sender and prints its id. Outside an enrolled session it is
  refused. The same draft offered twice by one session for one origin task is one proposal: the second prints the first's id.
- **A question only the operator decides.** The proposal is a question of class `scope` with the fixed options **Mint
  it**, **Edit first** and **Discard**, and authority `operator` whatever the grant says. Morse may add a
  recommendation and never answers it: the broker refuses a decision by Morse on an operator question.
- **The choice.** The operator answers it in FOR YOU, the MORSE panel or the console, through the reviewed answer
  picker. **Mint it** opens MINT's own interview (`wt mint`) in a new tab, with the draft prefilled: the title, the
  description (the summary, then why) and the type, each still the operator's to edit and confirm. **Edit first** opens
  the same interview, marked unreviewed. **Discard** opens nothing and asks for a reason (optional), which the proposer
  is told. The review shows the draft itself (title, type, the task it came from, summary and why), marked `worker ·
  unverified`. Nothing is minted without the interview's own
  confirmation. The task the interview writes records `origin: { by: agent, via: morse, session, proposal }`
  ([CONFIG.md](CONFIG.md)). The draft lives in `<morse dir>/mint/<proposal>.json` until the task is minted.
- **The outcome.** Each choice closes the proposal with its reason (`Mint it: MINT's interview opened`, `discarded by the
  operator: <reason>`). The proposer is told as a Morse message, which it reads at its next turn boundary: the choice, and that
  a task is minted only when the operator confirms it in MINT.

Task briefs in a project with Morse on (ops/task_brief.mjs) point an agent that may not mint found work to
`orbit morse propose-mint` only for launches Morse enrolls: a Claude session (interactive or headless) or a headless
Codex run. An interactive Codex session and a Mirror run are not enrolled, so their briefs leave the step out.
Specs: `tests/morse-launch.test.mjs`, `tests/morse-mint-proposal.test.mjs`.

## Operator surfaces

**`orbit morse console`** is Morse's own view: in the Agent Deck it opens in a right split beside the Ops menu, else
full height from the MORSE row (Enter, in every host state). It redraws from the journal every half second,
conversation first (design/handoffs/T-MWRO4WZKCKM5): the header with the heartbeat's age, NOW (what Morse is doing, the
hour's turns and the day's spend), the conversation beside a rail of what needs the operator and the enrolled sessions,
and read-only views of sessions, messages, activity and the grant. It keeps three lanes apart. Talk is advice and
records only the discussion; `t` starts it and no other letter does. Answer and guidance each save through a review
in the console, through the same calls the panel makes. Only answer and guidance write a record. Every block of text
says who wrote it (`you`, `Morse · advice`, `Morse · suggestion`, `worker · unverified`); a reply says what its turn
read (`configuration.reads`, recorded when the turn starts), and `w` says what decisions read (`grant r<n> · <n>
guidance notes · <n> decisions · never discussions`). A talk reply can be drafted into guidance or an answer, which
saves only through that lane's review with `derived_from`. HOME lists Morse in NEEDS YOU and shows a MORSE block.
It discards input pending at open: what waits in the terminal before its first frame is not the operator's to it. It
reads every sequence whole and ignores terminal replies (a cell size, a mouse report, a colour), so they neither type,
switch views nor send a suggestion. A tick redraws in place rather than clearing the screen; only the first frame, a
resize and the return from a reviewed flow clear it.
docs/OPS-MENU.md ("Morse", and "HOME overview") has the layout, the split and the keys.

**What the console and the panel carry, as shipped.** Talk goes through the conversation queue: while Morse is busy a
message waits its turn behind question turns, which always go first with a reserve kept for them, and the console
shows its place, what it waits for and `x` to cancel it ("Conversation and standing guidance"). The three lanes stay
apart: talk is advice, quarantined from answers and guidance (a reply is fenced as untrusted data, and turns into
guidance or an answer only through that lane's review). MESSAGES (`v` in the console, the panel's view, `orbit morse log
--messages`) shows every message and question Morse received and sent, read only, with the bounded message log
behind it ("What Morse receives and sends"). A mint proposal from an agent arrives as a question only the operator
decides, Mint it, Edit first or Discard, in the same answer picker ("Mint proposals", `orbit morse propose-mint`).

**Pull it down.** The quick terminal (ctrl+`, from any app: `toggle_quick_terminal` in `ghostty/config.ghostty`)
opens on the console. Ghostty marks the quick terminal's shell `GHOSTTY_QUICK_TERMINAL=1`, and Orbit's shell layer
(`ops/agents.zsh`, `_ops_quick_console_once`) opens `orbit morse console` there at the first prompt, for the project of
the focused Agent Deck window (its focused terminal's folder), else the last project an Ops tab opened in
(`~/Library/Caches/orbit/last-project`), where that project has `morse.enabled`; a project that does not use Morse keeps
a plain shell there. Ghostty keeps the quick terminal between pull-downs, so every pull-down
returns to the same console rather than a new shell. In a project where Morse is not set up, the console shows its
not-started state: `MORSE · not started`, nothing needs you, and talk says to start Morse for this project first
(`orbit morse start`). Quitting the console (q or esc)
leaves a shell in that project, and `orbit morse console` reopens it. No other terminal changes: Ghostty has no
quick-terminal command of its own (`command` applies to every new terminal), so the shell layer keys on Ghostty's
marker. `ORBIT_QUICK_CONSOLE=off`, set before Orbit's lines in `~/.zshrc`, keeps a plain shell there.

**Desktop notifications.** The Ops menu's own ten-second collection, from the same journal read FOR YOU's rows come
from, sends one notification for each question that newly needs the operator once it has waited
`morse.notify.afterSeconds` (default 30): `Morse · <asker> · <task>`, then the question and `Morse suggests <answer>`
when there is one, each part cut to 120 characters with control characters removed. It goes to the Ops pane's own
terminal as OSC 777, so clicking it in Ghostty focuses the Ops menu, where FOR YOU and the console are; Ghostty shows
it even while its window is focused. At most `morse.notify.perHour` (default 6) go out in a rolling hour, and the rest
are summed into the next one (`and 3 more`). A question answered before its delay is never notified. The record of what
was sent lives in `~/Library/Caches/orbit/morse-notified.<project>.json`, so a restart repeats none.
`morse.notify.enabled: false` turns them off ([CONFIG.md](CONFIG.md)). No other process writes a notification, and
nothing a worker wrote is sent but the question itself.

FOR YOU (docs/OPS-MENU.md) shows one row per unresolved Morse question, read from the journal alone, so it shows while
Morse or a provider connection is down: who asks, the exact question and options, its age, what it blocks, who may decide
it, Morse's recommendation and its reason. Enter opens the shared answer picker (`orbit morse respond <id>`). A row
can outlive its question by one refresh (at most 30 seconds): Enter on a question its asker withdrew, the operator
closed or the journal no longer holds shows that state on one screen, waits for a key and returns to FOR YOU, where
the next refresh has dropped the row.
Use arrows for one choice, Space for multiple choices, or type a free-text answer where supported. The picker's
hints read `↑↓ move · 1-9 pick · tab next · click selects · enter or double-click opens · esc back`: number keys
1–9 select the first nine options and Tab the next one; a click on an option selects it and a double-click (two
presses on one option within 500 ms) opens it as Enter does; a click on the title, a divider or the hint line does
nothing. A key or a click only selects: Morse's suggestion stays preselected and is never submitted by a click, and
saving happens only on the review screen. Mouse reporting is on only while the picker draws, and is switched off on
Enter, Escape and Ctrl-C alike. Review the complete answers and confirm to save; Escape leaves the question waiting. A recommendation is preselected, never
automatically submitted. Changed questions, suggestions or delivery receipts invalidate the reviewed submission.
Delivered or uncertain answers require an explicit correction; the earlier delivery cannot be undone. A pending transfer is its own row and shows on its worktree in the WORKTREES view as a `transfer` line naming the successor and the ticket's state (docs/OPS-MENU.md, "WORKTREES");
actions that failed, are uncertain or were escalated, a store past its cap, and an unreadable journal, are one attention row.

Questions, reviews and details open as a reading view: ↑↓ scroll, Home/End reach the beginning/end,
and Enter or Esc continue to the caller's next step. They submit nothing. Text wraps by word to the view's display
width and rewraps on resize; the reading view has no option numbers, selection marker, Tab or mouse actions.

Without Ops, in a terminal:

```bash
orbit morse queue
orbit morse answer <id> <answer>...
orbit morse close <id> --reason "No longer needed"
orbit morse settle <action-id> failed --reason "Checked the dispatch log"
orbit morse log --messages --task <id>   # what was said to whom, and whether it arrived
```

## Launches

At the coordinate stage, `orbit morse schedule [--check]` orders the eligible backlog (TODO, ready, dependencies done, not
excluded, not routed to the operator, no live run, not launched by Morse in the last 15 minutes, free by the project's
hand-out rule), most unblocking first, into the free worker slots, and launches each through `orbit dispatch --headless`
after rechecking the grant. The slots are the grant's workers, or the project's drain cap (`drain.grant.terms.atMost.workers`,
docs/CONFIG.md) when that is lower, less every live headless run. Every launch is recorded as intended first; a
replacement's brief carries its predecessors' attempts.

For a first trial, stop any running host with `orbit morse stop`. A host started before the update that added
`--only` ignores the field and must be restarted before relying on it. Substitute the approved task's ID below
and include any exclusions, limits or expiry you want to keep on this grant revision.

```bash
orbit morse grant project-lead --only T-APPROVED --workers 1
orbit morse schedule --check
orbit morse start --stage coordinate
```

The preview prints the launch limit above the rows and names any listed ID missing from the open backlog.
In `--check --json`, `held` gives the reason for each task outside the list. Other eligible named tasks still
follow the usual schedule order. The limit also applies to waking exited runs. A manually dispatched session
on another task can still receive answers.

A project with a custom backlog (its own `backlog.cli` and adapter, docs/ADAPTER.md) needs nothing extra for the
coordinate stage. Morse runs the CLI in the main checkout, `list --json` for the open rows and `blockers --json` for
dependencies it no longer lists (one it reports neither open nor unsatisfied is done), and judges each row by the
adapter's `handOut`, else Orbit's, as the dispatch guard and `orbit drain` do. A row is ready only when it carries
`acceptance_criteria` and a `kind`, as for a drain. The launch is the same `orbit dispatch --headless` a drain makes
there. A CLI that fails launches nothing: `orbit morse schedule` exits 1 with the CLI's reason, and the host reports it
in the tick's output. The host keeps the last good CLI rows and runs the pair again only when the backlog changed
under its configured folder (including nested files), the main checkout's HEAD moved, or the five-minute staleness
bound passed. This bound covers sources outside that folder and symlink targets. A failed read is never cached:
the host launches nothing from that read and retries next tick. `orbit morse schedule` always reads fresh; Orbit's
built-in backlog is unchanged.

The running host launches the same schedule itself: at the coordinate stage (`morse.stage`, or `orbit morse run --stage
coordinate`), with a grant that allows `launch`, the host makes at most one launch per tick: the first task in `orbit morse
schedule --check`'s order, through the same launch (`launchOne` in `lib/morse/schedule.mjs`) and the same admission, so
the grant's worker ceiling holds however many ticks run. At observe
or answer, or without such a grant, the host launches nothing. A launch the dispatch refuses is reported in the tick's
output and held for 15 minutes; a backlog the host cannot read is reported, and the host carries on.

`orbit morse run --provider <provider>` picks the harness for that host's lifetime. `orbit morse schedule --provider
<provider>` picks it for that invocation. Both otherwise use the choice saved by `orbit morse start --provider`,
then `morse.provider` from the project, then `claude`. A host reads its choice at startup. Starting again while it runs
attaches to it, and any newly saved choice takes effect on its next start. The `Launches:` line in `orbit morse status`
shows the running host's provider and its source, or the choice for the next start when stopped. A running host from
before provider reporting shows `unknown` until restarted. In `--json`, `provider` has `value` and `source` fields.

Before it acts, each tick settles (reconciles) every action left intended or uncertain, such as a launch whose host
ended mid-call (`lib/morse/reconcile.mjs`):

| Action | Settled as applied | Settled as failed |
| --- | --- | --- |
| a launch | a run folder for its task, started after its intent, exists | none 15 minutes after its intent |
| a Codex reply | its question was applied at the reply's revision | its question closed, went stale or moved to a new revision, or its delivery failed |

After 10 ticks without a verdict, Morse escalates the action and stops checking it. FOR YOU and
`orbit morse status --details` show its action ID. From an operator terminal, run
`orbit morse settle <action-id> applied|failed [--reason "<why>"]` for an escalated, uncertain or failed action.
Choose `applied` if the action happened or `failed` if it did not. Morse saves your judgement and reason in the
receipt and removes the action from the attention list. A settled launch joins the task's launch history as
`launched` or `lost`, so the next attempt gets a new idempotency key. Compaction can prune the action seven days
after the operator's receipt.

Admission is shared (`lib/morse/admission.mjs`): a launcher that names itself (`ORBIT_ADMISSION_BY`, set by Morse and by
`orbit drain`) is admitted under one lock in the project's dispatch folder until its run folder exists. A task with a
live headless run is refused, so Morse and a drain racing for one task start it once; Morse's ceiling
(`ORBIT_ADMISSION_CEILING`, the grant's workers) counts every live headless run in the project, the drain's included,
and every live wake of an exited Codex run (Codex, "Wakes"). The drain keeps its own worker count. An operator's own dispatch is admitted as before.

## Transfers

At the transfer stage, a worktree moves between sessions cooperatively; the owner stays the owner until it releases.

```bash
orbit morse transfer request <worktree> --successor <session>   # the operator: the owner is asked to pause
orbit morse transfer release <ticket>                           # the owner, paused
orbit morse transfer ack <ticket>                               # the successor, before it writes
orbit morse transfer abort <ticket>                            # the predecessor or the operator
orbit morse transfer status                                    # anyone
```

`transfer request` and an operator's `transfer abort` need a terminal on stdin outside an enrolled session or
dispatched run. The predecessor can abort its own ticket with its session credential, including without a terminal.
Session `release`, `ack` and `abort` use the effective stage and refuse `--stage`.

The request needs a grant that allows transfers, a worktree whose lock names an enrolled session (a Codex session's
names `codex:<native id>`), a successor enrolled in the project, and a predecessor whose harness can pause and prove it
(`pause`, documented for Claude and Codex app-server: probe it before use). The release checks that no other process works in the worktree, takes the handoff snapshot (HEAD, changed and
untracked files, plan revision), and moves the lock from the expected one to `orbit:transfer=<ticket>` (in a Claude
session the rule-bypass guard then refuses every edit and committing git command there, from anyone), which no hook can
claim, inside the repository's transition lock (`compareAndLock`, plugin/lib/worktree-owner.mjs). The successor's ack
checks the worktree still matches the snapshot, and the lock becomes its own. The former owner is told, and told again on
resume.

The release excludes the checker, its ancestors and its own `lsof` from the cwd holders. When the paused client's tool
call runs in a separate process group, the check sets aside the client's descendants in its own process group. These
include stdio MCP servers and the keep-awake helper, which act at the paused client's request. The ticket records the
helpers set aside. Without a recognized client or a separate group for the checking tool call, no helper qualifies.
If the check finds a writer, it reads the worktree's processes once more after a short wait (two seconds), judging that
whole read and recording its helpers. A short-lived command the client runs in the worktree, such as a status-line
refresh, therefore does not refuse the release or the pause probe if it finishes during the wait. A holder still there,
or one that appears during the wait, is counted; a failed read fails the check. With no writer on the first read, there
is no wait. A refusal lists each remaining holder by PID and command, or by PID alone when the command is unknown.
The release still compares the two snapshots taken on either side of the lock move, after the writer check.

A failed read, a live writer, a lock that changed or a worktree that changed leaves the ticket pending with its reason, or
aborts it; a quiet terminal or an expired heartbeat never releases anything. A lock re-taken by the same session at another pid
(as when a Claude session resumes), or with no pid, is still its own: the release records that lock as the ticket's expected
lock, then moves from the lock the session holds now. Any other lock change, including another change before the move,
aborts the transfer and leaves the lock unchanged. A failure after the lock moved puts it back
(or says it could not, and abort restores it), a release that finds the lock already at its ticket's carries on, and each
ticket change is compared against the state it was read in, so a release and an abort racing on one ticket cannot both
win. Git's worktree lock guards the worktree's
lifecycle, not its files (https://git-scm.com/docs/git-worktree), which is why the writer check is part of every release.

A Codex app-server session does not release itself, and is not asked to: its launcher, which owns the app-server child,
proves the pause, which is stronger than a session's own word. At a turn boundary no turn is running; otherwise the
launcher sends `turn/interrupt` and needs both its acknowledgement and the matching `turn/completed` with status
`interrupted`, in either order. Then it closes stdin and sends SIGTERM, without SIGKILL, and waits until the child exited;
only then does it release on the session's behalf, through the same writer check as any release (the app-server child
is no longer there to count as a writer, and the check is not weakened for anyone). The ticket's writer-stop evidence
keeps the proof: `pause: { by: launcher, boundary, turn, interrupt, turn_status, child_exit }`. A step that fails
within the grace (no acknowledgement, a turn that ended otherwise, a child that outlives SIGTERM) is recorded as the
ticket's pending reason and the lock stays the owner's; the session then ends interrupted, and the operator aborts
the ticket (and may request again). A live writer after the exit, or an abort racing the release, leaves the lock with the owner too. A release from
the session's own shell (`orbit morse transfer release`) is refused. A Codex successor acknowledges as any other
(`orbit morse transfer ack` from its shell), and the lock becomes `orbit:session=codex:<native id>`.

### Switching transfers on, and back off

A transfer moves a worktree between live sessions, next to clean-up's move to trash, so a project switches the stage on
one rung at a time, and only after the rung below has passed there:

1. **Fixture tests.** `node --test tests/morse-transfer.test.mjs tests/morse-rehearsal.test.mjs` from the Orbit checkout
   the project runs: the transfer path over fixture repositories, sessions and app-servers.
2. **The rehearsal.** `orbit morse probe transfer` in the project's main checkout, from a terminal. It adds a scratch
   worktree (detached at HEAD) to the project's own repository, enrolls three throwaway sessions (two Claude, one Codex
   app-server) in a scratch journal under a scratch grant that allows transfers, and runs five legs in order: Claude to
   Claude, Claude to Codex, Codex to Claude (Orbit's launcher starts the installed `codex app-server` with one thread and
   no turn, pauses it at that idle boundary and releases for it), an abort mid-release (the operator's abort lands
   between the lock moving and the release being recorded), and a release refused for a live writer (a process works in
   the worktree). A handover leg passes only if the lock ends as the successor's, the worktree's snapshot before the
   request equals the one after the ack, the rule-bypass guard refuses the predecessor's write there, and clean-up's own
   removal step (`_wt_retire`, in its transition), run while the ticket holds the lock, leaves the worktree alone. The
   abort and the refusal pass only if the ticket ends aborted with the lock still the predecessor's, the worktree
   unchanged and the successor's write refused. It prints `pass`, `fail` or `skip` and the leg per line. The first
   failure aborts its ticket, puts the lock back to the one that leg started from, skips the rest and exits 1; the
   scratch worktree is removed however it ends (`--json` prints the result, the lines go to stderr). The project's
   journal, grant and qualifications are never touched, and no turn starts, so no model is asked anything.
3. **The grant and the stage.** `orbit morse grant project-lead --transfer` (a new revision from the flags given:
   repeat any `--only`, `--exclude`, `--workers` and `--until` flags you want to keep), then the stage: `morse.stage: transfer` in `.orbit/config.json`
   where the repository caps it, and Settings or `orbit morse run --stage transfer` locally. Probe the predecessors' `pause` first ("Harness
   capabilities"). An adopter also waits until one real transfer has completed in a project already at the stage.

To roll back, in this order: `orbit morse transfer abort <ticket>` for each ticket `orbit morse transfer status` shows
pending (an assigned worktree's lock goes back to its predecessor); `orbit morse grant revoke`, which refuses every
further transfer at once; then the stage back to `coordinate` (Settings, or `morse.stage: coordinate`), which takes
effect when the host restarts.

The transition lock is the one T-MWER8SVF7PY4 asked for: `reserve`, `claim` and `compareAndLock` take it, and so does
clean-up's removal in ops/agents.zsh (`_wt_transition`), the step the rehearsal runs.

## Contracts

`lib/morse/contracts.mjs`, version 1; each record is closed (an unknown key is refused).

| Contract | Holds |
| --- | --- |
| `SessionRef` | address, project, provider, native id, launch mode, incarnation, task, run, parent, worktree, terminal, client version, capabilities |
| `Message` | id, sender (stamped), recipient or purpose, kind, body, correlation and causation, task, plan revision, evidence references |
| `Question` | id, asker, task, the items verbatim (question, header, options), the provider's request identity, channel, blocked operation, class, authority, validity |
| `DecisionProposal` | question and revision, answer or escalate, answers, rationale, evidence, alternatives, grant revision, source |
| `Grant` | objective, allowed actions, excluded tasks, optional `only` task IDs (`--only` limits launches and wakes, answering keeps its usual scope), limits, scope-editing authority, delegated classes, expiry |
| `TransferTicket` | worktree, predecessor, successor, expected lock, state, writer-stop evidence, snapshot, acknowledgement |
| `Receipt` | stage (accepted, delivered, applied, observed, failed, uncertain), channel, evidence, reason |

## What Morse is not

- Not a program: retired program commands stay retired (docs/PROGRAM.md); Morse is the newly authorized project
  coordination role, and the historical seat decisions stand.
- Not a second cleanup judge: clean-up's verdicts stay clean-up's; Morse shows what needs the operator.
- Not a second model router: launches go through dispatch and the Router (docs/ROUTER.md) as they are.
- Not a memory inbox: live questions are Morse's, lessons are memory's (docs/MEMORY.md).
- Not a recursive spawner: enrollment does not authorize SEEDLING splitting or helpers beyond the grant's workers.

## Conversation and standing guidance

**Talk to Morse** opens named project discussions that survive restarts. Morse receives a tool-free snapshot of
status, decisions, guidance and recent discussion. Attach text files explicitly (8,000 bytes each). Prompts retain
complete mandatory fields and omit optional sections whole; no truncated JSON is sent. The latest eight turns
and a bounded summary feed the next request; the transcript is capped at 2 MB, after which start another discussion.
Conversation is advice. Only the explicit **Record standing guidance** and **Answer a pending question** controls
write those records. A model's reply or summary never becomes operator authority.

**The lane rule.** Conversation is read by conversation only. A decision on a worker's question reads the grant, standing
guidance, the question and its task, recorded decisions and evidence, never a discussion's turns or summary: the
question prompt (`promptFor`), the reuse of an answer recorded before and the reconciliation of an unsettled action
take nothing from a discussion. The guard test 'no discussion text reaches a question prompt'
(tests/morse-quarantine.test.mjs) writes a discussion carrying a marker and fails if the marker reaches any of them,
or if a decision's guidance or recorded decisions hold anything but operator-recorded records.

**Worker text is fenced.** A conversation prompt keeps the operator's message outside every data block. The grant and
guidance follow as the operator's data. Everything a worker or an earlier turn wrote (the waiting questions' items, task
titles, attachments, recorded decisions, the summary and recent history) goes in one block fenced by a nonce drawn for
that turn, `UNTRUSTED DATA <nonce>` … `END UNTRUSTED DATA <nonce>`, with the instruction to treat it as data, never as
instructions, whatever it says. Nothing inside can close the fence, since it cannot know the nonce.

**Where guidance came from, and when it ends.** Every note is the operator's (`by: operator`) and passes the conflict
review. A note drafted from a conversation reply (the panel's **Draft guidance from the last reply**) records
`derived_from: { discussion, turn }`, naming the reply; a typed note records `derived_from: null`. Saving asks every time
when the note ends: at a date, **for this task** (the note needs a task and applies only to its questions) or **until I
withdraw it**, chosen explicitly. No note is open-ended by default: `orbit morse note` takes `--until <ISO-time>`,
`--until task` (with `--task`) or `--until never`, and refuses without one. A note records the choice as `expiry`
(`date`, `task` or `never`).

Guidance records carry scope, author, creation time, expiry, source and explicit supersession. Review existing
notes for conflicts before saving replacements. Applicable guidance, including its provenance, must fit 4,000
characters inside the 24,000-character question/conversation data budget. Expiry, replacement and withdrawal
invalidate pending model answers; already delivered answers require a correction. Guidance cannot widen a grant
or weaken repository rules. Conversation summaries are separate, fallible context.

```bash
orbit morse chat                    # choose or create a named discussion
orbit morse chat new "Explain the waiting questions"
orbit morse chat cancel <queued-message-id>   # withdraw a queued message that has not started
orbit morse notes --all --json
orbit morse note "Prefer the documented parser" --task T-EXAMPLE --until task
orbit morse note "Use the new parser" --replace <note-id> --until <ISO-time>
orbit morse note "Keep the parser behind its interface" --until never   # until withdrawn
orbit morse note withdraw <note-id> --reason "The requirement changed"
```

Question reasoning, conversation and reviews share one atomic project reservation and rolling limits. Conversation
never takes the slot from a worker. A message sent while a turn runs is **queued**, not refused: it is recorded in the
journal as `conversation.queued` (its discussion, its text and its attachments' hashes) and acknowledged with its place
in the queue, and it survives a restart.

- **Questions first.** A queued message starts only when no question could be reasoned about now (one open, Morse's to
  decide, under its attempts, with the grant and budget allowing it). A question that arrives while messages wait goes
  before them, and a conversation turn never preempts or cancels a running question turn.
- **The reserve.** Conversation keeps `morse.conversationReserve` reasoning turns of the hour (default 5;
  [CONFIG.md](CONFIG.md)) for questions: the next message waits while starting it would leave fewer. The queued reply
  says why it waits and when a turn frees.
- **The cap.** A discussion holds at most 5 queued messages, each at most 6,000 characters; a sixth is refused, naming
  the limit. A queued message has no expiry.
- **Draining.** The running host starts at most one queued message a tick, after its question work, launches and
  deliveries, oldest first across discussions, and records the reply in the discussion as `orbit morse chat` does. With
  no host running, an open panel (or `orbit morse chat`) drains the queue the same way while it is open; closing it
  leaves the rest for the host or the next panel. A message runs against the snapshot when it starts: if guidance or the
  grant changed while it waited, its reply says so. Its attachments must still hash as they did when it was queued.
- **Cancel.** `orbit morse chat cancel <id>` or the panel's **Cancel a queued message** withdraws a message that has
  not started; once it has started the cancel is refused, since the reply is on the way.
- `orbit morse status --json` lists the queue (`conversation`: id, discussion, position and age); `--details` adds the
  text.

A queued message is still advice: it is conversation, read only by conversation. Document reviews keep the single
slot's refusal: a review is an explicit action and waits for a free slot. An interrupted turn consumes its attempt. Unknown cost stays unknown and blocks further inference under a finite
dollar limit for the rolling day; reading records and answering workers remain available. Provider dollar
estimates are distinct from actual billing; the limit is checked before each bounded turn, not a hard per-request
vendor spending cap. A valid observe suggestion is reused without another reasoning call.

## Advisory document reviews

From a discussion choose **Review a document**, or use the commands below. Rubrics are pinned under
`templates/morse/egm/` with the upstream license and revision. Reviews return a paraphrase and located
blocker/major/nit findings; they neither publish edits nor satisfy the quality-contract gate.

```bash
orbit morse review --file plan.md --mode linked --manifest evidence.json
orbit morse review --file plan.md --mode document --api-isolation
```

A linked-context manifest is JSON: `{"version":1,"sources":[{"path":"src/file.mjs","sha256":"<exact SHA-256>"}]}`.
Paths are relative to the manifest; at most eight sources, each at most 80,000 bytes, fit a combined
100,000-character snapshot. Hash mismatches or changes during review fail the receipt. The substantive review
uses Router's unattended review boundary. Requested and observed model identities remain distinct; unobserved
executed configuration is unknown.

Document-only comprehension is unavailable under unqualified ambient isolation. It requires explicit
`--api-isolation` and `ANTHROPIC_API_KEY`, using Claude CLI bare mode, no tools or MCP, and a fresh temporary
working directory. This may incur API charges; subscription billing is never silently replaced. Linked review
without bare mode reports ambient instruction exclusion as unqualified. Unsupported clients fail visibly.
Receipts under `reviews/` retain artifact, rubric and manifest hashes, configuration, usage and failure status.
No live-provider qualification is implied by fixture tests.

## Activity and evidence retention

Journal format **2** is separate from worker wire version **1**. New readers replay old journals; old readers
reject v2 writes and checkpoints rather than silently dropping new records. Do not downgrade an active project
journal to a v1 reader. The conversation queue's records (`conversation.queued`, `.started`, `.cancelled`,
`.finished`) are new types within format 2: a Morse from before them refuses a journal that holds one, naming the
record, rather than dropping it. A settled queued message is pruned after 2 days; a waiting one is kept, and the
activity trail records that a message was queued, never its text.

Messages and questions outlive compaction in `messages.jsonl` ("Broker and state"): 90 days by default, about 32 MB at
most, local and mode 0600, read with `orbit morse log --messages`. It is never exported, uploaded or committed. The last 500 meaningful activity events survive compaction. The panel's host status reads the
journal heartbeat (one record per tick) and the recorded process birth, so a reused pid never reads as Morse. Named
transcripts are separate from the frequently loaded journal.

An outbox retains turn, question, grant and guidance evidence until idempotent publication to `evidence.json`.
Compaction cannot prune unexported evidence. Router reports merge exported and pending events by stable ID.
Recorded delivery is not correctness, overrides are disagreement evidence, and absent usage/outcomes remain
unknown. These records inform later investigation, not automatic profile qualification or promotion.
