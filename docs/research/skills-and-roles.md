# Skills, briefs and named roles: did Orbit build agents where skills belonged?

[Documentation index](../README.md)

Research note for RS-MX5W0IM196U1, 2026-12-02. Desk research: an inventory of this repository, a first-hand reading
of the sources, and the measurements Orbit already has. No paid run was made and nothing was converted. The audit
record is [skills-and-roles/inventory.json](skills-and-roles/inventory.json), checked against the tree by
[skills-and-roles/inventory.mjs](skills-and-roles/inventory.mjs).

## The short answer

The operator asked three things. The answers, in the words registered before the audit:

| Question | Answer | In one line |
|---|---|---|
| Did Orbit build personas where skills belonged? | `partly` | No role is a persona: all thirteen are separate sessions for a reason a prompt cannot carry, two of them thinly. The `partly` is for the briefs, which tell one procedure five times beside the skill that holds it. |
| Is Orbit already skill-heavy? | `no` | Two skills and two commands, 198 lines of 6,276. Orbit built its own delivery beside the skill mechanism. |
| Should Orbit move its procedure into skills? | `pilot` | Finish one conversion that is already half done: one telling of how to write a task, the existing skill. It is a modest step. The measurements Orbit has do not support a transformation. |

The names made this look worse than it is. Einstein, Socrates and Aristotle read like personas, but what makes each a
separate session is enforced by code: a sandbox, a guard, a tool list, another provider, a schedule. The talk's
target, a separately built agent for each domain, is something Orbit did not build: every role is a launch of the
same general harness with different walls.

## What the sources argue

The talk's title is a slogan. Its argument is narrower, and the note measures Orbit against the argument.

**What it argues against.** A separate agent built for each domain: "a separate agent for each use case for each
domain", each needing "its own tools and scaffolding". The written pieces name the same target: "fragmented,
custom-designed agents for each use case", "domain-specific agents". The thing being given up is the rebuilt
scaffold (a new loop, new tools and a new harness per domain), because "the agent underneath is actually more
universal than we thought".

**What it leaves standing.** One general agent with a file system and code execution, connected by MCP, that loads
expertise when it needs it: skills are "organized collections of files that package composable procedural
knowledge". The talk keeps that "customization is still important for each domain", and limits what a skill holds to
"just procedural knowledge". It says nothing about subagents or separate contexts, for or against. It names testing,
evaluation and versioning of skills as unfinished.

**The counter-case, from the same publisher.** Separate sessions are recommended where they buy something:

- an evaluator apart from the work it judges, and several prompts reviewing one thing ("Building effective agents");
- separate context windows for breadth, at "about 15× more tokens than chats", and a poor fit where agents must
  "share the same context" or for "most coding tasks" (the multi-agent research write-up);
- a subagent "when … You want to enforce specific tool restrictions or permissions" or the work "produces verbose
  output you don't need in your main context", and a skill "when you want reusable prompts or workflows that run in
  the main conversation context" (the Claude Code subagents page).

Two more points from the skills documentation decide a good deal below. Loading a skill is the model's choice, with
no guarantee: "If Claude thinks the skill is relevant to the current task, it will load the skill". And a rule that
must hold is not a skill's job: "move the rule into a hook".

So the test the sources give is the one registered for this audit before it began: a separate session is right when
it differs in something a prompt cannot carry; procedure belongs in a file loaded on demand when the session can do
without it most of the time.

## The registered rules, and one amendment

The rules for a justified role, a skill candidate, the surface verdicts and the three answers were written into the
task (RS-MX5W0IM196U1, "The registered rules") before the inventory was read, and `inventory.mjs` holds the record to
them. One amendment was found necessary and is recorded before the verdict, here and in the record's `amendments`:

