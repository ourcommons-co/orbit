---
id: RS-MX5W0IM196U1
title: "Audit Orbit's skills, briefs and named roles against 'build skills, not agents' and put a verdict to the operator"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "A committed script, docs/research/skills-and-roles/inventory.mjs, and its record, inventory.json, hold the audit. The record has one `surfaces` entry for every file the globs under 'The inventory' match, each with its path, line count, how it reaches a session (`pushed`, `pulled` or `inlined`), the harnesses that receive it, a verdict from the registered set and a reason; one `roles` entry for each role named under 'The roles', with what makes it a separate session and a verdict from the registered set; and a `verdict` block. `inventory.mjs --verify <record>` re-derives the file list and line counts from the tree and refuses a record that misses a matched file, carries a stale line count, names a role or verdict outside the registered sets, or has an empty reason. The note docs/research/skills-and-roles.md reports the audit, and docs/README.md links the note."
    check:
      command: "d=docs/research/skills-and-roles && test -s $d/inventory.mjs && node --check $d/inventory.mjs && node $d/inventory.mjs --verify $d/inventory.json && grep -Fq 'inventory.json' docs/research/skills-and-roles.md && grep -Fq 'research/skills-and-roles.md' docs/README.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the note's '## Sources' section lists each source under 'What to read outside the repository' with its URL, the date it was read, whether it was read first-hand or through a transcript or summary, and the claim the note relies on from it, the counter-case included. The check proves only that the section exists and names the sources; that each claim is what the source says is reviewed in the pull request."
    check:
      command: "n=docs/research/skills-and-roles.md && grep -q '^## Sources' $n && grep -Fq 'equipping-agents-for-the-real-world-with-agent-skills' $n && grep -Fq 'building-agents-with-skills' $n && grep -Eq 'ai\\.engineer/talks|CEvIs9y1uog' $n && grep -Fq 'building-effective-agents' $n && grep -Eqi 'multi-agent-research' $n && grep -Eqi 'sub-?agents' $n"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "The note's '## What a skill cannot carry in Orbit today' section states, from the code, each limit listed under 'Limits to check', and names the file that shows it. The check pairs each named file with its presence in the tree; that the limit is stated correctly is reviewed in the pull request."
    check:
      command: "n=docs/research/skills-and-roles.md && grep -q '^## What a skill cannot carry in Orbit today' $n && for f in lib/router/skill-resolution.mjs lib/router/skill-refusals.mjs lib/personal-sync.mjs ops/backlog_mint_brief.mjs ops/pm_brief.mjs plugin/hooks/pack-delivery.mjs docs/research/operations-routing.md tests/orbit-skills.test.mjs; do test -f $f && grep -Fq $f $n || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "The note's '## Verdict' section answers the operator's three questions in the registered words, the same as the record's `verdict` block: did Orbit build personas where skills belonged (`yes`, `partly` or `no`), is Orbit already skill-heavy (`yes` or `no`), and the recommendation (`transform`, `pilot` or `stay`). Unless the recommendation is `stay`, the record's `candidates` ranks the surfaces to convert, each with what becomes the skill, what stays pushed, the harness limits and how a before-and-after would be measured; `--verify` refuses a `transform` or `pilot` with no candidate and a candidate naming a surface outside the record. The note ends with '## Decision for the operator': one question, its options, the recommendation first with why. The task converts nothing and mints no conversion task: no file under plugin, chain, ops, lib, packs, templates or bin changes."
    check:
      command: "n=docs/research/skills-and-roles.md && grep -q '^## Verdict' $n && grep -q '^## Decision for the operator' $n && node docs/research/skills-and-roles/inventory.mjs --verify docs/research/skills-and-roles/inventory.json && test -z \"$(git diff --name-only origin/main...HEAD -- plugin chain ops lib packs templates bin install.sh)\""
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "Review item: the note's '## Review' section reports one Socrates turn each from Claude Code and Codex on the note before the verdict was final (`node ops/socrates.mjs --reviewer claude|codex --file docs/research/skills-and-roles.md --context .`), and what changed because of them. The check proves only that the section exists and names the protocol; the substance is reviewed in the pull request."
    check:
      command: "grep -q '^## Review' docs/research/skills-and-roles.md && grep -qi 'socrates' docs/research/skills-and-roles.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/skills/orbit-mint/SKILL.md }
    - { kind: path, ref: plugin/skills/orbit-pm/SKILL.md }
    - { kind: path, ref: chain/briefs/AGENT.md }
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: ops/backlog_mint_brief.mjs }
    - { kind: path, ref: ops/pm_brief.mjs }
    - { kind: path, ref: lib/router/skill-resolution.mjs }
    - { kind: path, ref: lib/personal-sync.mjs }
    - { kind: doc, ref: docs/PROVIDERS.md }
    - { kind: doc, ref: docs/ROUTER.md }
    - { kind: doc, ref: docs/research/operations-routing.md }
    - { kind: doc, ref: docs/research/agent-coding-lessons.md }
  outputs:
    - { kind: path, ref: docs/research/skills-and-roles/inventory.mjs, ac: [AC1, AC4] }
    - { kind: fixture, ref: docs/research/skills-and-roles/inventory.json, ac: [AC1, AC4] }
    - { kind: doc, ref: docs/research/skills-and-roles.md, ac: [AC1, AC2, AC3, AC4, AC5] }
    - { kind: doc, ref: docs/README.md, ac: [AC1] }
  effects:
    writes: [docs/research/skills-and-roles.md, "docs/research/skills-and-roles/**", docs/README.md, backlog/rs-mx5w0im196u1.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: low
  complexity: complex
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 39.9417, session: d32aa9ca-cde5-4636-bf42-831a8317d0e6, usage: { input: 163, cache_creation: 400070, cache_read: 24138520, output: 156003 }, context_pct: 42.7 }
---

