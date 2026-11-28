# Morse alignment: agents stay in step without interrupting each other

Date: 2026-11-24. **Status: draft 3. Draft 2 was approved on 2026-11-24; its two checks
ran that day; the operator chose the direction ("go with that") and approved draft 3 on 25 November. Nothing here is built.** Builds in December 2026
or later, after the adopting project's pilot. Reviewed by Codex (Socrates) and a fresh builder; their findings are folded in.

[Documentation index](../../README.md)

## What the checks changed

| Found ([impact](../../research/morse-impact.md), [steering](../../research/morse-codex-steer.md)) | So |
|---|---|
| Jev cannot tell which landings matter from titles and file names | Jev does not judge landings |
| Jev ranked 24 of 24 announcements written in words, an easy set | **Agents say what changed; Jev judges that sentence**, after a harder test (check 0c) |
| [Check 0c](../../research/morse-sentences.md): pass on its held-out half (46 of 49 impacts, 2 of 72 false tells), but 11 of 73 on the other half; pooled, precision 0.749 at the 0.22 share, a hair under the bar | **`watch` only**, with Jev unproven. Real announcements decide, and the 0.82 threshold is not carried forward |
| A landing that shared no file with the work mattered in 0 of 60 (under 6%), one that shared code or tests in 23 of 105 | The file rule finds landings, with no model, and a sentence is judged only for agents it could reach |
| The file rule is right about one time in four | A landing never interrupts: it waits for the agent's next natural stop |
| Real impacts: at least 25, plausibly up to 60, in seven weeks | Small enough that noise would cost more than it saves. Every part earns its place by measurement |
| One agent of two ignored a notice it was told | A reply is asked for, and silence is shown |
| A plan's steps never changed in the history | Plan changes arrive as words (`tell`) and as edits to a task, not as plan diffs |

## Intent

Several agents work at once, on Claude and Codex, in drains and in tabs. When one changes something another depends on
(a file, a plan, a decision), the other should learn of it and adjust, without the operator carrying the message and
without agents interrupting each other over things that do not matter. Morse routes. An independent judge, Jev, decides
what matters. The operator is asked only when agents cannot settle it within the operator's rules.

