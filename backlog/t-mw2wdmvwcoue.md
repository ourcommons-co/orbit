---
id: T-MW2WDMVWCOUE
title: "Research and specify session identity across providers: work versus run, subagents, unmanaged sessions and a form the operator can say"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
unblock: { kind: decision, effort: hard }
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-how-can-i-give-agent-sessions-a-proper-identifie.md", session: 8cbc11d1-63a9-468a-b750-6d3dff13ee1b }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      Review item: docs/research/session-identity.md has an "Identities today" section with one row per provider
      and launch mode (Claude interactive, background and headless; Codex interactive and headless; Mirror; BATCH
      units; provider subagents; a session started by hand outside an Orbit launcher). Each row says which
      identifiers exist, when each becomes known, and who can read it today (the session itself, a peer session,
      the operator), with a file and line or a recorded probe as its source. Each claim is labelled source-read,
      probed or unqualified. The substance is reviewed in the pull request, not proven by the check.
    check:
      command: "test -f docs/research/session-identity.md && grep -q '^## Identities today' docs/research/session-identity.md && grep -q 'Codex' docs/research/session-identity.md && grep -q 'Mirror' docs/research/session-identity.md && grep -q 'ORBIT_MORSE_SESSION' docs/research/session-identity.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: >-
      Review item: a "What the identifier names" section compares options and recommends one for each of: the work
      or one session run (covering relaunch from a handover, /clear and resume); whether a subagent has its own
      identifier or counts as its parent; a stored record or one derived from existing records; and a form the
      operator can say and type. It states how the choice sits with the five identities of T-MVUD3KAWIMP3. An
      "Operator decisions needed" section lists every choice left to the operator, with the recommendation first.
      The substance is reviewed in the pull request, not proven by the check.
    check:
      command: "grep -q '^## What the identifier names' docs/research/session-identity.md && grep -q '^## Operator decisions needed' docs/research/session-identity.md && grep -q 'T-MVUD3KAWIMP3' docs/research/session-identity.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: >-
      Review item: a "How a session learns and shows its identifier" section specifies, per provider and launch
      mode, how the identifier is set at launch, how the session itself reads it, where the operator sees it, and
      how any other session or the operator looks it up. It covers Codex and Mirror without the Claude plugin's
      hooks, launchers that strip inherited environment, and a session started by hand. A "Use as an address"
      section states what the identifier must satisfy so a later task can reach a session by it on any provider,
      including whether a Claude launch can pass it as the native session name. Every interface that does not
      exist yet is marked **proposed**. The substance is reviewed in the pull request, not proven by the check.
    check:
      command: "grep -q '^## How a session learns and shows its identifier' docs/research/session-identity.md && grep -q '^## Use as an address' docs/research/session-identity.md && grep -q 'proposed' docs/research/session-identity.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: >-
      Review item: the note says whether the identifier builds on the transcript resolver of BF-MW22ND8Y5YV2, what
      the equivalent join is for Codex rollouts and Mirror records, and in which order the two should land,
      reading that task's state at the time of the research. The substance is reviewed in the pull request, not
      proven by the check.
    check:
      command: "grep -q 'BF-MW22ND8Y5YV2' docs/research/session-identity.md && grep -qF 'thread.started' docs/research/session-identity.md && grep -qF \"r.type === 'thread.started'\" ops/dispatch_headless.mjs && grep -qF 'codexTranscript(session)' chain/transcript.mjs && grep -qF 'recorded.cwd !== real' ops/mirror_dispatch.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: >-
      Review item: a "Follow-on tasks" section lists the bounded implementation tasks minted in this pull request,
      by id, with their dependencies. A task that waits on an operator decision is BLOCKED with a reason naming
      that decision. Each minted file exists and backlog lint passes. The substance is reviewed in the pull
      request, not proven by the check.
    check:
      command: "ids=$(awk '/^## Follow-on tasks/{on=1;next} /^## /{on=0} on' docs/research/session-identity.md | grep -oE '[A-Z]{1,2}-[A-Z0-9]{12}' | sort -u); test -n \"$ids\" && for i in $ids; do test -f \"backlog/$(echo $i | tr 'A-Z' 'a-z').md\" || exit 1; done && node ops/backlog_cli.mjs lint"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-accurate
    text: The documentation index links the note.
    check:
      command: "grep -q 'research/session-identity.md' docs/README.md"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: >-
      The final PR head passes the required ci-ok whole-suite checks, tests/scan.test.mjs and
      tests/operator-docs.test.mjs included. Record the CI run id, head SHA and result in the PR body; leave local
      suite-green unset until that evidence exists. Unit agents do not run npm test locally.
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/PROVIDERS.md }
    - { kind: doc, ref: docs/research/launch-destinations-and-navigation.md }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: ops/agent_holds.mjs }
  outputs:
    - { kind: doc, ref: docs/research/session-identity.md, ac: [AC1, AC2, AC3, AC4, AC5] }
    - { kind: doc, ref: docs/README.md, ac: [AC6] }
  effects:
    writes: [docs/research/session-identity.md, docs/README.md, "backlog/*.md"]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2345b-8205-73e3-8fe8-cd2ace7d2dcc, usage: { input: 213959, cache_read: 3120512, output: 18354 }, context_pct: 50.7 }