**Amendment 1: a commanded read is not a chosen load.** The registered words for delivery are `pushed`, `pulled` and
`inlined`, and condition 4 says a skill "is loaded when the model chooses to load it". The inventory found a fourth
case the rules did not separate: a file the session reads because its prompt commands it (the files a BATCH handover
lists, Einstein's method, a session launched on `/unblock`). The record enters these as `pulled`, and reads
condition 4 as applying to a chosen load only. `keep-pushed` is read as "keep its delivery out of the model's
choice", whether the text is in the prompt or the prompt commands the read. A `skill-inlined` surface may hold text
that must hold every time, because the brief still carries it. Why: read literally, the rules would call the largest
block of procedure in the tree both pulled and unable to carry a rule.

What the amendment changes, so it can be judged: without it, three `skill-inlined` verdicts fall back to
`keep-pushed`, because each holds text that must hold (`plugin/skills/orbit-mint/SKILL.md` itself,
`chain/briefs/BACKLOG-UNIT.md`, which is candidate 2, and `ops/pm_mint.mjs`), and four `keep-pushed` entries reached
by a commanded read would read as wrongly delivered. The count of `keep-pushed` entries does not fall, and
candidate 1 does not depend on it.

## The inventory

`node docs/research/skills-and-roles/inventory.mjs` lists what the globs match; `--summary` on the record gives the
totals below, and `--verify` re-derives the file list and every line count from the tree. The record is as of commit
`06188c1` (2026-12-02): it is a dated judgement, and `--verify` refuses it once a matched file changes length.

**44 files, 6,276 lines, in 52 entries** (a brief whose sections differ has an entry for each), and two hook groups:
17 files under `plugin/hooks/` and 6 under `codex/hooks/`, which are guards and already code.

| Group | Files | Lines | How it reaches a session |
|---|---|---|---|
| `plugin/skills/*/SKILL.md` | 2 | 97 | chosen by the model; `orbit-mint` is also inlined into the MINT brief |
| `plugin/commands/*.md` | 2 | 101 | the operator types the command, or a launcher starts the session on it |
| `plugin/agents/*.md` | 1 | 9 | the system prompt of a native subagent |
| `chain/briefs/*.md` | 3 | 829 | a commanded read: the prompt names the file |
| `ops/*_brief.mjs` | 6 | 748 | built by code, pushed as the prompt |
| `packs/*.md` | 7 | 149 | chosen by code from the task's kind; a hook injects the Pinned half |
| `templates/kinds/*.md`, the two `practices.md` | 8 | 352 | inlined into briefs by section; the mint skill points at the kind templates |
| Added by the audit (below) | 15 | 3,991 | pushed by a hook, a managed block or a brief; two are commanded reads |

The line counts of the `.mjs` builders include their code. The 26 Markdown files hold 1,945 lines, of which the two
skills and two commands are 198: a tenth.

**Globs the audit added,** because procedure reaches a session through them and no registered glob matched:

- `plugin/lib/operations.mjs` and `lib/codex-agents.mjs`: the operations list, pushed to every Claude and Antigravity
  session by a SessionStart hook and to Codex through a managed block in its global `AGENTS.md`.
- `plugin/lib/autonomy.mjs`: the yolo rules, and the two constants (`YOLO_POINTER`, `FOUND_WORK_STEP`) every brief
  embeds.
- `batches/DRAIN-NOTE.md`: the landing terms `orbit drain` appends to a worker's brief.
- `docs/research/einstein-method.md` and `docs/AGENT-REFERENCE.md`: files a session is sent to read.
- Prompt builders whose names do not end in `_brief.mjs`: `ops/socrates.mjs`, `ops/pm_mint.mjs`,
  `ops/refresh_propose.mjs`, `ops/stranded_resume.mjs`, `lib/router/children.mjs`, `lib/seedling-intake.mjs`,
  `lib/inbox.mjs`, `lib/state-record.mjs` and `lib/ui-design.mjs`.

Not entered: grants and authorisation files (authority, not procedure), `TEMPLATE_POINTER` in `ops/templates.mjs`
(one sentence, counted with the briefs that embed it), and prompts of probes, benchmarks and evals.

### Four ways procedure reaches a session

The task's starting picture was "pushed, not pulled". The inventory shows four routes, and the difference between
the last two is the whole question.

1. **Pushed to every session.** The operations list (under 2,000 bytes) and, under yolo, the rules. A hook or a
   managed block does it.
2. **Pushed, chosen by code.** The launcher knows the task, so it picks: the kind's pack, the kind's tests section,
   the bugfix method, the UI section for a UI-tagged task, the delegation section for a Router parent, the inbox and
   state record for a headless run, the drain's landing note. This is Orbit's own staged delivery.
3. **A commanded read.** The prompt names a file and says to read it first: the three BATCH briefs (829 lines, the
   largest block in the tree), Einstein's method, the `/unblock` command a launcher starts a session on. The text
   stays out of the prompt and the read is not left to the model's judgement. Nothing verifies it, though: a BATCH
   agent's `ack` records the expected reading list whether or not the files were opened (`chain/run.mjs`). It works
   the same in every harness, because it needs only a file path.
4. **Chosen at run time.** A skill the model finds by its description (`orbit-mint`, `orbit-pm`), or a command the
   operator types (`/handoff`).

Routes 2 and 3 already do what progressive disclosure is for: keep text out of a session that does not need it.
They decide by what code knows at launch. A skill decides by what the model notices mid-session. So a skill adds
something exactly where the need cannot be known at launch, and is the weaker choice wherever it can.

### What the verdicts are

| Verdict | Entries | What they are |
|---|---|---|
| `keep-pushed` | 34 | this run's state, authority, a protocol or a rule that must hold, or text one role needs from its first turn |
| `skill` or `skill-inlined`, already so | 11 | the two skills, the two commands, the agent reference and the six kind templates |
| `skill` or `skill-inlined`, to convert | 5 | four tellings of how to write a task, and the BATCH unit's "how to do one" |
| `code` | 2 | two shell recipes written out in `chain/briefs/AGENT.md` |

Every entry's reason is in the record. Three findings that are not skill conversions:

- **Two programs kept as prose.** `chain/briefs/AGENT.md` holds an 80-line and a 68-line bash recipe (148 of its 581
  lines) that each agent copies into its shell. The sources' own advice applies: code should be run, not read.
  Their verdict is `code`.
- **`packs/land.md` reaches no session.** Dispatch writes only the kind's pack (`lib/pack-delivery.mjs`); the lint
  keeps the land pack equal to the brief lines it pins. It is the planned home of the landing rules
  (T-MW63KVBA41KD, deferred).
- **A boundary held only by a prompt.** The PM mint worker is told to write nothing but its draft and has no guard
  behind that (found work, below).

## The roles

Each role that opens a session of its own, with what its launch code gives it. The registered test: a role is
`justified` when it differs from a general session in its tools or permissions, sandbox, model or provider, context
or schedule, and a `persona` when only its prompt differs.

| Role | What its session differs in | Verdict |
|---|---|---|
| PM (`orbit pm`) | **permissions**: a guard active only for this role confines edits to Markdown in the ideas folder and refuses git mutations and `gh pr create` (`plugin/lib/pm-guard.mjs`); yolo is off | `justified` |
| SEEDLING | **sandbox, permissions, tools**: an OS sandbox with one writable folder, credentials unreadable, a host-side read-only GitHub server (`ops/brainstorm.mjs`) | `justified` |
| EINSTEIN | **sandbox, permissions, schedule**: one headless turn under the seedling sandbox, started on demand or by a launchd or cron job (`ops/einstein_schedule.mjs`) | `justified` |
| ARISTOTLE | **tools, permissions, context**: no built-in tools, three bounded MCP tools, a fresh run per reply (`ops/aristotle_session.mjs`) | `justified` |
| SOCRATES | **provider, context, tools**: one turn from the other model family, read-only, in a context that never saw the work (`ops/socrates.mjs`) | `justified` |
| MINT (the Ops menu session) | **permissions**, thinly: `ORBIT_SESSION_ROLE=scoping claude <brief>` (`ops/agents.zsh`); under yolo the ask guard lets a scoping session ask what it refuses an execution session (`plugin/lib/yolo-asks.mjs`) | `justified` |
| Dispatched worker (and drain worker) | **context, model**: a fresh context and worktree per task, on the model the Router picks (`ops/dispatch_headless.mjs`) | `justified` |
| BATCH unit agent | **context, provider**: a fresh headless session per unit, handed over when the context passes the plan's threshold (`chain/launch-agent.sh`) | `justified` |
| BATCH supervisor | **context**: outlives the unit agents and keeps their work out of its window (`chain/start.mjs`) | `justified` |
| Router read-only child | **tools, model, context**: Read, Grep and Glob on a cheaper model, returning a summary (`plugin/agents/read-only-child.md`) | `justified` |
| PM mint worker | **context, permissions**: a detached headless turn under a spend and time cap (`ops/pm_mint.mjs`) | `justified` |
| `/unblock` session | **permissions**, thinly: `ORBIT_SESSION_ROLE=scoping claude /unblock` (`ops/backlog.zsh`), the same right to ask | `justified` |
| REFRESH drafter | **tools, model, context**: one structured call with no tools (`ops/refresh_propose.mjs`) | `justified` |

Three sessions looked for and not entered: the lander is code and opens no model session; a drain worker is the
dispatched worker with a note appended; Morse is retired.

**No role is a persona, and two are thin.** MINT and the `/unblock` session are ordinary interactive sessions with
one difference a prompt cannot carry: under yolo, the ask guard lets a scoping session put questions to the operator
that it refuses an execution session. That is what each exists for, an interview, and a skill cannot grant it. With
yolo off, only the prompt differs. These are also the two roles whose procedure already sits in a file any session
can load. MINT's is the `orbit-mint` skill, inlined into its brief; where no question is open,
`orbit mint --from <draft>` lets the session that holds the context land the task without a second session; and
EN-MW1GTTDN5FST plans to move the interview to Seedling and remove the menu choice. Orbit has measured the session:
across 17 Ops MINT sessions, a median 14.2 minutes and 33 tool calls from its start to its pull request, interview
and waiting included ([lean-mint-path.md](lean-mint-path.md)). That study did not measure how long the lean path
takes to write, so the saving is in principle, not a measured before and after. The `/unblock` session is a general
session started on a command file. So where a role came closest to being only a prompt, Orbit has already moved its
procedure into a file, which is the remedy the talk proposes.

**The weakest justified role is the supervisor.** Only its brief stops it doing unit work, and its loop (launch,
wait, recover once, end) is one that `orbit drain` runs as code. That is a question of code against agent, which
"Building effective agents" puts first, and not a question of skills.

**The dispatched worker is the general agent.** It is the session the sources describe, with the task as its state.
The question for it is what its brief should carry, which the verdict takes up.

## What a skill cannot carry in Orbit today

Each limit is stated from the code that shows it.

**Which harness loads a skill, and from where.** Claude loads Orbit's two skills from the plugin. For Codex,
`install.sh` (step `codex-skills`) links `~/.agents/skills/orbit-mint` and `orbit-pm` to the plugin's folders, from a
list of two names written in the script: a third skill reaches Codex only when that list changes, and an existing
folder of the same name is left alone and reported. `lib/personal-sync.mjs` links the operator's other shared skills
into Claude's folder (skipping Orbit's two, which the plugin provides) and registers `~/.agents/skills` for
Antigravity when it is installed; `orbit pm health` reports drift. Mirror reads the same shared folder according to
its documentation, and docs/PROVIDERS.md records that this was "not checked by running a session". So a skill Orbit
ships is present in one harness of four through the plugin, linked into two more from a list of names, and
unverified in the fourth.