## Why

The operator's question, as asked: "examine how we are using skills (if at all) as part of orbit control plane.
Anthropic engineers said to build skills not agents -> did I try to build agents and mess up (creation of personas)
when what I should have been doing is trying to crack skills? Or do we already use heaps of skills now and this is
moot?" and "Should we be trying to 'crack' skills and transform orbit to the next level?"

So three questions need a plain answer, each backed by the code and the sources:

1. Did Orbit build personas (named roles, each a session with its own brief) where skills belonged?
2. Is Orbit already skill-heavy, so the question is moot?
3. Should Orbit move its procedure into skills, and if so where first?

This task answers them in a research note and puts one decision to the operator. It converts nothing.

Operator decision (2026-12-02): "personas" means all named roles: audit every role that opens its own session with its own brief (PM, SEEDLING, EINSTEIN, ARISTOTLE, SOCRATES, plus the worker and supervisor briefs and packs); the note classifies each one.

Operator decision (2026-12-02): read the talk "Don't Build Agents, Build Skills Instead" and Anthropic's two written pieces on Agent Skills, plus the counter-case: Anthropic's guidance on when separate agents are right.

Operator decision (2026-12-02): desk research, no paid runs. Inventory the code, read the sources and reuse what Orbit already measured; if a new experiment is needed, the note specifies it as a follow-up instead of running it.

Operator decision (2026-12-02): the task leaves a verdict and a ranked list and the operator decides. It mints nothing: "transform Orbit" is a direction call, so it ends with one decision for the operator.

Agent decision (2026-12-02, yolo): the two Socrates turns of AC5 are kept although the operator chose no paid runs. Why: they review the note, they are not an experiment, RS-MWYXU64RVM49 set the same bar for a verdict that could redirect work, and a one-family reading of "should Orbit change direction" is the weakest part of a desk study. Alternatives: no review (rejected: the verdict is a judgement, and nothing else in the task checks it); a Claude-only turn (rejected: the question is partly whether other harnesses can carry skills, where a Codex reader sees what a Claude one does not).

## What is known, as of 2026-12-02

Verified in this repository at the mint; recount, do not copy.

- **Skills shipped: two.** `plugin/skills/orbit-mint/SKILL.md` (41 lines) and `plugin/skills/orbit-pm/SKILL.md`
  (56 lines). `git log -- plugin/skills` shows no other skill has ever been added. So question 2 already looks like
  "no"; the note confirms it and says so.
