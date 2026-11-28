# Morse Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One command, `orbit morse board`, shows any agent or the operator who else is working, on what, at which step and
on which files, and what has landed under the caller. Slice 1 of the design.

**Architecture:** A pure row builder (`lib/morse/board.mjs`) over inputs a thin reader gathers from records that already exist
(Morse enrollment, the process scan, plan records, task files, the main checkout's Git). Intent lines are one small file per
session. Nothing is written to the journal, nobody is messaged, and no Git runs in another worktree.

**Tech Stack:** Node built-ins, the existing Morse, plan and backlog modules, `node --test`.

**Spec:** [docs/superpowers/specs/2026-11-24-morse-alignment-design.md](../specs/2026-11-24-morse-alignment-design.md) (draft 3), section 1

[Documentation index](../../README.md)

## Global Constraints

- Build in December 2026, after the adopting project's pilot, as one backlog task. `Row` below is the shared contract with the WORKTREES view (T-MVZTP6F5SCN1): the same pull
  request adds one line to that task naming `lib/morse/board.mjs` as the source of its live-agent rows; its finished runs, empty worktrees and actions stay its own.
- **Nothing is inferred.** Identity is a native session id matched exactly, or it is unverified. A pushed branch is shown as pushed, not as landing. An unknown is shown as unknown.
- `morse.enabled` is the only switch. The command tells nobody anything, and is allowed to agents.
- Never Git in another worktree: every Git call runs in the main checkout, on refs. Never `git -C <worktree>` or a child with its cwd there.
- No transcript, prompt, diff or message text in a row. Every displayed text passes `safe` (`ops/durable_plan_view.mjs`), bounded.
- A source that fails is named in `unavailable`, whether it throws or answers so (`readState` returns `{ state, error }`; a plan observation returns `stale` or `unavailable`). An empty board must mean
  nobody is there.
- The journal gains no record type (an older Morse refuses one it does not know).
- A new runtime file is listed in `docs/REVIEW.md`, `tests/fixtures/review-coverage.json` and a `review-coverage-extra` map. A `changelog.d/` fragment.

## Review Focus

1. The process scan refused (Codex sandbox) or incomplete: enrolled agents still listed, the scan named unavailable, phase `unknown`. (Task 3)
2. A session enrolled but dead, or re-enrolled: at most one row per address, and one with no matching process marked `unverified`, never live. (Task 1)
3. Several sessions under one Codex app-server, or two agents in one worktree: one row per session, with its own status. (Task 1)
4. An intent holding a credential, control characters or a path outside the repository: refused, nothing written. (Task 2)
5. A branch already merged, missing, or not based on the base: no landings and no crash. (Task 3)

## Files

| File | Responsibility |
|---|---|
| `lib/morse/board.mjs` (create) | `boardRows`, `landedUnder`, `tellOf`, `boardText`: pure |
| `lib/morse/intent.mjs` (create) | one intent file per session: write, clear, read |
| `ops/morse_board.mjs` (create) | `readBoard`: gather the inputs, each source failing apart |
| `ops/morse.mjs`, `lib/operator-help.mjs`, `bin/orbit` (modify) | the verbs `board` and `working`; help lines |
| `lib/morse/session.mjs` (modify) | two sentences in `SESSION_NOTE` |
| `docs/MORSE.md`, `docs/PROVIDERS.md`, `docs/REVIEW.md`, `changelog.d/<task-id>.md` (modify, create) | documentation |
| `tests/morse-board.test.mjs` (create), coverage maps | tests |

---

### Task 1: The rows

**Files:** Create `lib/morse/board.mjs`, `tests/morse-board.test.mjs`, coverage entries

**Interfaces, produces:**
- `tellOf({ provider, mode, enrolled }): 'between steps' | 'when it checks' | 'not at all'`: an enrolled Claude session is the first; an
  enrolled headless Codex run (`exec`, `headless` or `app-server`) the second; everything else the third
- `boardRows({ sessions, agents, worktrees, plans, tasks, commits, intents, pushed, base, scanned, now }): Row[]`, where `sessions` are active
  `SessionRef`s, `agents` is the process scan's Map or null, `worktrees` `[{ path, branch, head }]`, `plans` `Map<path, current step | null>`,
  `tasks` `Map<id, { title, writes }>`, `commits` `Map<branch, string[]>`, `intents` `Map<address, { text, paths, at }>`, `pushed` `Set<branch>`
- `Row = { name, address, provider, mode, task, title, intent, step, files: { declared, committed }, phase: 'working' | 'waiting' | 'idle' | 'unknown',
  seen: 'live' | 'unverified' | 'unknown', pushed: boolean, tell, enrolled, worktree, branch }`
- `landedUnder({ merges, declared, committed }): [{ sha, at, subject, files }]` by the file rule: a merged code or test file matched by a declared or
  committed path with `globsOverlap`; `docs/`, `tests/fixtures/`, `CHANGELOG*`, `README*` and `backlog/` never count

Rules: each scanned agent is first expanded to its `sessions` (or its one `session`), each with its own status and cwd. An enrolled session joins the one whose id is its native id, or the
headless run whose process names its run folder (as `ops/morse_sessions.mjs` proves presence); nothing else proves it, and it is then `unverified`. A scanned session that joins no enrollment is a row with
`enrolled: false`, named from its worktree's task id, else its provider and pid. `name` is
`<provider> <task>`, else `<provider> <first 8 of the native id>`. `phase` is the session's own scanned status, else unknown. `pushed` says only that
`origin` has the branch. Sub-agents and chain supervisors are not rows; an app-server is not a row but its root sessions are. Rows sort by provider, then name.

- [ ] **Step 1: Write the failing tests**

```js
test('an enrolled Codex run joins its process by native id and shows task, step and files', () => {
  const [r] = boardRows(inputs({ sessions: [ref('codex', 'thr-1', { task: 'T-A', worktree: '/w/a', mode: 'headless' })], agents: agents({ tool: 'codex', pid: 7, session: 'thr-1', status: 'working' }) }));
  assert.deepEqual([r.name, r.phase, r.seen, r.tell, r.step, r.files.declared, r.files.committed],
    ['codex T-A', 'working', 'live', 'when it checks', 'AC2 write the parser', ['lib/a.mjs'], ['lib/a2.mjs']]);
});
```

  and, each with its exact assertion in the same style: `a re-enrolled address is one row`; `an enrolled session with no matching process is unverified, even when another of its provider runs in its worktree`;
  `two agents in one worktree are two rows`; `two sessions under one app-server are two rows with their own statuses`; `an agent in the main checkout has no branch files`; `an unenrolled Codex tab is seen and cannot be
  told`; `a session with no task shows its intent and age, else intent not stated`; `with no scan every phase is unknown and no row is dropped`; `a pushed
  branch is marked pushed and its phase is untouched`; `landedUnder ignores docs and bookkeeping and matches a declared glob`; `tellOf covers every provider and mode`
- [ ] **Step 2: Run** `node --test tests/morse-board.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the four functions; no imports but `globsOverlap` (`ops/plan_compile.mjs`).
- [ ] **Step 4: Run** it and `node --test tests/review-inventory.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(morse): the board's rows`

### Task 2: Intent lines

**Files:** Create `lib/morse/intent.mjs`; modify `tests/morse-board.test.mjs`

**Interfaces, produces** (all under `<morse dir>/intents/<sha256(address) first 32>.json`, mode 0600, folder 0700):
- `setIntent(dir, { credential, text, paths, now }): { address, text, paths, at }`: authenticates with `authenticate(load(dir).state, credential)`; `text`
  one line, 1 to 200 characters; at most 8 `paths`, each repository-relative, no `..`, no leading `/`, at most 200 characters
- `clearIntent(dir, { credential }): boolean`
- `readIntents(dir, activeAddresses: string[]): Map<address, { text, paths, at }>`: ignores and deletes nothing; an unreadable file is skipped; a file whose
  recorded address is not its name's is skipped

- [ ] **Step 1: Write the failing tests**: `a set intent is read back for its session only`; `a retired credential is refused`; `text over 200 characters, a newline, a
  control character or a credential shape (looksLikeSecret) is refused and nothing is written`; `an absolute path, .. and a ninth path are refused`;
  `clear removes only the caller's`; `a torn or foreign file is skipped`; `the file is 0600`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with `writeAtomic` (`plugin/lib/state.mjs`), refusing with `BrokerRefusal`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(morse): a session says what it is working on`

### Task 3: Gather and show

**Files:** Create `ops/morse_board.mjs`; modify `lib/morse/board.mjs`, `ops/morse.mjs`, `lib/operator-help.mjs`, `bin/orbit`, `tests/morse-board.test.mjs`

**Interfaces:**
- Consumes: Tasks 1 and 2; `readState` (`lib/morse/store.mjs`); `collect` (`ops/agent_holds.mjs`); `worktreeRecords` (`lib/backlog-index.mjs`);
  `PlanObservations` (`lib/durable-plan-observations.mjs`); `readTasks` (`ops/backlog_cli.mjs`)
- Produces: `readBoard({ main, dir, base, me, env, now, scan, git }): { rows, mine, unavailable: [{ source, why }], at }` (`scan` and `git` injectable; `mine` is the
  caller's row with `landed`, or null); `boardText({ rows, mine, unavailable }, { width }): string`

How each input is read: worktrees from `git worktree list --porcelain -z` in the main checkout; plans with `new PlanObservations().observe(common, worktree)`; tasks from the main
checkout's files; `commits` with `git diff --name-only <merge-base> refs/heads/<branch>`; `pushed` with `git for-each-ref refs/remotes/origin`; `merges` with `git log --first-parent
--merges <merge-base>..origin/<base>`. Each is one try: a failure becomes a row in `unavailable` and that input is empty or null. The scan's own refusal text is shown.
No `git fetch`: the board says when anything last fetched here (the age of `FETCH_HEAD` in the common Git folder), or that it does not know.

- [ ] **Step 1: Write the failing tests**, on a scratch repository with two worktrees and a scratch Morse folder: `the board lists an enrolled and an unenrolled
  agent with their files`; `a scan that throws leaves the enrolled rows and names the process scan`; `a journal that cannot be read names Morse and still shows the process
  rows`; `mine lists a merge that touched a file I committed, and not one that touched only docs`; `a merged or missing branch lists nothing and does not throw`; `no Git process runs outside the main
  checkout` (the injected `git` records its cwd); `the repository and the Morse folder are unchanged by a read` (digest before and after); `board works with ORBIT_DISPATCH_RUN set, and working
  without a credential is refused with exit 2`; `--json is one object with rows, mine, unavailable and at`; `escape sequences in a title are shown, not obeyed`; `text fits 80 columns`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `board [--json]` is not in `operatorVerbs`. `working "<line>" [--path <glob>]... | --clear` joins the session verbs. Text form, one agent a line, the caller's row last:

```text
Codex   T-MW…A12  Round fees up            step AC2   working, pushed   told when it checks
Claude  tab       reviewing plans (4m)     -          working   told between steps
Codex   tab       intent not stated        -          working   cannot be told
You: Claude T-MW…B07. Landed under you: #1512 fees (lib/fees.mjs). Last fetch here 6m ago.
Unavailable: process scan (ps: operation not permitted)
```

- [ ] **Step 4: Run** it with `tests/operator-help.test.mjs tests/morse-operator.test.mjs tests/ops-tooling-agent-holds.test.mjs`. Expected: PASS.
- [ ] **Step 5: Try it** in this repository: `bin/orbit morse board` and `--json`, from the dev copy and from inside an agent's shell. Expected: this session's row, under three
  seconds, no new hold on any other worktree (`node ops/agent_holds.mjs <main>` before and after).
- [ ] **Step 6: Commit** `feat(morse): orbit morse board and orbit morse working`

### Task 4: Tell agents it exists

**Files:** Modify `lib/morse/session.mjs`, `docs/MORSE.md` ("Sessions", "Operator surfaces"), `docs/PROVIDERS.md`, `docs/REVIEW.md`; create the changelog fragment

- [ ] **Step 1: Write the failing test** in `tests/morse-board.test.mjs`: `the session note names the board and working, and says nobody is messaged` (`assert.match(SESSION_NOTE, /orbit morse board/)`,
  `/orbit morse working/`)
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Added sentences, exact: *`orbit morse board` shows who else is working, on what, and what has landed under you; look before you start, and before you open a pull
  request. With no task of your own, say what you are doing with `orbit morse working "<one line>" [--path <glob>]`; it messages nobody.*
- [ ] **Step 4: Run** it with `tests/dispatch-headless.test.mjs tests/morse-claude.test.mjs tests/morse-launch.test.mjs tests/morse-doc.test.mjs tests/operator-docs.test.mjs tests/scan.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `docs(morse): the board in the session note and the guide`; run `orbit test affected` and its files, open the pull request, land on `ci-ok`.

### Task 5: Two weeks of use

- [ ] **Step 1:** Mint a task, due two weeks after the slice reaches a machine: how often agents ran `board` and `working` (session transcripts, counts only), how often `landed` was not empty,
  and five cases read by hand where it was: had the agent already merged the change, and did it act? Success is **a decision an agent made because of the board** (it waited, merged early, changed scope, or announced), found by
  reading, not the command counts. It settles whether landings are worth pushing (slice 3) and is put to the operator.

## Agent decisions

- Agent decision (2026-11-24, yolo): the board reads, and does not fetch. Why: agents call it often and share one GitHub pool. Alternatives: fetch each time (rejected: that); fetch
  when stale (rejected: a read that writes refs).
- Agent decision (2026-11-24, yolo): a pushed branch is shown as pushed and nothing more. Why: it does not prove a pull request, its checks or its order. Alternatives: `gh pr list` (rejected: a network
  call per board); call it landing (rejected: agents would wait on a guess).
- Agent decision (2026-11-24, yolo): intent lines and landings stay in this slice. Why: tabs without a task are otherwise unreadable, and landings are the one part that could change an agent's work. Alternatives: the
  roster alone (rejected: that); landings later (rejected: Task 5 needs them to measure).
- Agent decision (2026-11-24, yolo): no screen in this slice. Why: the spec's screen waits for real stories, and WORKTREES is being extended. Alternatives: a console pane now (rejected: that); a new view
  (rejected: operator decision).