**What the Router's guard refuses.** In a routed Claude launch every `Skill` call goes through
`lib/router/skill-resolution.mjs`. It lets a skill through only when every file that could answer the name is
readable and unchanged since the session started, and the file does not fork (`context`, `agent`, `background`),
change the model or effort, add hooks, MCP servers or agents, hand the name on (`paths`,
`disable-model-invocation`), or run a `!` shell command on load. `lib/router/skill-refusals.mjs` reads the refusals
out of a run's event stream for the drain report, since a refused skill fails nothing by itself. A routed session
hosted by the daemon refuses every skill call (EN-MWYU6DZ9IKXZ). What this rules out is every Claude-only feature
that would let a skill stand in for a role: running in a subagent, pinning a model, registering hooks, injecting
live state. A skill Orbit ships can be text, and files beside it, and nothing else.

**Pulled against pushed.** One study exists, [operations-routing.md](operations-routing.md) (file
`docs/research/operations-routing.md`): 60 fresh sessions, each given a plain request. Claude found the `orbit-mint`
skill unaided for 5 of 5 mint requests. Codex ran no Orbit command for any of them until a pushed list named the
skill. For the two operations with no skill, Claude reached the command in 0 of 10 sessions and Codex in 1 of 10.
The pushed list, under 2,000 bytes, took Claude from 5 of 15 right to 15 of 15 and Codex from 1 to 13. Unmeasured,
all of it bearing on a conversion: a load in the middle of a task, when the need arises forty turns in and is not
the opening request; any load by Mirror or Antigravity; a load in a routed launch; whether loaded text survives a
compaction outside Claude, which re-attaches "the first 5,000 tokens"; and whether a load changes the outcome of the
work, not just the first command.