- **Procedure is pushed, not pulled.** A session's instructions are built by code and put in its prompt:
  `chain/briefs/AGENT.md` (581 lines), `chain/briefs/SUPERVISOR.md` (165), `chain/briefs/BACKLOG-UNIT.md` (83),
  and the builders `ops/task_brief.mjs`, `ops/backlog_mint_brief.mjs`, `ops/brainstorm_brief.mjs`,
  `ops/pm_brief.mjs`, `ops/einstein_brief.mjs`, `ops/aristotle_brief.mjs`. Seven packs under `packs/` and six kind
  templates under `templates/kinds/` carry per-kind rules; `plugin/hooks/pack-delivery.mjs` injects a pack's Pinned
  section at session start. That is Orbit's own staged delivery, built beside the skill mechanism.
- **Two bridges already exist.** `ops/backlog_mint_brief.mjs` reads the orbit-mint SKILL.md and inlines it in the
  MINT brief (one source, pushed). `ops/pm_brief.mjs` tells the PM session to load the `orbit-pm` skill for its
  procedures (pulled). The note compares the two as the patterns a conversion would follow.
- **Every brief tells agents to make skills.** `ops/task_brief.mjs` and `chain/briefs/AGENT.md` end with "a repeated
  multi-step procedure belongs in a skill". No skill has come of it. The note counts the lessons in
  `batches/*/REPORT.md` and handovers that named a skill, and says where each went.
- **Cross-harness loading.** docs/PROVIDERS.md, "Side by side", row Skills: Claude loads plugin skills; `install.sh`
  (step `codex-skills`) links `~/.agents/skills/orbit-mint` and `orbit-pm` for Codex; `lib/personal-sync.mjs` syncs
  shared skills to Claude and Antigravity; `orbit pm health` reports drift. `tests/orbit-skills.test.mjs` holds
  orbit-mint's frontmatter to `name` and `description` so every harness can read it.
- **The Router restricts skills.** In a routed launch `lib/router/skill-resolution.mjs` lets a `Skill` call through
  only when the skill does not fork, change the model, add hooks or run shell, and is the file the session started
  with (docs/ROUTER.md, "Skills in a routed launch"). `lib/router/skill-refusals.mjs` reports refusals in a drain's
  report. EN-MWYU6DZ9IKXZ records that a daemon-hosted session refuses every skill call.
- **One measurement exists.** docs/research/operations-routing.md: Claude found the `orbit-mint` skill unaided for
  every mint request, Codex had to be pointed at the file, and for other operations sessions surveyed code until
  the operations list was pushed at session start.
- **One native subagent.** `plugin/agents/read-only-child.md`: a tool-restricted Router child, not a persona.

Related, none a prerequisite: EN-MW1GTTDN5FST (Seedling replaces the MINT menu choice and keeps the shared skill),
DO-MWYB95HONJKK (when a session mints in place), T-MW63KVBA41KD (deferred: replace harness prose the packs
duplicate), docs/research/agent-coding-lessons.md (reviewed what the briefs and the one skill then shipped tell an
agent).

## What to read outside the repository

Read each first-hand where it can be fetched; say in the note where a transcript or summary stood in for the talk.
Quote sparingly and give the URL and the date read. If the session cannot reach the web, route the task to the
operator with that reason: do not write the sources from memory.

- The talk "Don't Build Agents, Build Skills Instead" (Barry Zhang and Mahesh Murag, AI Engineer Code Summit, 2025):
  `https://www.ai.engineer/talks/agent-skills`.
- "Equipping agents for the real world with Agent Skills":
  `https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills`.
- "Building agents with Skills: Equipping agents for specialized work":
  `https://claude.com/blog/building-agents-with-skills-equipping-agents-for-specialized-work`.
- The counter-case: Anthropic's "Building effective agents", its write-up of the multi-agent research system, and
  the Claude Code documentation on subagents and on skills (what a skill's frontmatter can set, and how a skill is
  chosen for loading). Find the current URLs; the check in AC2 looks for `building-effective-agents`,
  `multi-agent-research` and `sub-agents` or `subagents`.

The talk's title is a slogan. State what it argues against (many specialised agents, each rebuilt with its own
scaffolding) and what it leaves standing (a general agent that loads expertise on demand; separate contexts where
the work needs them), so the verdict is measured against the argument and not the title.

## The registered rules, written before the audit

Do not change these after the inventory is read; a change found necessary is recorded in the note as an amendment,
with its reason, before the verdict.