Sources, all the operator's: the seedling of 2026-11-05 on session identity ("Later layers": view, trigger in code,
independent judge, options only on impact, back-end messaging), the seedling of 2026-11-15 (agents message each other
hands-free; Morse is the head agent), and 2026-11-24 ("ensure alignment among all agents running concurrently as to
changes to plans"; approved: the collaboration view, and Jev as judge).

## Why it is not there today

Morse has addresses, a broker, `orbit morse send` and `orbit morse inbox`, and delivery to Claude. An agent can list
enrolled sessions and their tasks with `orbit morse status --json`, but is not told to, and the list has no step, files
or intent. Nothing notices that one agent's work bears on another's, and nothing says when to speak. Orbit's journal on
one machine, 16 to 24 November, holds **no** session-to-session message. The one alignment signal is the drain's
`main-moved` notice: a file comparison, for that drain's own live runs (`ops/drain.mjs` `mainMovedNotice`).

A replay of one machine's dispatch folder, 29 October to 24 November (230 headless runs that landed):

| Observed | Count |
|---|---|
| Landings on `main` while some other run was working | 338 |
| …that changed a file the working run also ended up changing | 91 |
| …of those, code or tests (not docs or fixtures) | 54, on 30 runs |
| …of those 54, from outside any headless run (a tab, the operator) | 17 |
| …of those 54, received by a Codex run | 33 |

*Corrected by the replay (2026-11-24):* the first row counts (run, landing) pairs, and 71 of the 338 were backlog-only
merges. The committed list (`docs/research/morse-impact/pairs.json`) has 273 run pairs, 52 of them sharing code or tests,
and 377 more on task branches with no headless run.

This measures **exposure, not harm**: a shared file is not proof of rework. It comes from one script whose event list is
not yet kept; slice 0 commits the script and the list. It leaves out interactive tabs, plan changes and other machines.
What it does support: most landings share no file with a given agent, so telling everyone would mostly be noise; and Codex is the
main receiver. File comparison also cannot see a changed plan or rule. Observed on 24 November: a landing changed how
routed Codex launches are checked while another session was advising the operator on that launch. They shared no file,
and nobody told it.

## Goals, non-goals, anti-goals

**Goals**

1. Any agent, and the operator, can see who else is working, on what, at which step, in one command.
2. A change that would alter another agent's work reaches it before its pull request opens, at a safe point.
3. Morse delivers few messages the receiver did not need.
4. Claude and Codex are both senders and receivers.
5. The operator sees agents collaborating, and is asked only about conflicts they could not settle.

**Non-goals**: chat between agents; a second scheduler or worktree owner (drains, dispatch and transfers stay as they
are); cross-project messages; messages between machines (others' work is seen when it lands on `main`); driving an
interactive Codex tab; Mirror delivery; a new identity scheme.

**Anti-goals**: noise; an agent judging its own impact; a message treated as permission; silent failure; a model call
per agent query.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A. Hub: Morse notices, Jev judges, Morse tells the affected agents (chosen by the operator, 24 November)** | One place for rules, records and limits. Needs the host running and a judge that proves itself. |
| B. Agents message each other directly (the client's own cross-session messaging) | Least to build. Claude only, no independent judge, no shared record, and nothing decides when. |
| C. Extend the drain's `main-moved` notice to every agent | Reliable, cheap, and already selective. Files only, so it misses plans and decisions. Kept underneath A. |

## How it works

```
 BOARD  who is here, on what, and what landed under you          (anyone asks, any time)

 an agent SAYS what changed ──► JUDGE ──► told SOON ──► reply ──► settled
                                Jev       Morse         agent     or the operator
 a change LANDS on files in common ──► listed at the next natural stop
```

### 1. Board: who is here

A read-only projection, one row per live agent, from records that exist: Morse enrollment (`SessionRef`), the process
scan (`ops/agent_holds.mjs`), the task and its `spec.effects.writes`, the durable plan's current step, and the branch's
commits against the base. Uncommitted edits are left out: the repository's rule is never to run Git in another session's worktree,
even to read (the drain alone does, for its own workers). The row says so.

- Row: short name, address, provider, task and title or intent line, current step, files (declared and committed), phase
  (working, waiting, idle, unknown), whether its branch is pushed, and **how it can be told** (between steps, when it checks, not at all).
- `orbit morse board [--json]`, allowed to agents; the session note names it. No transcripts or prompts.
- For the caller's own row, **landed under you**: merges on the base since its branch left it that share code or tests with what it declared
  or committed, by the file rule. Pulled, not pushed: it needs no host and interrupts nobody.
- A session with no task states its intent: `orbit morse working "<one line>" [--path <glob>]...`, `--clear` to withdraw.
  Without one, its row shows branch and files and "intent not stated". An intent is a small file per session beside the
  journal, not a journal record: it is nobody's authority, and an older Morse refuses a journal holding a type it does not know.
- Agents Morse did not enroll (an interactive Codex tab, Mirror) appear as "seen, cannot be told".
- A source that fails (the process scan inside a sandbox) is named as unavailable, never shown as "nobody is here".

**Identity.** The operator decided on 2026-11-05 that identifiers come first (T-MW2WDMVWCOUE). Enrollment has since given
each enrolled session an address, `morse:<provider>:<native id>`, which meets the need here; unenrolled sessions are out
of reach whatever they are called. That task keeps its other questions. The operator approved this exception on 2026-11-24.

**The WORKTREES view.** T-MVZTP6F5SCN1 extends WORKTREES to every worktree and agent pair, by operator decision rather
than a new dashboard. The row-building function is shared, whichever lands first. WORKTREES stays the place to manage
worktrees; the existing MORSE console shows the collaboration. No third screen.

### 2. Notice: two kinds

| Kind | Raised when | Who may be told | How it is decided |
|---|---|---|---|
| **said** | an agent announces `orbit morse tell "<what changed>" [--path <glob>]...`, at most 600 characters; or a live task's criteria, writes or `depends_on` changed on `main` (Morse words it from the task) | live agents it could reach (below), but the author | **Jev** |
| **landed** | `origin/main` moved: one per merge that changes more than `backlog/` bookkeeping; the host fetches at most once a minute | live agents whose declared or committed files share code or tests with it | the **file rule**, no model |
| **guidance** | the operator records or withdraws standing guidance | every agent in its scope | not judged: it is the operator's word |

`tell` names no recipient: the agent says what changed, Morse decides who needs it. The session note and the brief say when:
*a decision, interface, rule or plan others may build on has changed, or your scope has*, with a one-line example. It is not progress reporting.

**Who a sentence could reach.** With `--path`, agents whose declared or committed paths overlap it, whose task depends on the author's
or the reverse, or who share its initiative; an agent with neither task nor paths is always included. Without `--path`, every live agent. The replay says a
change sharing nothing rarely matters (0 of 60); it does not say never, so twenty skipped pairs a week are labelled blind.

**Will agents announce?** Nothing in the journal shows one agent messaging another, so this is the design's largest
unknown. Two prompts, both words only: the brief asks at each plan change and before a pull request opens, and a merge
whose `changelog.d/` bullet exists is offered to its author as a ready-made announcement. Announcements per landing is a measured number.

### 3. Judge: Jev, on sentences

A gate in `lib/gates/` named `impact`, options `tell` and `quiet`, on the existing client (TypeSafe, pinned `jev-1.14.0`).
One request per (sentence, agent it could reach), by the request the replay used (its `request.mjs`, moved to `lib/morse/` unchanged).

- **Asked**: the question the checks registered. The answer is one probability against one fitted threshold. Jev explains nothing.
- **Sent**, at most 3,000 characters after secret redaction: the sentence and its paths; the work's task title and first summary
  paragraph or intent line, current plan step, and file names. **Never** pull request bodies, source, diffs, transcripts,
  prompts, replies or guidance. The note tells agents that `working` and `tell` text may go to the judge.
- **Independence**: neither author nor receiver votes, and Morse's own reasoning model does not override it.
- **A wrong "quiet" is no worse than today.** The drain's `main-moved` notice, the merge, the tests and the landing checks are untouched.
- **Jev unavailable, or the cap (300 a day) reached**: the sentence waits, durably, for up to two hours or until the receiver ends,
  then is shown as `not judged`. The board, the screen's header and `orbit morse status` say "judge off". Never silent.
- **Cost**: at Orbit's recorded price, 300 requests are about 1 to 2 US cents a day, metered in `lib/router/jev-meter.mjs`.

### 4. Tell: two speeds

| Speed | For | Claude | Codex, headless | Others |
|---|---|---|---|---|
| **Soon**: at the next tool call or stop | a sentence Jev said `tell` on, guidance | the plugin hook, works today | `turn/steer`, proved on 0.171.0 between commands | an idle tab at its next tool call; a Codex tab or Mirror: "cannot be told" |
| **Before you push**: at the next natural stop, joined into one | landings by the file rule | the hook, at a stop or the agent's own next `git fetch`, `git merge` or `git push` | the run inbox, read at phase boundaries and before every push (the drain already does this for its own runs, and Morse does not repeat it) | on the board only |

One Morse message (`kind: notice`, `from: morse`), at most 600 characters. For a sentence: the author's words quoted as data, who and which task,
why you are told, how to reply. For landings: one line each, at most five, then a count. The existing stamp stands: information, not
approval. A steer's acceptance is recorded as **accepted**, not delivered; only a reply or a later read is **read**.

**How much the landing note adds is doubtful.** In 24 of the 26 real impacts the branch later merged or was noticed anyway, so the note
must earn its place: slice 3 measures how often it arrived before the agent already had the change, and drops it under one in four.

Limits: one message per event and agent; at most six soon-messages an hour per agent, the rest held and shown. A message is
never an event, so messages cannot cause messages. An event superseded before delivery is dropped as stale.

Moving Codex to app-server is slice 4's, per launch, as below.

### 5. Reply, and conflicts

The receiver replies once: `orbit morse reply <notice> adjusted|no-effect|conflict "<one line>"`. No reply is not an
error; the screen shows "told, no reply".

A `conflict` is **put to a person, not settled by Morse**. It opens an ordinary Morse question from the receiver, both sides quoted as
data, triaged by its words as any question is, so it can only become more restrictive, never less. At the `answer` stage
and under the grant Morse may answer it where it already may; else it is the operator's, in FOR YOU. What has landed, `depends_on` and which pull
request opened first are shown with it as facts, not as rules. The answer reaches both sessions.

**Automatic settlement is parked.** Draft 2 let Morse apply "what landed stands" and a fixed class. There has been no
recorded conflict to learn from, and "first" is not "right". It returns, if ever, after five real conflicts and what the operator decided on them.

Morse edits no worktree, moves no lock and changes no task. "Wait" is the agent's choice within its run; a drain still owns launch order.

### 6. The screen

The MORSE console opens on collaboration. Talk, guidance and question answering stay, behind keys.

```
 MORSE  ● 4 agents working                      nothing needs you
 ─────────────────────────────────────────────────────────────────
 Codex   T-…A12  levy notices      step 3/5   ● working
 Claude  T-…B07  interest rules    step 2/4   ● adjusted 14:02
 Codex   T-…C33  register          step 1/3   ◌ waiting for T-…B07
 Claude  tab     reviewing plans   not stated ● working
 ─────────────────────────────────────────────────────────────────
 14:02  A12 changed the interest file → told B07 → B07 adjusted
 13:40  A12 said "fees round up" → Jev: not C33 → no message
 ─────────────────────────────────────────────────────────────────
 enter details · t talk · q quit
```

"Nothing needs you", or the list of what does, comes first. Times are local. One sentence per story; addresses and
delivery fields are behind Enter. The header says "judge off", "Morse stopped" or "cannot reach 1 agent" when true.
Worker status and report notes (today messages from Morse to nobody, shown as `pending`) become activity on that agent's
row. The detailed look is its own design pass, once slice 3 has real stories to show.

## Switches and authority

- `morse.align`: `off`, `watch` (board, events and judgements recorded, nobody told) or `tell`. **Unset is `off`.** The
  repository's value is the ceiling; a local setting may only lower it. It is independent of `morse.stage` and adds no grant class.
  The board and intent lines need no switch beyond `morse.enabled`: they tell nobody anything.
- `morse.alignJudge`: repository only, default false, whether task text may go to the judge. Orbit's own config sets it
  when this ships (the operator approved Jev as judge on 24 November, and Orbit's searches already use that door). An
  adopter's operator chooses. Without it nothing said is judged or
  delivered, the board says "judge off", and landing notes still work.
- Moving a project to `tell` is the operator's.
- The broker stamps senders. The drain's rule stands that a worker's run inbox takes no other worker; messages here come
  from Morse. Peer text is data, fenced, and nothing in it becomes a command.

## How we will know it works

| Measure | Bar | Truth |
|---|---|---|
| Recall on sentences: real impacts Jev says `tell` on | 0.90, lower end at least 0.75 | check 0c's held-out labels, then a blind weekly sample |
| Precision on sentences, at the share of reachable pairs that really matter | 0.75 | the same |
| Beats "tell everyone it could reach", and Haiku on cost per correct verdict | yes | the same items |
| Sentence read before the receiver's pull request opens | 90% | journal times, a reply or a read |
| Told soon but not needed | at most one in four | replies, plus the blind sample, since a receiver may be kind to itself |
| Landings listed before a push that were no use | no bar: it interrupts nobody; reported | replies |
| Announcements per landing that changed an interface, rule or plan | reported weekly; under one in four after two weeks of slice 3 means agents do not speak, and goes to the operator | blind sample of landings |
| Missed | each merge conflict, duplicated task or overlap-caused red CI between live agents, checked weekly | git, CI |

**Results of the first checks.** 0b **passed**: a notice reaches a running Codex turn, and one sent to another turn or after the turn
completed is refused; in two unprimed runs one agent followed the notice and one ignored it. 0a **failed**: 26 real impacts in 208
pairs (4.3% of all pairs, weighted: at least 25 in seven weeks, plausibly up to about 60), and from titles and file names Jev reached
full recall only at 0.05 precision.

**Check 0c, the harder test** ([plan](../plans/2026-11-24-morse-sentences-check.md)), runs before any judged message is built. At least 80 new works, four written sentences
each: one that alters the work and three that do not, one of them in the **same file** and one in the **same function or rule**. Words that say whether it
matters are banned; the writer's model never labels; a dispute is unknown. Recall at least 0.90 (lower end 0.75); precision projected at 0.22, the share of
code-sharing pairs that mattered, at least 0.75, counting only the two hard kinds. **A control gives every sentence the wrong work**: a judge that does as well there is reading
the writer, and a pass is void. The 0.22 is an assumption about announcements nobody has made yet, so a pass permits `watch` and nothing more;
`watch` measures the real share, skipped pairs included. A miss goes to the operator and ends the judge; the board stands without it.

**Result, 25 November: passed on the rules, and not a stable pass** ([result](../../research/morse-sentences.md)). About a quarter to a third of reshuffled halves pass, and the pooled estimate of
false tells is 9%, not 2.8%. So slice 2 may be built in `watch`, recording each raw score; nothing is told until real, blind-labelled announcements clear the same bars.

**From `watch` to `tell`** needs a truth writer, which the gates ledger does not have: slice 2 adds it for this gate.
After at least a week and 100 judged decisions (a blind weekly sample labelled the same way), the operator decides.

## Slices

Each lands on its own and is off until switched on.

| # | Slice | Proves | Needs |
|---|---|---|---|
| 0a, 0b | The first checks | done, above | done |
| 1 | **Board**, intent line, landed under you | agents can see each other | none |
| 0c | Can Jev judge sentences? | the judge, barely: permits `watch` | done, above |
| 2 | `tell`, reach, the gate and its truth writer, in `watch` | announcements happen, and the judge on live work | 0c, 1 |
| 3 | Told, Claude: sentences soon, landings before a push, `reply`. **Round trip 1** in a scratch repository | the idea, end to end | 2 (its landing half needs only 1) |
| 4 | Codex: steering for sentences, the run inbox for landings outside a drain. **Round trip 2** | both directions | 0b, 3 |
| 5 | Conflicts as ordinary questions | the operator sees real ones | 3, and one seen |
| 6 | The screen | the operator sees it | 3, with real stories |
| 7 | An adopting project, `watch` then `tell` | it is general | 4 |

Only slice 1 is committed. Each later slice starts when the one before has shown a use: 2 (0c passed) after the board is in use and agents announce at all, 3 to 7 after `watch` or the board has.

**Moving Codex to app-server.** `morse.codex` is project-wide and `exec` today. Slice 4 adds a per-launch choice, used for
five real runs that must keep every check a routed launch makes under `exec` (project hook trust, the guard check, model
and effort, isolation) and land as usual. It measures how often a steered agent adjusts, replies or ignores. The project switch is then
the operator's; setting it back to `exec` is the rollback.

## Risks

- **Agents may not announce.** None has yet. The weekly count shows it, and the board and landing notes do not depend on it.
- **The judge may fail in `watch`.** 0c passed narrowly on written sentences whose wording gives some of the answer away. Real announcements may be vaguer, and 0c does not say how it does on those.
- **The real harm is small.** Four to nine impacts a week, most of them learned of at the next merge. What the delay cost is not measured.
- **The host must be running.** Events wait in git and the journal and are judged when it returns, except for agents that
  have ended. The screen says it is stopped.
- **Intent lines go stale or stay empty.** The board shows their age.
- **Labels are opinions.** Two providers label blind; the weekly missed-impact check uses outcomes.

## Left to the builder

File layout under `lib/morse/`, record names, message wording, test layout. Contracts stay closed and versioned; records compact
into the bounded message log. **A new journal type stops an older Morse that reads it**, so slice 2 lands its types in a release that
only reads them, and emits them in a later one.

## Agent decisions to check

- Agent decision (2026-11-24, yolo): a sentence with paths is judged only for agents it could reach (reverses "every live agent"). Why: 0 of 60
  pairs sharing nothing mattered, and at 4% of pairs no judge reaches the precision bar. Alternatives: everyone (rejected: that); files only (rejected:
  misses dependencies and initiatives).
- Agent decision (2026-11-24, yolo): landings wait for a natural stop. Why: the file rule is right one time in four, and an interruption must be
  right three times in four. Alternatives: interrupt (rejected: noise); say nothing (rejected: it finds 10 of 12); leave it to drains (rejected: tabs and other
  runs get nothing today).
- Agent decision (2026-11-24, yolo): an intent is a file, not a journal record. Why: a journal type an older Morse does not know stops it.
  Alternatives: a journal record (rejected: that); none (rejected: tabs without a task are unreadable).
- Agent decision (2026-11-24, yolo): the board leaves out uncommitted edits. Why: reading them runs Git in another agent's worktree. Alternatives: the host
  reads them (rejected: the same hold); the process scan's edit records (rejected: worktrees, not files).
- Agent decision (2026-11-24, yolo): `tell` names no recipient. Why: the sender cannot know who is affected.
  Alternatives: address each peer (rejected: the sender judges impact); broadcast (rejected: noise).
- Agent decision (2026-11-24, yolo): the drain's `main-moved` notice stays. Why: the judge can then only add.
  Alternatives: replace it (rejected: a wrong "quiet" would hide what is told today); judge it (rejected: the same).
- Agent decision (2026-11-24, yolo): Codex by `turn/steer` first. Why: Orbit owns the process, so no trust step per
  checkout. Alternatives: project hooks first (rejected: each checkout and home needs review); phase-boundary reading
  only (rejected: agents may not look).
- Agent decision (2026-11-24, yolo): the judge is off for adopters by default. Why: it sends their task text to a third
  party. Alternatives: on with Morse (rejected: egress nobody chose); a local judge (rejected: unmeasured).
- Agent decision (2026-11-24, yolo): a conflict is an ordinary question (reverses the fixed class `decision`). Why: a fixed class could let a scope or
  permission dispute take a weaker path, and mint's fixed class is the operator's, the stricter one. Alternatives: keep it (rejected: that); always the
  operator (rejected: triage and the grant already say which are Morse's).