**The bridges.** Two were known and two more were found.

| Bridge | Where | The load is | Cost |
|---|---|---|---|
| Inline | `ops/backlog_mint_brief.mjs` reads the skill, strips its frontmatter and puts the body in the brief; a test asserts the brief contains it | certain | the whole body in the prompt (about 9,000 bytes for `orbit-mint`), in one harness |
| Pointer | `ops/pm_brief.mjs` indexes six workflows and says to load skill `orbit-pm` for the procedures; `ops/pm_mint.mjs` tells its headless worker to follow skill `orbit-mint` | the model's choice; nothing records whether it happened | one line |
| Launch on a command | `ops/backlog.zsh` opens `claude /unblock` | certain | Claude only |
| Commanded read | a BATCH handover lists the briefs to read before the first command (`chain/run.mjs`) | commanded, not verified: the acknowledgement records the list, not the read | none in the prompt; any harness |

A conversion has to pick one per surface. Text that must hold takes the inline or the launch; only text a session
can do without takes the pointer.

**Packs.** A pack does four things a skill does not (`plugin/hooks/pack-delivery.mjs`, [PACKS.md](../PACKS.md)).
Code chooses it from the task's kind. A hook injects its Pinned rules word for word at session start in Claude,
Codex and Antigravity, and in Claude and Codex again after a compaction, from a checkpoint file; Mirror is given the
pack at the head of its one turn. Every rule has an id that `orbit chain briefs-report` can count across runs. And
the lint keeps each pinned rule byte-equal to its source. A skill does three things a pack does not: it costs
nothing in a session that never needs it; any session can find it, including one the operator opened by hand and
Orbit never launched; and it can carry scripts and reference files. A pack exists only for a dispatched task with a
kind. The two are not rivals: a pack is for rules, a skill is for procedure.