---

## Review note (2026-11-27, checked at the head after #1583)

**Partly superseded, so narrowed.** The first anchor in the text below, "No Orbit session identifier exists", is
no longer true. Morse gives every enrolled session an address of the form `morse:<provider>:<native id>`, and a
headless run finds it in `ORBIT_MORSE_SESSION` (docs/MORSE.md). The Morse alignment design
(docs/superpowers/specs/2026-11-24-morse-alignment-design.md) records that this address meets the need there and
that this task "keeps its other questions"; the operator approved that on 2026-11-24. The title now says what is
left.

**Still open, and the task's work:** what the identifier names (the work or one run of it); subagents;
sessions started by hand and not enrolled (an interactive Codex or Mirror session); a form the operator can say
and type; and its use as an address beyond Morse. Start the note from the address that exists.

**AC4 is moot in one part.** BF-MW22ND8Y5YV2 has landed (#1488), so "in which order the two should land" has no
answer to give: the note builds on the landed resolver. The check still wants that task named, which is fine.

Two checks were fixed. AC5 called a bare `orbit`, which is the installed copy and is absent on a CI runner, and
passed on an empty heading; it now runs the repository's own lint and requires at least one task id under
"Follow-on tasks" that resolves to a file. AC1 now requires the note to mention `ORBIT_MORSE_SESSION`. All six
fail today, for the missing file. A spec block was added.

Three open tasks would consume the result (T-MVZTP6F5SCN1, T-MVZTP65OSH7B, RS-MW1GTU568YK7); none waits on it.
The choices under "Operator decisions needed" go to the operator. It writes a note and backlog files:
`consequence: low`. Complex: it settles a name that several subsystems would share.

## Summary

An agent session has no identifier of Orbit's own. Agents and the operator refer to a session by whatever handle is
to hand: a process id, a commit, a task id, a provider's session id. The operator wants one consistent identifier per
session that the session itself, every other session and the operator can read at any time, whichever model and CLI
the session runs on (Claude, Codex, Mirror) and wherever it sits (tab, background task, headless dispatch, BATCH
unit, subagent).

This task researches and specifies that identifier in `docs/research/session-identity.md` and mints the bounded
implementation tasks. It builds nothing.

## Decisions carried from the seedling

Operator decision (2026-11-05): identifiers come first. Agents need identifiers that are consistent across CLIs and readable by any agent or the operator at any time, before communication, pinging and status checks are possible.

Operator decision (2026-11-05): keep the task focused on identification of cross-model sessions. More research will be done when the task is dispatched. The later layers stay out of it.

Operator decision (2026-11-05): communication between sessions is still worth flagging as a possibility and researching further, since the persistent naming is designed to lead into that kind of work.

Operator decision (2026-11-05): the identification work may be related to BF-MW22ND8Y5YV2 (find a session's transcript by id wherever it lives), in which a healthy worktree agent looked hung. (Copied from the note with the name of the project it was detected in removed: Orbit's files name no project.)

Agent decision (2026-11-05, yolo): the task mints its implementation tasks in its own pull request, with any that wait on an operator decision BLOCKED on it. Why: T-MVUD3KAWIMP3 proposed an identity package and handed its decisions back to the operator without minting anything, by design; no task or note then picked the package up, so it was never built. Alternatives: propose packages only (rejected: the same dead end); mint them later from a second seedling (rejected: it adds an operator step for work this task has already scoped).

Agent decision (2026-11-05, yolo): bounded scratch probes are allowed, limited to sessions the task starts and ends itself. Why: T-MVUD3KAWIMP3 read source only and left provider behaviour unqualified, and whether a session can read an identifier set at launch is a provider behaviour. Alternatives: source reading only (rejected: leaves the central question unqualified); probing live operator sessions (rejected: it could disturb work in progress and trip the hold scan).

## Scope

In scope: what the identifier names, its form, where it is recorded or derived from, how each provider and launch
mode sets it, how a session reads its own, how the operator and other sessions look it up, and what it must satisfy
to serve later as an address.

Out of scope, and not to be specified here: a view of a peer's progress, a trigger for overlap checks, an
independent judge of impact, steering instructions, and any message transport. The seedling note records the
operator's decisions on those under "Later layers, not in the task". The one requirement they place on this task is
the "Use as an address" section.

## Start from what already exists

Anchors at the seedling snapshot (c31d8882); reverify against the task's base.

- No Orbit session identifier exists: no `ORBIT_SESSION_ID`, `ORBIT_TASK` or `ORBIT_TAB` in `ops`, `lib`, `chain`,
  `plugin` or the core docs.
- Provider ids: a Claude UUID, chosen by Orbit for headless launches (`chain/launch-agent.sh:236`,
  `ops/dispatch_headless.mjs:87,227`) and by Claude otherwise, found through the ancestor process and the provider's
  session record (`plugin/lib/worktree-owner.mjs:130-150`); Codex thread and Mirror conversation ids
  (`docs/PROVIDERS.md:114,212`), with `CODEX_THREAD_ID` and `ORBIT_MIRROR_RECORD` as env handles
  (`ops/dispatch_review.mjs:18-19`).
- Only BATCH units get run-scoped env: `CHAIN_RUN_ID`, `CHAIN_UNIT`, `CHAIN_SESSION_ID`
  (`chain/launch-agent.sh:254`), and only their brief states identity (`chain/briefs/AGENT.md:10`).
- A session's task is inferred from its worktree or branch (`ops/backlog_view.mjs:250-259`).
- The nearest thing to a registry is an on-demand scan, `ops/agent_holds.mjs:17-18,486`, across Claude, Codex and
  Mirror. Worktree claims are git locks, `orbit:session=<id>@<pid>` (`plugin/lib/worktree-owner.mjs:72-73`), with
  `codex:<ms>` and `mirror:<ms>` forms for the other providers.
- No hook tells a session its own id, task or peers (`plugin/hooks/hooks.json:4-57`). Codex and Mirror get none of
  the Claude plugin's hooks (`docs/PROVIDERS.md:108-110`). Whether Mirror's tools inherit the launch environment is
  recorded as unproven (`docs/PROVIDERS.md:263`).
- Launchers strip inherited identity from child environments (`chain/transports/run-dir.mjs:30`,
  `ops/dispatch_headless.mjs:105-106`).
- Claude launches pre-allocate a session id, while a Codex thread id is recorded after a turn, so the providers
  differ in when an id is known.
- Claude Code names sessions natively, by `--name` or `/rename`, and lists and addresses local sessions by that
  name: https://code.claude.com/docs/en/cross-session-messaging . Observed names are long: a brainstorm's is its
  whole topic text, a task session's a truncated task slug.
- `docs/research/launch-destinations-and-navigation.md` (T-MVUD3KAWIMP3) found five independent identities: task,
  execution session, workspace ownership, presentation destination and attention. One task can have several
  sessions, and one daemon can host several. It deferred a registry ("Qualify those joins before selecting
  persistence") and proposed an identity qualification package that was never minted. No operator decision rules
  out a registry or a single identifier.
- Prior art to weigh: MCP Agent Mail (adjective and noun names unique per project,
  https://skills.cat/skills/dicklesworthstone/mcp-agent-mail) and Gas Town (role and rig path addresses,
  https://pkg.go.dev/github.com/steveyegge/gastown).

## Research questions

1. What does the identifier name: the work, stable across relaunch, handover and /clear, or one session run?
2. Does a subagent get its own identifier or count as its parent?
3. How does a session learn its own identifier on each provider, given no Claude hooks on Codex and Mirror and
   launchers that strip env?
4. How does a session started by hand, outside an Orbit launcher, get one?
5. Does it need a stored record, or can it be derived from existing records?
6. Does it build on BF-MW22ND8Y5YV2's resolver, and in which order do the two land?
7. What form can the operator say and type?

Return each choice that is the operator's under "Operator decisions needed", recommendation first. Do not adopt one
silently, yolo included.

## Boundaries, related work and tests

Change no launcher, hook, brief, lock format, config key or schema. Mark every proposed interface **proposed**.
Probes are scratch sessions the task starts and ends itself, in scratch folders, with versions recorded; send
nothing to, and change nothing in, a session it did not start. Record a capability it could not probe as
unqualified. Never cd into, or run `git -C` against, another session's worktree.

Related: BF-MW22ND8Y5YV2 (transcript lookup by session id; read its state first), T-MVZTP6F5SCN1 (one WORKTREES
view across providers, a consumer of the identifier), T-MVZTP65OSH7B (continuing a dispatched task in its existing
session, which bears on question 1), T-MVZTP613F46M (the worktree session lock), RS-MW1GTU568YK7 (Seedling splits,
which needs parent and child identities). None must land first.

The checks are greps for headings and ids, so each criterion is a review item. Run `orbit test affected` after the
last change and the files it lists; the documentation index change is covered by the existing docs suites.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Morse addresses are historical context only. Inventory current provider, dispatch and worktree identifiers; no Morse enrollment or addressing integration is proposed by this task.

## Execution decision

Agent decision (2026-12-02, yolo): Split delivery into an independent read-only provider evidence task and four implementation tasks gated by the explicit product choices in the research brief. Why: exact lookup can ship before the operator selects lifetime, child naming, persistence, spoken form and unmanaged registration. Alternatives: block the evidence reader too (rejected: its native joins do not depend on a naming policy); publish a default naming scheme immediately (rejected: it would settle the operator’s reserved choices before review).
