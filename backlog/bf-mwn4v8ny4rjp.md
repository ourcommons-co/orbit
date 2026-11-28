---
id: BF-MWN4V8NY4RJP
title: "Morse: the pause check and a release stop counting a session's own MCP servers and keep-awake helper, and the check's own lsof, as writers"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - BF-MWN35RU17M49
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The writer check (`writersIn`, lib/morse/transfer.mjs:56) judges a process table through a pure function a test hands rows to (`{ pid, ppid, pgid, command, cwd }` and the checking pid). With the checker under a tool call's shell, that shell a direct child of the session's client and the leader of its own process group, the rows whose working directory is in the worktree are judged so: a stdio MCP server and the client's keep-awake helper (`caffeinate`), direct children of the client in the client's process group, are not counted and are returned as helpers set aside; an MCP server started through a package runner (the runner a child of the client, the server its child, both in the client's group) likewise; a background command the session left running (a tool call's shell that leads its own group, and the command under it) is counted; a process outside the client's tree (an editor, another session's client) is counted. The same holds when the client is not the leader of its group (the probe starts the scratch client as its own child, lib/morse/probe.mjs:188). The case 'the writer check sets aside the client helpers and still counts a background writer' in tests/morse-transfer.test.mjs holds it and fails on the code before the fix."
    check:
      command: "grep -q 'the writer check sets aside the client helpers and still counts a background writer' tests/morse-transfer.test.mjs && node --test tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "Where the check cannot tell a helper from a tool call it sets nothing aside, as today: no client among the checker's ancestors (a launcher's release, lib/morse/codex-client.mjs:128, or the rehearsal run from a terminal); the tool call that runs the check in the client's own process group; a row lsof lists that the process table lacks while that process is alive. The rehearsal's live writer (`holdIn`, lib/morse/probe.mjs:510) is the checker's own child, so it is counted with or without a client above the checker. A process table that cannot be read fails the check: the release stays pending with `the writer check failed`, and the pause check records the error. The case 'the writer check sets nothing aside when it cannot tell a helper from a tool call' in tests/morse-transfer.test.mjs holds each, and tests/morse-rehearsal.test.mjs passes every leg, the release refused for a live writer included."
    check:
      command: "grep -q 'the writer check sets nothing aside when it cannot tell a helper from a tool call' tests/morse-transfer.test.mjs && node --test tests/morse-transfer.test.mjs tests/morse-rehearsal.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "The check never counts its own `lsof` or `ps`: `writersIn`, called by a process whose working directory is a fresh repository nobody else works in, returns no writer. The case 'the writer check does not count its own lsof' in tests/morse-transfer.test.mjs runs the real check in a child process started inside a temporary repository (skipped where lsof is not installed, as tests/morse-rehearsal.test.mjs:26 skips) and fails on the code before the fix, where lsof lists itself with the checker's working directory."
    check:
      command: "grep -q 'the writer check does not count its own lsof' tests/morse-transfer.test.mjs && node --test tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    covers: regression-test
    text: "A refusal names what blocked it. Each counted process carries a bounded name: its executable and first argument, each without its folder, at most 60 characters, so no later argument reaches the journal or the probe's record. The release's pending reason (lib/morse/transfer.mjs:135) and `compare('pause', ...)`'s reason (lib/morse/probe.mjs:139) print each process as `<pid> <name>`, and the pid alone for a row with no name, so a record written before this change and an injected `{ pid, cwd }` row still read. The helpers set aside are named in the `probe.pause-check` event, in the probe's evidence line and in the ticket's writer-stop evidence (lib/morse/transfer.mjs:153). The case 'a refused pause check names each process by command' in tests/morse-probe.test.mjs and the live-writer case in tests/morse-transfer.test.mjs (line 68) hold it, with a command line whose third argument is a marker that neither the reason nor the recorded event may contain."
    check:
      command: "grep -q 'a refused pause check names each process by command' tests/morse-probe.test.mjs && node --test tests/morse-probe.test.mjs tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    done: true
    text: "docs/MORSE.md says, in the pause probe's paragraph ('Harness capabilities') and in 'Transfers', which processes the writer check sets aside (the releasing session's own helpers, which its client started in the client's own process group, such as a stdio MCP server and the keep-awake helper; and the check's own lsof), why (they act only when the client asks, and the client is the session that paused), when it sets nothing aside, that a refusal names each process by command, and that the two-snapshot comparison is unchanged. changelog.d/bf-mwn4v8ny4rjp.md says what the next `orbit update` changes: a pause probe and a release that were refused for those processes now go through, and a refusal names commands."
    check:
      command: "grep -q 'own process group' docs/MORSE.md && test -f changelog.d/bf-mwn4v8ny4rjp.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/transfer.mjs }
    - { kind: path, ref: lib/morse/probe.mjs }
    - { kind: path, ref: lib/morse/codex-client.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: ops/agent_holds.mjs }
    - { kind: path, ref: tests/morse-transfer.test.mjs }
    - { kind: path, ref: tests/morse-probe.test.mjs }
    - { kind: path, ref: tests/morse-rehearsal.test.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "writersIn's judgement of a process table: the session's own helpers set aside, every other process in the worktree counted, nothing set aside where the two cannot be told apart", ac: [AC1, AC2, AC3] }
    - { kind: interface, ref: "the refusal text of orbit morse transfer release and of orbit morse probe claude pause, and the helpers named in the evidence each records", ac: [AC4] }
    - { kind: doc, ref: "docs/MORSE.md, 'Harness capabilities' (the pause probe) and 'Transfers'; changelog.d/bf-mwn4v8ny4rjp.md", ac: [AC5] }
  effects:
    writes: ["lib/morse/transfer.mjs", "lib/morse/probe.mjs", "plugin/lib/worktree-owner.mjs", "docs/MORSE.md", "changelog.d/bf-mwn4v8ny4rjp.md", "tests/morse-transfer.test.mjs", "tests/morse-probe.test.mjs", "tests/morse-rehearsal.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f3e4-c58e-77d2-8f30-a2063ab3d55c, usage: { input: 113095, cache_read: 2943872, output: 18079 }, context_pct: 47.1 }
---

Morse hands a worktree from one session to another only after a writer check shows nobody else works in it. That check counts the releasing session's own helper processes, and its own `lsof`, as writers. So `orbit morse probe claude pause` cannot pass for an operator who has an MCP server configured, and a real `orbit morse transfer release` from a session's shell is refused for the same processes. EN-MWK1WQUCI4XH's AC2 needs Claude `pause` probed and its AC1 needs one real transfer, so this gates Morse's `transfer` stage.

## What is wrong

`writersIn` (lib/morse/transfer.mjs:56-69) runs `lsof -a -d cwd -F pn` and counts every process whose working directory is inside the worktree, except the checker and its ancestors (`ancestors`, lib/morse/transfer.mjs:44-53). It has three callers: the release (`releaseTransfer`, lib/morse/transfer.mjs:134-135, reached from `transfer release` at :231), the pause probe's check (`pauseCheck`, lib/morse/probe.mjs:95-105, judged by `compare` at :135-143 and run by the scratch session as `probe.mjs pause-check`, :153 and :656-658), and the Codex launcher's release after its child exited (lib/morse/codex-client.mjs:128).

**Observed, 2026-11-19, on the operator's machine** (Claude Code 2.1.311, installed Orbit 2026.11.19-1): `orbit morse probe claude pause` printed `pause check: 5 other writer(s); snapshots equal`. The probe's record (events.jsonl, event `probe.pause-check`, 2026-11-19T05:47:09.347Z) listed five pids, each with the scratch repository as its working directory. Four were still alive minutes later, every one a direct child of the scratch session's client and none a writer: three stdio MCP servers (`node <server script>`) and the client's keep-awake helper (`caffeinate -i -t 300`). The fifth had exited. The two snapshots were equal: nothing wrote.

**Reproduced the same day on main (479c66c3), from a session's own shell**, with `writersIn(<the session's worktree>)`: eight pids. Read with `ps -o pid=,ppid=,pgid=,stat=,comm=`:

| What | Parent | Process group | Should it count |
|---|---|---|---|
| three stdio MCP servers | the client | the client's | no: a helper |
| `caffeinate` | the client | the client's | no: a helper |
| a background tool call's shell (`zsh -c ...`) | the client | its own (it leads a new session and group, no terminal) | yes |
| the command under that shell | that shell | that shell's | yes |
| another session's client working in the same worktree | its own terminal | its own | yes |
| one pid gone by the next `ps` | the checker | | no: the check's own `lsof` |

Two causes, then, in one function:

1. **Helpers are siblings, not ancestors.** The client starts its stdio MCP servers and its keep-awake helper as children with the session's working directory, so they inherit the worktree as cwd. They are siblings of the tool call's shell that runs the check, so `ancestors` does not cover them.
2. **`lsof` lists itself.** `writersIn` starts `lsof` with no `cwd`, so it inherits the checker's, which is the worktree in both session-side callers (the release runs from the session's shell, the pause check from the scratch session's). `lsof` (4.91, macOS) lists its own pid with that cwd: `spawnSync('lsof', ['-a', '-d', 'cwd', '-F', 'pn'])` from a folder printed `p<its own pid>` followed by that folder, and with `cwd: '/'` printed `/` for itself. The child is not an ancestor, so it is counted. A session with no helper at all would still read one other writer. This is the likely fifth pid of the operator's record; step 1 confirms it.

The tests do not see either: a case injects `writers` (tests/morse-transfer.test.mjs:48, :71, tests/morse-probe.test.mjs:158-165, the rehearsal's `boundaries`), or runs the real check from outside the worktree it checks (the rehearsal's command case, tests/morse-rehearsal.test.mjs, 'orbit morse probe transfer prints a line per leg'), where neither the checker's cwd nor a client's helpers are in the scratch worktree.

What `compare` and the release say today is pids only (lib/morse/probe.mjs:139, lib/morse/transfer.mjs:135), so the operator had to run `ps` by hand to learn what blocked the probe.

## Root-cause hypothesis

The writer check reads "working directory in the worktree, and not my ancestor" as "a writer". That is false for two kinds of process: those the session's client started for itself in its own process group, which act only when the client asks, and the `lsof` child the check itself starts in the worktree. Confirming evidence: on the code before the fix, the pure judge's fixture (AC1) counts the helper rows, and the real check run from a fresh temporary repository (AC3) returns one row whose pid is its own `lsof` child's (`spawnSync(...).pid`). Refuting evidence would be an empty result from that fresh repository, or helper rows that share an ancestor with the checker below the client.

### Reproduction on parent adc08373

`node --test --test-name-pattern='the writer check' tests/morse-transfer.test.mjs` failed both new cases. In the empty temporary repository, `writersIn(process.cwd())` returned one row (pid 64062, cwd the temporary repository). Repeating the call while recording the pid returned by `spawnSync('lsof', ...)` printed `{ writerPids: [ 83089 ], lsofPid: 83089, alive: false }`. The child's inherited cwd at lib/morse/transfer.mjs:58 accounts for the row.

The parent had no pure judge. Feeding the AC1 fixture's cwd and parent rows to its existing `writersIn('/repo')` at the ps/lsof boundary printed `counted [40, 41, 42, 43, 50, 51, 60, 61]`. Its ancestor filter at lib/morse/transfer.mjs:64 counted all four helpers (40–43) alongside the four independent writers. These observations confirm the hypothesis above.

## The rule

Read one process table (pid, parent, process group, command) and judge each process whose working directory is in the worktree:

1. The checker and its ancestors are never counted, as today.
2. Find the releasing session's client: the nearest ancestor of the checker that is a client, recognised as `operatorSession` recognises one (`claudeComm`, plugin/lib/worktree-owner.mjs:192; share that test, do not write a second). None found: set nothing aside.
3. Take the checker's own ancestor that is the client's direct child: the tool call running the check. If it is in the client's process group, this client does not separate tool calls from helpers: set nothing aside.
4. Otherwise a process is the session's own helper, and is set aside, when it descends from the client and its process group is the client's (compare with the client's group, not its pid: a client another process started is not its group's leader).
5. Every other process is a writer and is counted: a background command the session left running, a test run, a dev server, an editor, another session.

Helpers set aside are returned beside the writers and recorded, so an exemption is never silent. The two-snapshot comparison is unchanged and still follows the check, in the release and in the probe.

What the rule leaves, and why that is accepted: a helper could write if the client asked it to (an MCP server with a file tool). The client is the releasing session, which the check already trusts as an ancestor and which has paused; after the release the lock is `orbit:transfer=<ticket>` and then the successor's. A command a helper itself started in the client's group is set aside too; the snapshots are the check on that.

Agent decision (2026-11-19, yolo): the writer check sets aside a process only when it descends from the releasing session's client and is in the client's own process group, and only while the tool call that runs the check is itself outside that group; everything else with its working directory in the worktree is counted as today. Why: on Claude Code 2.1.311 the client starts its stdio MCP servers and its keep-awake helper in its own process group, and starts every tool call's shell, background ones included, as the leader of a new session and group (the table above), so the group is the line the client itself draws between its helpers and the commands a session leaves running; the check's own lineage is a live sample of that line on every run, so a client that stops separating tool calls sets nothing aside instead of hiding a writer. Alternatives: exempt direct children of the client that match the session's MCP configuration, plus `caffeinate` by name (rejected: the client reads that configuration from several files and scopes of its own, and a server's process title need not match its configured command, since a script with a shebang shows as `node <path>` and a package runner retitles itself, so a missed match keeps the refusal for that operator and Orbit would have to follow the client's config format); count a process only when it holds a file open for writing under the worktree (rejected: a test run, a dev server or an editor holds no file open between writes, so the check would pass with a real writer running); exempt every descendant of the client (rejected: a background test run or dev server the session started is a descendant, and it is what the check exists to refuse); exempt any direct child of the client that is not a shell (rejected: a shell may exec its command, which is then a direct non-shell child and a writer).

Agent decision (2026-11-19, yolo): the check's own `lsof` is fixed in this task, by starting it outside the worktree and dropping its pid from its rows, not by exempting the checker's children. Why: it is the same function and the same symptom, and without it a session with no helper still reads one other writer; the rehearsal's live writer is a child of the checking process (`holdIn`, lib/morse/probe.mjs:510), so exempting the checker's children would pass the leg that must refuse. Alternatives: a separate task (rejected: both edit the same dozen lines of `writersIn`, and either alone leaves the probe failing); exempt every child of the checking process (rejected: it hides the rehearsal's live writer and any command a releasing script started).

Agent decision (2026-11-19, yolo): a process is named by its executable and first argument, each without its folder, at most 60 characters. Why: the reason is written to the journal and to the probe's record, and a full command line can hold a credential: a tool call's shell carries the session's exported variables in its `-c` text (seen in `ps` on 2026-11-19). Alternatives: the full command line (rejected: it would journal credentials); the executable alone (rejected: `node` three times does not tell the operator which server blocked the release).

Agent decision (2026-11-20, yolo): keep the writer array return and collect helpers through an optional argument. Why: direct callers and the injected reader still return the same list, while the probe and release can record both groups. Alternatives: return an object from every reader (rejected: existing array callers would break); attach helpers as a property on the array (rejected: JSON serialization drops array properties).

## How

Follow templates/kinds/bugfix.md: write the AC3 and AC1 cases first and run them on the parent commit.

1. Reproduce. AC3's case: a child process started in a temporary repository imports `writersIn` and prints its result; on the parent commit it holds one row, and that row's pid is not alive afterwards. Record the command and the output in this file.
2. In lib/morse/transfer.mjs, read the process table once, before `lsof`: `ps -ww -axo pid=,ppid=,pgid=,args=` under `LC_ALL=C`, parsed as `psProcs` parses its rows (ops/agent_holds.mjs:173-182). Start `ps` and `lsof` with `cwd: '/'` (as ops/keep_awake.mjs:54 starts its own child) and drop the `lsof` child's own pid from its rows. `ancestors` can read the same table instead of one `ps` per ancestor. A pid `lsof` lists that the table lacks is read again; still unknown and alive, it is counted with no name; gone, it is not a writer (ops/agent_holds.mjs:150-168 handles the same race).
3. Put the rule in a pure function over rows, exported for the test. `writersIn(worktree)` reads the real table and calls it. Keep the injected `writers` seam working as it is (a function returning `{ pid, cwd }` rows: the tests, the rehearsal at lib/morse/probe.mjs:551 and the Codex launcher pass one) and carry the helpers beside the writers without changing what those callers pass.
4. Name each process (the third decision) where the row is built, so no caller ever holds a full command line. Print `<pid> <name>` in the release's pending reason and in `compare`'s pause reason; keep the pid first, since the rehearsal's live-writer leg looks for it (lib/morse/probe.mjs:604) and tests/morse-rehearsal.test.mjs:75 reads `(4321)` for an injected row with no name.
5. Record the helpers: in the `probe.pause-check` event and `compare`'s evidence line (keep `no other writer` and `two snapshots a second apart equal`, which tests/morse-probe.test.mjs:105 reads), in `probe.mjs pause-check`'s printed line, and in the ticket's `writer_stop` (an object the contract leaves open, lib/morse/contracts.mjs:214).
6. docs/MORSE.md and the changelog fragment (AC5). Search for siblings: `compareCodex`'s cwd line (lib/morse/probe.mjs:417) prints pids the same way and may take the same formatter, with no change to what it counts; anything else goes under Found work.

## Tests that prove it

- tests/morse-transfer.test.mjs, 'the writer check sets aside the client helpers and still counts a background writer': a fake table with a terminal shell, the client (its own group's leader), the tool call's shell (child of the client, leader of its own group), the checker under it, and, all with cwd in the worktree: an MCP server and `caffeinate` (children of the client, the client's group), a package runner with a server under it (the client's group), a background shell that leads its own group with a `node` writer under it, and an editor under the terminal shell. Writers: the background shell, its child and the editor, each with its bounded name. Helpers: the other four. Then the same table with the client as a child of a probe process whose group it shares: the same answer.
- The same file, 'the writer check sets nothing aside when it cannot tell a helper from a tool call': the table with no client above the checker and a holder that is the checker's child (the rehearsal's shape): the holder and the helper-shaped rows are all counted. The table with the tool call's shell in the client's group: nothing set aside. A row with cwd in the worktree and no table entry, alive: counted with no name. A table read that throws: `releaseTransfer` leaves the ticket `pausing` with `the writer check failed`, and the lock is the owner's.
- The same file, 'the writer check does not count its own lsof': the real `writersIn` from a child process in a temporary repository returns `[]`.
- The same file, the live-writer case (line 68): an injected `{ pid: 4321, cwd, command: 'node server.mjs' }` gives a reason holding `4321 node server.mjs`; an injected `{ pid: 4321, cwd }` still gives `4321`.
- tests/morse-probe.test.mjs, 'a refused pause check names each process by command': `pauseCheck` with a writer and a helper, then `compare('pause', ...)`: the reason names the writer as `<pid> <name>`; with no writer, the evidence names the helper; a table row whose command line carries a marker as its third argument leaves no marker in the reason or in events.jsonl. An event with `writers: [{ pid, cwd }]` and no names (the old shape) still compares.
- tests/morse-rehearsal.test.mjs: unchanged cases still pass, 'orbit morse probe transfer prints a line per leg' included, which runs the real check with the live writer as the test process's child.

## Checks

On the parent, the checker counted its own `lsof` and treated the client's helper siblings as independent holders. The new check runs its process readers from `/`, drops the exact `lsof` PID and uses the checking tool call's process group to distinguish helpers. The empty-repository regression now returns `[]`. The process fixture counts the background shell, its command, the editor and the other client, and records four helpers. All five transfer rehearsal legs passed locally, including the refusal for the checking process's live child.

## After it lands

The operator runs `orbit morse probe claude pause` again on the installed client (it needs a terminal and starts a paid scratch session, so it is not a criterion here). Its qualification is what EN-MWK1WQUCI4XH's AC2 records.

## Out of scope

- A Codex app-server session's pause: its launcher proves it by the child's exit (lib/morse/codex-client.mjs), and with no client above the launcher the rule sets nothing aside there.
- The transfer state machine: request, release, ack and abort, the lock moves and the ticket's states are unchanged.
- The rehearsal's legs, other than keeping them green.
- Reading the client's MCP configuration, or a config key that lists helper commands (the first decision's rejected alternative).
- The clean view's own quiet list (`QUIET`, ops/clean_view.mjs:178) and the hold scan (ops/agent_holds.mjs): they answer other questions.

## Related

EN-MWK1WISW1QQ3 (DONE) built the Claude probes and EN-MWK1WJSTM602 (DONE) the Codex transfer path, whose task says not to weaken the writer check for Claude: this task keeps every real writer counted and names what it sets aside. This task waits on BF-MWN35RU17M49 in `depends_on` for file-overlap sequencing only (both write lib/morse/transfer.mjs, tests/morse-transfer.test.mjs and docs/MORSE.md, and `orbit drain` does not check file overlap); it needs none of that task's behaviour. Member of EN-MWN36015LQNW.