**Frontmatter.** `tests/orbit-skills.test.mjs` holds `orbit-mint` to exactly `name` and `description`, the name
equal to its folder, the description within 1,024 characters, every path it names rooted at `$ORBIT_HOME` and
present, and every `orbit` command it names accounted for by a run in a scratch project. That is the open
specification's portable core, and anything more is refused twice: by the Router's guard, and outside Claude Code,
where an unknown key is an error. `orbit-pm` has no such test; `tests/pm-launch.test.mjs` checks its name line only.

## What the briefs asked for, and what came of it

Every dispatch brief and the BATCH agent brief carry the line "a repeated multi-step procedure belongs in a skill".
The ten `batches/*/REPORT.md` files carry 190 `"lesson"` fields from unit ends (a report embeds run records, so a
unit can appear more than once): 187 say none, and the three named lessons each went to a memory topic. The 13
`Lesson:` lines in `batches/*/CURSOR.md` all say none. No skill came of it. The only skills in the tree were written
on purpose, by tasks about minting and the PM; the history in this repository starts on 2026-11-28, so the log of
`plugin/skills/` cannot show an older one, and the batch records name none.

Asking each agent, at the end of each unit, whether it has a skill to write does not produce skills. A procedure
that repeats across units is visible to whoever reads many units, which is Einstein's seat, not the unit agent's.

## Verdict

**Did Orbit build personas where skills belonged? `partly`.** By the registered rule: no role is a persona, and the
justified roles' briefs hold skill candidates the role does not need pushed, which the rule answers `partly`. In
plain terms: no on the roles, which are separate sessions for reasons code enforces, two of them thinly; yes on one
procedure, how to write a task, which Orbit has as a tested skill and still tells four more times in prose.

**Is Orbit already skill-heavy? `no`.** Two skills and two commands. But the question is not moot for the reason one
might expect. Orbit is light on skills because it built the thing skills are for by other means: an index pushed to
every session, sections chosen by code, and files read on command. Those are more certain than a model's choice
wherever the launcher knows the task.

**Should Orbit move its procedure into skills? `pilot`.** One conversion would repay itself: mostly as one telling
of a procedure where there are five, which needs no experiment, and partly in agent behaviour, which is unmeasured.
What Orbit has measured cuts both ways. For the skill: a session that holds the context mints without a second
session. For the push: Codex found no skill unaided, and a pushed index is what fixed routing. No measurement shows
that moving more procedure behind a model's choice improves outcomes, so `transform` is not supported. `stay` would
leave one procedure told five ways.

### Candidates, ranked

The record's `candidates` holds each with what becomes the skill, what stays pushed, the harness limits and the
measure. In short:

**1. One telling of how to write a task: the existing `orbit-mint` skill.** The procedure is written in
`plugin/skills/orbit-mint/SKILL.md`, under tests. It is told again in `FOUND_WORK_STEP` (`plugin/lib/autonomy.mjs`,
1,150 bytes, pushed into every dispatched brief and a second time as yolo rule 5), in step 5 of
`chain/briefs/AGENT.md`, in the seedling's task-writing lines (`ops/brainstorm_brief.mjs`) and in the PM mint
worker's prompt (`ops/pm_mint.mjs`). The tellings have already parted: `FOUND_WORK_STEP` sets the kind with the
backlog CLI's `kind` command, which writes the starter spec block, where the skill says to set `kind:` in the file.
No found-work task is shown to have failed for it; the cost so far is the maintainer's, who keeps five texts in
step.

- *The smallest version.* The skill's paragraph "Keep the session's authority" already holds the found-work
  authority, and `FOUND_WORK_STEP` restates both that and the how. Start with `FOUND_WORK_STEP` alone: replace its
  task-filling sentences (choose a kind, fill the file from its template) with the skill's name and path. Keep the
  authority pushed in its present words: your own branch and worktree, ready before committing, the same pull
  request, listed under Found work, the execution role kept, no separate MINT session, and for a BATCH unit
  `authorisation.mint`, the mint-slot and the `task-minted` event. Keep the `kind` command in the pushed text, where
  a test holds it, and add it to the skill. Add a lint-time check that holds the pushed sentences equal to the
  skill's paragraph, as the pack lint holds a pinned rule to its source. `tests/yolo-briefs.test.mjs` and
  `tests/autonomy.test.mjs` pin today's wording and change with it. The BATCH brief's step 5, the seedling's lines
  and the PM mint worker's prompt follow only if this first step is kept.