**A role is a justified separate session** when it differs from a general session in at least one of: its tool or
permission set, its sandbox, its model or provider (a cross-family review), its context (isolation from the work it
judges, or a context too large to share), or its schedule. A role that differs only in the text of its prompt is a
persona. Role verdicts: `justified` or `persona`, with the differences listed in `separate_because` (`tools`,
`permissions`, `sandbox`, `model`, `provider`, `context`, `schedule`; empty for a persona).

**A surface is a skill candidate** when all four hold:

1. It is procedure: how to do a kind of work. Authority, identity and the state of this one run (the task, its
   worktree, its grant) are not.
2. It is needed in only part of a session, or by more than one role. Text every session of a role needs from its
   first turn gains nothing from being pulled.
3. Every harness that receives it today can load it as a skill, or can be handed the same file inlined, and the
   Router's guard would let it through as written.
4. Missing it breaks no rule. What must hold every time stays pushed or moves to a hook, a guard or a test: a
   skill is loaded when the model chooses to load it.

Surface verdicts: `keep-pushed`, `skill` (pulled on demand), `skill-inlined` (a SKILL.md is the one source and the
brief inlines it, as MINT does today), or `code` (belongs in a hook, guard or test). A long brief is split by
section where its sections differ: the record may hold several entries for one file, each naming its heading, and
`--verify` checks that every matched file has at least one.

**The three answers.** `personas_instead_of_skills`: `yes` when most roles are personas, `no` when none is,
`partly` otherwise, and `partly` also when the roles are justified and their briefs hold skill candidates the role
does not need pushed. `skill_heavy_today`: `yes` or `no`. `recommendation`: `stay` when no candidate would repay its
conversion; `pilot` when some would and the gain is unmeasured; `transform` only when the existing measurements
already show the gain.

## The inventory

`inventory.mjs` matches, at least: `plugin/skills/*/SKILL.md`, `plugin/agents/*.md`, `plugin/commands/*.md`,
`chain/briefs/*.md`, `ops/*_brief.mjs`, `packs/*.md`, `templates/kinds/*.md`,
`templates/socrates/default/practices.md` and `templates/aristotle/practices.md`. It counts the hooks under
`plugin/hooks/` and `codex/hooks/` as two groups with their file counts: they are guards, already `code`. Add a glob
when the audit finds procedure delivered some other way, and say so in the note.

## The roles

At least: PM (`ops/pm_brief.mjs`, `plugin/skills/orbit-pm`), SEEDLING (`ops/brainstorm_brief.mjs`,
`lib/seedling-intake.mjs`), EINSTEIN (`ops/einstein_brief.mjs`), ARISTOTLE (`ops/aristotle_brief.mjs`,
`templates/aristotle/`), SOCRATES (`ops/socrates.mjs`, `templates/socrates/`), MINT (`ops/backlog_mint_brief.mjs`),
the dispatched worker (`ops/task_brief.mjs`, `packs/`), the BATCH unit agent (`chain/briefs/AGENT.md`,
`chain/briefs/BACKLOG-UNIT.md`), the BATCH supervisor (`chain/briefs/SUPERVISOR.md`) and the Router's read-only
child (`plugin/agents/read-only-child.md`). Add any other role that opens a session of its own, such as the lander
or a Morse session if one is built. Read docs/OPS-MENU.md and docs/GLOSSARY.json for what each role is for, and the
launch code for what its session is actually given.

## Limits to check

The section "What a skill cannot carry in Orbit today" states each of these from the code, naming the file:

- Which harnesses load a skill, from where, and what Orbit installs for each (`lib/personal-sync.mjs`,
  `install.sh`, docs/PROVIDERS.md); what a Mirror or Antigravity session gets.
- What the Router's guard refuses, and what that rules out in a skill Orbit would ship
  (`lib/router/skill-resolution.mjs`, `lib/router/skill-refusals.mjs`).
- Pulled against pushed in a headless run: what Orbit has measured about a session finding a skill unaided
  (docs/research/operations-routing.md), and what is unmeasured.
- The two bridges: inlining a SKILL.md into a brief (`ops/backlog_mint_brief.mjs`) and pointing a brief at a skill
  (`ops/pm_brief.mjs`).
- Packs as Orbit's own staged delivery (`plugin/hooks/pack-delivery.mjs`, docs/PACKS.md): what a pack does that a
  skill does not (pinned text that survives compaction, rule ids that `orbit chain briefs-report` compares), and
  the reverse.