- *Why a skill fits here.* Nobody knows at launch which session will find work, the one case where code cannot
  choose. A missed load breaks no rule: the authority is still pushed, and CI runs `orbit backlog lint` on the task
  whatever the session read.
- *What the pilot is not.* For Codex, and for a routed session hosted by the daemon, a line naming the skill's path
  is a read the prompt suggests: neither a chosen load nor a commanded read. Its result is not evidence for or
  against skills in general.
- *What to measure, and the risk.* Most of the gain is one telling where there were five, and the lint-time check
  proves that without an experiment. The risk in the rest is a false success: a worker can skip a discovery
  altogether and every committed task still passes lint, and lint cannot see a BATCH unit's `task-minted` event. So
  the comparison runs on identical found-work cases, the same tasks with the same planted discovery, with the pushed
  text and with the line, and counts an omitted task as a failure. The keep rule, set before any run: fewer
  delivered bytes, every expected task captured, and every captured task passing `orbit backlog lint --run-checks`
  at its first validation. `node docs/research/skills-and-roles/inventory.mjs --sizes` measures the bytes: 1,150
  fewer pushed in the brief and again in the yolo rules, about 9,000 more in a session that loads the skill. Loads
  must be recorded explicitly, successful `Skill` calls and reads of the file alike, which needs new code:
  `lib/router/skill-refusals.mjs` reads only refused calls, in headless Claude runs. The runs are paid, so the
  comparison is specified here and not run.
- *Other tasks.* It waits on neither T-MW63KVBA41KD, which moves the landing prose to the land pack, nor
  EN-MW1GTTDN5FST, which moves the interview to Seedling and keeps the skill; it leaves the seedling and the menu
  alone.

**2. "How to do one" for an ordinary backlog task.** `chain/briefs/BACKLOG-UNIT.md` tells a BATCH unit how to
investigate, decide an approach and put tests first. The dispatched worker and the drain worker do the same work and
are not given it. As a skill it would be one source for all three. Whether the other two do better with it is not
known, so this is second, and it is parked: the comparison it needs cannot be read from today's records (below).

Nothing else ranks. The role briefs are state, authority or protocol; the packs are rules; the landing procedure
belongs to the land pack.

### The follow-up experiments, specified and not run

For candidate 1, the comparison on identical found-work cases described above.

For candidate 2, a controlled comparison of drained tasks of one kind, half with one added line in the brief that
names the file, scored on landing at the first attempt and on fix rounds. It cannot run yet:
`orbit chain briefs-report` groups BATCH units by the bytes of their brief, but groups a drain's first-attempt
outcomes by pack revision, so both arms of a brief-only comparison would fall in one row. A drained task first has
to record which brief it was given. AGENTS.md asks that a single brief edit run in a pull request of its own for
such a comparison.

Both are paid runs, so they are the operator's to ask for.

## Found work

Two things found that are not part of a conversion, minted in this pull request:

- **T-MX5XXSIU01SW**: name `orbit-pm` where docs/PROVIDERS.md and `install.sh`'s report name only `orbit-mint`, and
  hold its frontmatter to the portable fields. A stale docs row, a report line with a wrong target and a missing
  test.
- **T-MX5XXSN75LTP**: confine the `orbit pm mint` worker's writes to its draft with launch flags or a guard. Its one
  boundary is a sentence in its prompt, where every other role's is a sandbox, a guard or a tool list.

One thing found and already tracked: Einstein's brief tells it to run its Socrates critique from a shell that
cannot read the other provider's login (T-MW1GMTFSD3XN).

## Sources

All read on 2026-12-02. "First-hand" means the page's own text was read; where a transcript or an extract stood in,
the row says so. Quotations are exact.