- What a skill's frontmatter may hold if every harness is to read it (`tests/orbit-skills.test.mjs`).

## The decision

"Decision for the operator" holds one question: whether to convert, with the options `stay`, `pilot` (naming the
top-ranked candidate and its before-and-after measure) and `transform`, the recommendation first with why. Put the
same question in the pull request body. Follow-up tasks are the operator's to ask for after reading the verdict.
Work found that is unrelated to the conversion (a bug, a stale doc) is found work as usual.

Keep the note general: it names no project, person outside the cited authors, home folder or secret
(tests/scan.test.mjs).

## Tests that prove it

- `node docs/research/skills-and-roles/inventory.mjs --verify docs/research/skills-and-roles/inventory.json` exits 0
  on the committed record. Try it once on a copy with one surface entry removed, once with a line count changed,
  once with a verdict outside the set, and once with `recommendation` set to `pilot` and `candidates` emptied: each
  is refused. Report the four refusals in the pull request body.
- Each path the note names exists: AC3's check pairs the name in the note with `test -f`.
- `node --test tests/operator-docs.test.mjs tests/scan.test.mjs` passes with the note and the docs/README.md line
  added.

## Decisions made during the audit

Agent decision (2026-12-02, yolo): the inventory gains fifteen files beyond the registered globs (the operations list, the yolo rules, Codex's managed block, the drain note, two files a session is sent to read, and nine prompt builders not named `*_brief.mjs`) and three roles beyond the named ones (the PM mint worker, the /unblock session, the REFRESH drafter). Why: each carries procedure to a session, or opens a session of its own, and the task says to add a glob and a role where the audit finds one. Alternatives: keep to the registered globs (rejected: the operations list and the found-work text, where the top candidate sits, would go unclassified); add every file holding a prompt string (rejected: probes, benchmarks and eval fixtures are not sessions that do Orbit's work).

Agent decision (2026-12-02, yolo): one amendment to the registered rules, recorded in the note and the record before the verdict: a file read on the prompt's command is entered as `pulled` but is not a chosen load, condition 4 applies to a chosen load only, and a `skill-inlined` surface may hold text that must hold. Why: the three BATCH briefs reach a session by a commanded read, which the registered rules did not separate from a model's choice. Alternatives: enter the BATCH briefs as `pushed` (rejected: they are not in the prompt, and the note would misstate how 829 lines reach a session); read condition 4 literally (rejected: it would bar the existing orbit-mint skill, which the MINT brief inlines, from holding its own authority paragraph).

Agent decision (2026-12-02, yolo): MINT and the /unblock session are `justified` by permissions, not `persona`, reversing the first draft after the Codex Socrates turn. Why: both launch with `ORBIT_SESSION_ROLE=scoping`, and under yolo the ask guard grants that role questions it refuses an execution session (`judgeAsk`, plugin/lib/yolo-asks.mjs), which is a permission difference by the registered test. Alternatives: keep `persona` because the flag adds no tool or path (rejected: the registered rule names the permission set, and bending it after reading the inventory is what registering it was meant to prevent); amend the rule to exclude the ask permission (rejected: the amendment would exist only to keep a conclusion).

Agent decision (2026-12-02, yolo): the recommendation is `pilot`, on candidate 1 alone, in the smallest version the two Socrates turns proposed (start with `FOUND_WORK_STEP` alone; authority and the `kind` command stay pushed and are held equal to the skill by a lint-time check; only the how moves behind the skill). Why: one conversion would repay itself and its behavioural gain is unmeasured, which is the registered meaning of `pilot`. Alternatives: `stay` (rejected: five tellings of one procedure that have already begun to differ); `transform` (rejected: no measurement shows a gain, and a chosen load is unmeasured or failed in three harnesses).

Agent decision (2026-12-02, yolo): two found-work tasks minted in this pull request, T-MX5XXSIU01SW and T-MX5XXSN75LTP; the two shell recipes in chain/briefs/AGENT.md and the conversion itself are not minted. Why: the first two are unrelated to the conversion (a stale docs row with a missing test, and a prompt-held boundary), and the task leaves conversion follow-ups to the operator. Alternatives: mint nothing (rejected: found work is minted under yolo); mint the pilot (rejected: the task says it mints no conversion task).