| Source | URL | How it was read | The claim this note relies on |
|---|---|---|---|
| The talk "Don't Build Agents, Build Skills Instead", Barry Zhang and Mahesh Murag, AI Engineer Code Summit 2025 | `https://www.ai.engineer/talks/agent-skills` (video id `CEvIs9y1uog`) | **Through a transcript.** The talk page's own transcript download (`https://www.ai.engineer/api/data/transcript?slug=agent-skills&format=json`) gave the whole spoken text, machine-transcribed with visible errors. The video was not watched: the fetch of its page failed. The page's abstract and essay are the publisher's summary and are not relied on. | It argues against "a separate agent for each use case for each domain", each needing "its own tools and scaffolding", and concludes "it's time to stop rebuilding agents and start building skills instead". It keeps that "customization is still important for each domain". A skill is "organized collections of files that package composable procedural knowledge for agents", shown to the model as metadata only until the agent "can decide to pull into context only at runtime". It says nothing about subagents or separate contexts. It limits skills to "just procedural knowledge", and names testing, evaluation and versioning of skills as work still to do. |
| "Equipping agents for the real world with Agent Skills", Anthropic engineering, 2025-10-16 | `https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills` | First-hand, whole article | Loading is the model's choice and is not guaranteed: the name and description are in the system prompt at startup, and "If Claude thinks the skill is relevant to the current task, it will load the skill by reading its full `SKILL.md` into context." Authoring starts from a measured gap: "Identify specific gaps in your agents' capabilities by running them on representative tasks and observing where they struggle." Its target is the same as the talk's: "fragmented, custom-designed agents for each use case". |
| "Building agents with Skills: Equipping agents for specialized work", Anthropic, 2026-01-22 | `https://claude.com/blog/building-agents-with-skills-equipping-agents-for-specialized-work` | First-hand, whole article | The thing given up is the domain agent: "We used to think agents in different domains would look very different", then "general agents equipped with MCP servers and skills". "If Claude determines a skill is needed, it reads the full SKILL.md file." Skills "should be portable across tools and platforms". It does not say when a separate agent or subagent is still right. |
| Counter-case: "Building effective agents", Anthropic engineering, 2024-12-19 | `https://www.anthropic.com/engineering/building-effective-agents` | First-hand, whole article | Separate calls with separate roles are a named, recommended pattern where they pay: an evaluator ("one LLM call generates a response while another provides evaluation and feedback in a loop", fitting "when we have clear evaluation criteria"), several prompts reviewing one thing ("several different prompts review and flag the code if they find a problem"), and a screen kept apart from the work ("tends to perform better than having the same LLM call handle both"). The standing rule is "finding the simplest solution possible, and only increasing complexity when needed". |
| Counter-case: "How we built our multi-agent research system", Anthropic engineering, 2025-06-13 | `https://www.anthropic.com/engineering/multi-agent-research-system` | First-hand, whole article | Separate contexts buy capacity and cost tokens: agents "with separate context windows", at "about 15× more tokens than chats". They fit badly in domains that "require all agents to share the same context or involve many dependencies between agents", and "most coding tasks involve fewer truly parallelizable tasks than research". A delegated agent "needs an objective, an output format, guidance on the tools and sources to use, and clear task boundaries": a brief. |
| Counter-case: Claude Code documentation, the subagents page | `https://code.claude.com/docs/en/sub-agents` | First-hand, the page's Markdown form read whole in three parts | What a separate agent is for: "Preserve context", "Enforce constraints by limiting which tools a subagent can use", "Reuse configurations", "Specialize behavior", "Control costs". "Use subagents when … You want to enforce specific tool restrictions or permissions". And the boundary with skills: "Consider Skills instead when you want reusable prompts or workflows that run in the main conversation context rather than isolated subagent context." A subagent's `skills` field preloads whole skills into it, so the two compose. |
| Claude Code documentation, the skills page | `https://code.claude.com/docs/en/skills` | First-hand, the page's Markdown form read whole in three parts | What a skill's frontmatter can set (twenty fields, among them `context: fork`, `agent`, `model`, `effort`, `hooks`, `allowed-tools`, `paths`, `disable-model-invocation`), and how one is chosen: "skill descriptions are loaded into context so Claude knows what's available, but full skill content only loads when invoked." A rule that must hold is not a skill's job: "Claude skipped a rule that must hold every time: move the rule into a hook". After compaction a loaded skill is re-attached, "keeping the first 5,000 tokens of each". Outside Claude Code only six fields are accepted. |
| The open Agent Skills specification, and Anthropic's platform pages on skills | `https://agentskills.io/specification`, `https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices` | First-hand, whole pages | A portable `SKILL.md` has `name` (at most 64 characters, matching its folder) and `description` (at most 1,024), with `license`, `compatibility`, `metadata` and an experimental `allowed-tools` optional: six fields and no others. "Keep the `SKILL.md` body under 500 lines for optimal performance." |

## Review

One Socrates turn each from Claude Code and Codex was run on this note before its verdict was final, with the
default profile, read-only (`node ops/socrates.mjs --reviewer claude --file docs/research/skills-and-roles.md
--context .`, and the same with `--reviewer codex`; 2026-12-02, 0.8 and 2.8 minutes). Each finding was checked
against the code before it was acted on. Both agreed with `no` and with `pilot` over `transform`. What they changed:

| Finding | From | Disposition |
|---|---|---|
| MINT and `/unblock` launch with `ORBIT_SESSION_ROLE=scoping`, and under yolo the ask guard grants that role questions it refuses an execution session. That meets the registered permission test, so they are not personas. | Codex | **Accepted; the verdict changed.** `judgeAsk` in `plugin/lib/yolo-asks.mjs` shows it. Both roles went from `persona` to `justified` (permissions), the count from two personas to none, and the note now calls them thin instead. The first answer stays `partly`, on the briefs. |
| A commanded read is not certain: `ack` fills in the expected reading list when none is given, so it proves acknowledgement only. | Codex | Accepted. "Certain" is gone from the commanded read; the note says commanded, not verified. |
| The 14.2 minutes includes interview and waiting, and the study did not measure the lean path's authoring time; "relearning" overstated the saving. | Codex | Accepted. The sentence now says what the figure covers and that the saving is in principle. |
| The measure "share passing lint and ready at the first commit" cannot move, and counting loads has no instrument: `lib/router/skill-refusals.mjs` reads only refused calls in headless Claude runs. | Claude | Accepted. That measure is dropped; the note says loads need new code. |
| The risk is a false success: a worker can skip a discovery and every committed task still passes lint; a BATCH `task-minted` event is invisible to lint. Compare on identical found-work cases, count an omitted task as a failure, and set the keep rule first. | Codex | Accepted. Candidate 1's measure and the decision's pilot are rewritten on those terms. |
| Bytes pushed is the wrong number: a session that loads the skill takes in about 9,000 bytes more. The two figures are not shown to be measured. | Claude | Accepted. The note gives both directions and `inventory.mjs --sizes` measures them. |
| The pilot does not test a skill in dispatched work: for Codex and a daemon-hosted routed session the line is a suggested read. | Claude | Accepted, stated under candidate 1. |
| The skill already holds the found-work authority. Keep the authority pushed and held equal to the skill by a lint-time check; move only the how. Start with `FOUND_WORK_STEP` alone and keep the `kind` command. | Claude, Codex | Accepted as the pilot's smallest version. Both reviewers named the same first step. |
| The tellings have already parted on the `kind` command; no task is shown to have failed for it, and the cost is the maintainer's. | Codex, Claude | Accepted. The note states the divergence and says no failure is shown. |
| Amendment 1 does more than it says: record how many verdicts flip without it. | Claude | Accepted. The amendment now lists the three verdicts that depend on it and the four it re-reads. |
| Candidate 2's experiment cannot be read from today's records: the report groups drain outcomes by pack revision, so both arms share a row. | Codex | Accepted. Candidate 2 is parked until a drained task records its brief. |
| Say whether the pilot waits on T-MW63KVBA41KD or EN-MW1GTTDN5FST. | Claude, Codex | Accepted: it waits on neither and leaves the seedling and the menu alone. |
| `pilot` over `stay` is weaker than presented: most of the gain is deduplication. | Claude | Accepted in the wording (a modest step); the word stays `pilot`, which the registered rule gives when a conversion would repay itself and its gain is unmeasured. |

No finding was refuted. The critiques themselves are kept outside the repository, in the main checkout's
`.orbit/reviews/` folder, where the command writes them.

## Decision for the operator

One question: **should Orbit convert its procedure into skills?**

- **`pilot` (recommended).** Convert one thing: make the `orbit-mint` skill the only telling of how to fill in a
  task (candidate 1), starting with `FOUND_WORK_STEP` alone. The authority and the `kind` command stay pushed and
  are held equal to the skill by a lint-time check; only the how moves behind the skill's name and path. Before and
  after, on identical found-work cases with the keep rule set first: fewer delivered bytes, every expected task
  captured (an omitted task is a failure), and every captured task passing its first validation. Why this one: the
  skill exists and is under tests; it is the only procedure in the tree told in prose beside a skill that already
  holds it, and the tellings have begun to differ; nobody knows at launch which session will find work, which is
  the one case where the launcher cannot choose; and a missed load breaks no rule. It is one constant and one check,
  undone by a revert. Most of its gain is the deduplication, so it is a modest step, not a first move towards
  `transform`.
- **`stay`.** Change nothing. Orbit's own delivery works, and no task is shown to have failed for the duplication.
  The cost is five tellings of one procedure kept in step by hand.
- **`transform`.** Move the briefs' procedure into skills and make each role a session that loads them. Nothing
  Orbit has measured supports it. It would trade a certain delivery for a chosen one in three harnesses where a
  chosen load is unmeasured or failed, and the Router's guard refuses the skill features that could stand in for a
  role.

Whatever the answer, the follow-ups are the operator's to ask for: a task for the pilot and its comparison, the
record a drained task needs before candidate 2 can be tested, and moving the two shell recipes in the BATCH agent
brief into commands.
