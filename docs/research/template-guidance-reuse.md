# Canonical template guidance across mint and dispatch paths

Research for RS-MUY1I3BGQE9V, inspected **2026-10-08** at revision **af6381e**. The originating assessment used
eaf7a5e. Of its starting references, ops/task_brief.mjs:61-63 and chain/briefs/BACKLOG-UNIT.md:18-30 are unchanged;
the found-work step it cited as chain/briefs/AGENT.md:68-71 is at 74-80 now, and its text still names no kind or
template. Line numbers below are af6381e's. The prerequisites are T-MUV5TF88XFS5 (the kind templates, their lint and
the mint and dispatch wiring), T-MUV6RLPVTLJG (one dispatch brief for every BACKLOG entry point) and
NF-MUW7E2Q7RX8Y (the program brief); all three are DONE in `backlog/archive/`.

Labels: **observed** means read in source at af6381e, or shown by a fixture or the read-only probe under "Repository
claim checks". **Inferred** means reasoned from observed facts and not run. **Proposed** means nothing here ships
it. Every interface marked proposed is new.

**Finding.** Two of Orbit's nine criteria- or test-writing paths reach the kind templates. Interactive dispatch
embeds the kind's whole "Tests that prove it" section and names the template file; MINT names the kind list and
the template folder and tells the session to read it. Brainstorm minting, NOT LANDED resume, a BATCH unit's work and
found-work mint, PROGRAM planning, the headless PROGRAM boundary and the yolo "write missing criteria" rule carry no
template path, kind list or section; the program brief has the bare phrase "with the kind templates". What still
holds on every path on the built-in backlog is lint: an open task with criteria needs a known kind and a checked
criterion per required tag, and `npm test` lints Orbit's own backlog. So the gap is in the guidance an agent reads,
not in what can land: required tags are enforced everywhere, the worked examples and test shapes reach only two
paths.

**Recommendation (proposed; the operator decides whether to mint it).** Canonical pointers, not a shared renderer:
one exported pointer in ops/templates.mjs, rendered with the absolute template folder by the five JavaScript
renderers that lack it, and one fixed sentence in the three Markdown briefs that points at that rendered fact,
pinned by a parity test. It is the pattern `YOLO_POINTER` already uses (plugin/lib/autonomy.mjs:19,
tests/yolo-briefs.test.mjs:11-18). A 5-point feature, owner agent, in a tooling stage of its own. Details under
"Recommendation".

## Questions

1. Which producer or consumer of a task's criteria and tests reads which template material, and what does each omit?
2. For one representative task, what does each path actually put in front of the agent?
3. Shared rendering or canonical pointers: which is the smaller supported change, given custom adapters, template
   provenance and compatibility with projects that have no kinds?
4. What bounded follow-up, with which parity tests, effort and owner?

## Path coverage

### Where the templates live (observed)

The kind templates are six files, `templates/kinds/{bugfix,docs,feature,hook,ops-view,refactor}.md`. Each has
`required` tags in its front matter and two body sections, "Acceptance criteria" (good and bad examples) and "Tests
that prove it" (ops/templates.mjs:1-9, 16). ops/templates.mjs loads them once at import from a fixed folder beside
itself (`TEMPLATE_DIR`, line 15) and exports `TEMPLATES`, `KINDS`, `section(kind, title)` and `templatePath(kind)`
(51-56). There is no project-level override: "Templates are Orbit's only for now" (docs/TEMPLATES.md:58).
lib/templates.mjs is unrelated: it renders install snippets for zsh and Codex (install.sh:166, 281), not task kinds.
It is the only other "template engine" in the repository, and nothing here proposes a third.

### The map (observed unless marked)

| # | Path | Producer of the brief | Writes | Template material it carries | Omitted | Backstop |
|---|---|---|---|---|---|---|
| D | Interactive dispatch: `task`, Ops BACKLOG, Agent Deck's Codex picker (T-MUV6RLPVTLJG) | ops/task_brief.mjs, via `_task_brief` (ops/agents.zsh:1313-1316); a project's `commands.taskBrief` replaces it | tests | **injected**: the kind's whole "Tests that prove it" section and the absolute `templatePath(kind)` (task_brief.mjs:61-63); the "do not edit templates; observations to memory" rule (63) | "Acceptance criteria" examples (not needed: dispatch does not write criteria) | lint, through the task's own criteria |
| M | Ops MINT | ops/backlog_mint_brief.mjs (`commands.mintBrief`) | criteria | **pointer**: the kind list and `join(TEMPLATE_DIR, '<kind>.md')`, "write the criteria from it as rules", "never change a template in a mint", run lint (43-45) | no section text; the session must open the file | lint (45) |
| B | Ops BRAINSTORM with a backlog worktree | ops/brainstorm_brief.mjs `renderBrief` (69-75, 123); an adapter's `brainstormBrief` builds on it (docs/ADAPTER.md:19, ops/brainstorm.mjs:326) | criteria | **none**: "mint a task ... acceptance criteria with check commands", "check the files: lint" (71, 74) | kind, kind list, template path, examples, the memory rule | lint, if the session runs it; the operator lands the branch |
| B0 | Ops BRAINSTORM without a backlog worktree | the same, `bw` null (124) | a "Draft task" in the idea note | **none** | all | the MINT session that follows (path M) |
| R | Ops NOT LANDED resume of stranded backlog work (a mint or a unit branch left unmerged) | ops/stranded_resume.mjs `resumeBrief` (20-31), launched from ops/agents.zsh:1149 | criteria or tests | **none**: "Finish or refine the task record", the raw task file and `YOLO_POINTER` | kind list, template path, examples, the memory rule | lint |
| U | BATCH unit work | the handover (chain/run.mjs:590-623) plus chain/briefs/AGENT.md and BACKLOG-UNIT.md | tests | **none**: "Tests first ... a test that fails without the change" (BACKLOG-UNIT.md:24-26). AGENT.md:66-67 has the agent run `show <id> --json`, which carries `kind` and `covers`, but no brief says what to do with the kind; the text form `show <id>` that BACKLOG-UNIT.md:18 names omits `kind` (ops/backlog_cli.mjs:570-582) | the kind's "Tests that prove it", the template path, the memory rule | lint on the unit's own task |
| F | BATCH or member-run found-work mint | chain/briefs/AGENT.md:74-80 | criteria | **none**: "`new "<title>"`, then fill the file in: summary, criteria with checks, points" | kind, template path, examples | lint (`npm test`, tests/backlog-cli.test.mjs:719) |
| Pp | PROGRAM planning (Ops → PROGRAMS) | chain/program_brief.mjs:16-27 (PROGRAM.md plus Entry facts), via `_wt_program_brief` (ops/agents.zsh:535-548); a project's `commands.programBrief` replaces it (docs/CONFIG.md:186) | criteria (yolo: missing ones) | **bare phrase**: `kind --untagged` names template gaps (PROGRAM.md:22-23) | template path and kind list (Entry facts give neither), examples, the memory rule | lint |
| Pb | Headless PROGRAM boundary, where found-work mints happen | chain/program-runtime.mjs:282-284: the launch prompt is "Read <PROGRAM.md> and follow it ..." with no Entry facts; the comment at program_brief.mjs:2 says the brief is shared with the boundary launcher, but the boundary does not call `programBrief` | criteria | **bare phrase**: "mint from found lists with the kind templates" (PROGRAM.md:164) | template path, kind list, examples, the memory rule | lint |
| Y | Yolo rules 3 and 5, in every brief that points at them | plugin/lib/autonomy.mjs:66, 68 | criteria | **none**: "Missing acceptance criteria. Write them into the task"; "Found work. Mint it without asking" | all | lint, on the built-in backlog only |

Two consumers sit outside the agent briefs. `backlog_cli.mjs lint` (312-322) and `kind <id> <kind>` (401-430) read
`required` and are the enforcement every path shares. `orbit update` reports a read-only kind-lint advisory for
each project on the built-in backlog (lib/adopt.mjs:167-182). The deprecated batch planner
(chain/batch_plan_brief.mjs:2) writes plans, not task criteria, and is no longer an Ops action.

### The same task through each path (observed)

The representative task is the one open bugfix, BF-MUZGL5UNO17J. For B, U, F, Pp, Pb and Y, nothing in the brief's
own text depends on the task, so a bugfix of any title gets the same guidance. The probe under "Repository claim
checks" renders each brief and asks: does it list every kind, name `templates/kinds`, contain the bugfix template's
"Tests that prove it" or "Acceptance criteria" section whole, name the required tag `regression-test`, mention lint,
and give the memory rule (`inbox-add`)? Character counts include local paths and vary by a few dozen between
machines; the yes/no flags do not. Paths R and Pb are checked by source, not rendered: R needs a stranded worktree,
and Pb's prompt is a one-line string in chain/program-runtime.mjs:284 whose only template wording is in the
PROGRAM.md it names.

| Path | Kind list | `templates/kinds` | Tests section whole | Criteria section whole | `regression-test` | lint | memory rule |
|---|---|---|---|---|---|---|---|
| D, Claude (4,846 chars) | no | yes | **yes** | no | no | no | yes |
| D, Codex (4,696) | no | yes | **yes** | no | no | no | yes |
| M (4,240) | **yes** | **yes** | no | no | no | yes | yes |
| B with backlog worktree (5,373) | no | no | no | no | no | yes | no |
| B0 (4,070) | no | no | no | no | no | no | no |
| U: AGENT.md + BACKLOG-UNIT.md (17,266) | no | no | no | no | no | no | no |
| U: `show <id>` text (2,282) | no | no | no | no | no | no | no |
| U: `show <id> --json` (2,757) | no | no | no | no | yes, in the task's own `covers` | no | no |
| Pp: program brief with Entry facts (14,850) | no | no | no | no | no | no | no |
| Pb: boundary prompt plus PROGRAM.md (source) | no | no | no | no | no | no | no |
| R: `resumeBrief` (source; the task record it quotes carries `kind`) | no | no | no | no | only if the record covers it | no | no |
| Y (3,861) | no | no | no | no | no | no | no |

The bugfix template's tests section asks for "the smallest input that triggered the bug, as its own named test" and
"a failure mode, not only the happy path", with real test files as models (templates/kinds/bugfix.md:25-31). Only
path D shows that text to the agent who writes the test. A BATCH unit given the same task sees "a test that fails
without the change" and nothing more. The template's warning that a regression test must fail on the old code ("run
it against the parent commit once", bugfix.md:22-23) is in its "Acceptance criteria" section, so D does not show it
either: only M points at the file that holds it.

### Observed omission versus assumed behaviour

- **Observed.** The table above: which text each brief contains. Also observed: lint refuses an open task with
  criteria and no kind, or with an uncovered required tag (tests/backlog-cli.test.mjs:331-340), and the real
  backlog lints clean under `npm test` (tests/backlog-cli.test.mjs:719-720). None of the 86 task files in `backlog/`
  and `backlog/archive/` carries a check command with an unfilled `<placeholder>` from a template's `check_hint`.
- **Observed, then inferred.** Lint's refusal names its fix, `kind <id> <kind>`, which appends the template's
  default criterion with its `<placeholders>`, after which the task lints clean (tests/backlog-cli.test.mjs:339-340;
  docs/TEMPLATES.md:32-39). Nothing in lint rejects the placeholder. Inferred: an agent on path B, R, F, Pp, Pb or Y
  that hits the refusal can follow that fix and land the default unsharpened. The zero count above says it has not
  landed yet, not that it cannot.
- **Inferred, not measured.** A BATCH agent is shown `kind: bugfix` by `show <id> --json` (AGENT.md:66-67) but is
  never told what to do with it. It may open the template on its own, from that field and docs/TEMPLATES.md. Whether it does, and whether tests written with the section are better than tests written
  without it, needs live delivery evidence this task does not authorise. No such comparison exists: the delivery
  baseline (docs/research/delivery-evaluation-baseline.md) records outcomes per unit, not per brief variant.
- **Not a gap.** Dispatch carries no "Acceptance criteria" examples and MINT carries no "Tests that prove it":
  each path gets the half its job uses.

## Shared rendering or canonical pointers

### The two shapes

- **Shared renderer (proposed shape, rejected below).** One function, say `templateGuidance(kind, use)`, returns
  the section text for a kind and use, and every path embeds its output: the handover per scoped task, the mint
  briefs per chosen kind, the program brief per found item.
- **Canonical pointer (proposed shape, recommended).** One exported sentence, say `TEMPLATE_POINTER`, plus the
  rendered absolute `TEMPLATE_DIR`, placed in every brief that writes criteria or tests. The agent opens the file.
  Dispatch keeps its embedded section as it is.

### Comparison

| Concern | Shared renderer | Canonical pointer |
|---|---|---|
| Markdown briefs (AGENT.md, BACKLOG-UNIT.md, PROGRAM.md) | cannot embed text: they are read as files, not rendered (chain/run.mjs:597 lists them for reading); would need a new rendering step in the chain engine | a fixed sentence, as `YOLO_POINTER` sits verbatim in AGENT.md and BACKLOG-UNIT.md today |
| Kind known when the brief is written | not on M, B, F, Pp, Pb or Y: the kind is chosen during the session, so there is nothing to embed yet; not on U either when a plan scopes by `scope.pool` rather than `scope.tasks` | pointer works before the kind is chosen |
| Custom adapters | a project's `taskBrief` or `mintBrief` command replaces Orbit's brief whole (docs/CONFIG.md:183-184), and `commands.programBrief` replaces the planning brief (186); none would call the renderer. `brainstormBrief` gets `defaultBrief` and keeps whatever it contains | the same for replacing commands, which can import ops/templates.mjs. Better for `chain.briefs.program`: it swaps PROGRAM.md but keeps the Entry facts (program_brief.mjs:17-26), so a pointer there survives it; the adapter that builds on `defaultBrief` keeps it too |
| Projects with no kinds (own backlog CLI) | must render nothing; needs a kind | must say nothing: the renderers gate on `builtinBacklog` (lib/builtin-backlog.mjs, already used at ops/brainstorm.mjs:102 and lib/adopt.mjs:169); Markdown sentence worded conditionally ("if your handover names the kind templates") |
| Template provenance | snapshot of the templates at render time, in the brief | the file at read time, in the installed copy; both read the same installed revision, and neither carries a revision today |
| Size added to each brief | a section per kind, 1-2 kB each | one or two lines |
| Drift risk | low for text, but a fourth copy of the brief-assembly logic | the sentence is pinned by a parity test, as yolo-briefs.test.mjs pins its pointer |
| Precedent | dispatch already embeds one section (task_brief.mjs:62) | `YOLO_POINTER` across eight briefs (tests/yolo-briefs.test.mjs:12-16); program Entry facts (program_brief.mjs:18-26) |

**Provenance (observed, then inferred).** `TEMPLATE_DIR` is fixed beside ops/templates.mjs, so every path reads the
templates of the Orbit copy that runs it: the installed copy for a project, the dev copy for a dev copy's own tests
(ops/templates.mjs:15). A brief records no template revision. For a pointer that is acceptable: the file read
during the session is the one lint enforces in the same session. Inferred: an embedded section could be stale by the
time a long run reaches a late unit after `orbit update`, while lint then enforces the newer file. That favours the
pointer slightly.

**Compatibility (observed).** A row with no kind, or an unknown kind, gets the dispatch brief byte-for-byte as before
(tests/backlog-cli.test.mjs:697-711). Any follow-up must keep that for every path, and keep the open tasks' file
format, ids and commands, since a change to the briefs reaches the next agent of a running plan
(chain/briefs/BACKLOG-UNIT.md, "Traps").

### T-MUV5TF88XFS5's follow-up scope, rechecked

That task left four follow-ups (backlog/archive/t-muv5tf88xfs5.md, its second-to-last paragraph). Against af6381e:
- the brainstorm brief: still uncovered (path B); in scope below;
- the batch-plan brief: deprecated (chain/batch_plan_brief.mjs:2) and writes no task criteria; drop it;
- the chain agent, supervisor and unit briefs: AGENT.md and BACKLOG-UNIT.md are uncovered (paths U, F); the
  supervisor brief writes no criteria or tests; in scope below, with PROGRAM.md and its two launchers (paths Pp, Pb)
  and NOT LANDED resume (path R), none of which existed then;
- project-level overrides: still deferred (docs/TEMPLATES.md:58). A pointer that renders `TEMPLATE_DIR` from one
  place leaves room for an override to change that one place later; nothing here decides it.

## Recommendation

**Agent decision (2026-10-08, yolo): recommend canonical pointers, not a shared renderer.** Why: the kind is not
known when five of the seven uncovered briefs are written (B, F, Pp, Pb, Y; U too under `scope.pool`), the Markdown
briefs cannot embed rendered text without a new chain rendering step, replacing adapters bypass either shape
equally, and the pointer pattern already exists and is tested. Alternatives: a shared renderer (rejected above); no
change (lint already enforces required tags on every path, but leaves the examples and test shapes out of seven
paths); embedding sections in the handover only (covers U, not B, R, F, Pp, Pb).

### The follow-up (proposed; not implemented here, not minted: the plan's `mint: none`)

Title: "Point every criteria- and test-writing brief at the kind templates". Kind `feature`, **5 points**, owner
`agent`: five small renderer changes and three brief sentences, but two of the renderers are the chain engine and
the program runtime, and T4 needs byte-identical fixtures for a project on its own backlog CLI. It changes briefs
the chain uses, so a program or batch puts it in a stage of its own (chain/briefs/PROGRAM.md:27-28).

1. ops/templates.mjs exports `TEMPLATE_POINTER` (proposed): one sentence, "If the task names a kind, its template in
   `<TEMPLATE_DIR>` is the rule for that kind's criteria and tests: required tags covered with checks, criteria
   written from its 'Acceptance criteria', tests from its 'Tests that prove it'. Never edit a template outside a task
   about templates; an observation goes to memory." Rendered with the absolute folder.
2. Five JavaScript renderers add it, each only on the built-in backlog (`builtinBacklog`): brainstorm_brief.mjs's
   `backlogWork` (path B); ops/stranded_resume.mjs `resumeBrief` (path R); chain/program_brief.mjs Entry facts (path
   Pp), as a line "Kind templates: <dir> (kinds: ...)"; the boundary launch prompt in chain/program-runtime.mjs:284
   (path Pb), the same line; chain/run.mjs `renderHandover` (paths U and F), one paragraph. backlog_mint_brief.mjs
   keeps its own wording or switches to the pointer, with its test (tests/backlog-cli.test.mjs:662-663) kept passing.
   Fixing the comment at program_brief.mjs:2, which says the boundary shares that brief, belongs here too.
3. Markdown briefs gain one fixed sentence that defers to that rendered fact: BACKLOG-UNIT.md step 3 ("tests come
   from the kind template your handover names"), AGENT.md step 5 and PROGRAM.md "Found work" ("write the criteria
   from the kind template your handover, Entry facts or launch prompt name").
4. Out of scope: the yolo rules (they serve projects with no kinds and point at briefs that will carry the pointer),
   `show` text output, project-level overrides, any template content, any lint rule (a `<placeholder>` refusal in
   lint is a separate decision for the operator; see "Observed omission").

### Parity-test scenarios (proposed)

- **T1 Pointer presence.** Every Markdown brief that writes criteria or tests (AGENT.md, BACKLOG-UNIT.md,
  PROGRAM.md) contains the fixed sentence; every JS renderer on the built-in backlog imports `TEMPLATE_POINTER`. The
  shape of tests/yolo-briefs.test.mjs:11-18.
- **T2 Same task, same rule.** For one bugfix row, the dispatch brief, the handover of a unit scoping it, the mint
  brief, the resume brief and the boundary prompt all name the same absolute `TEMPLATE_DIR`, and it exists and
  lists `KINDS`.
- **T3 Dispatch unchanged.** The dispatch brief for a bugfix row is byte-for-byte today's (extends
  tests/backlog-cli.test.mjs:697-711).
- **T4 No kinds, no change.** For a fixture project with its own backlog CLI, the handover, the program brief, the
  boundary prompt, the resume brief and the brainstorm brief are byte-for-byte today's.
- **T5 Brainstorm without a backlog worktree** is unchanged (path B0 goes on to MINT).
- **T6 Adapter.** A `brainstormBrief` adapter receives the pointer inside `ctx.defaultBrief`. No test exercises an
  adapter's `defaultBrief` today, so this needs a new fixture (ops/brainstorm.mjs:247, 326 is the code path).
- **T7 Existing suites.** tests/templates.test.mjs, brainstorm-brief, batch-briefs and program-brief still pass;
  program-brief's "kind templates" wording (tests/program-brief.test.mjs:31) still holds.

### What would change the recommendation

If live delivery evidence later showed BATCH units writing weaker tests than dispatched tasks of the same kind, an
embedded section in the handover (the renderer for path U only) would be the next step, measured against this
pointer. No such evidence exists, and gathering it needs authorised live runs.

## Repository claim checks

These read-only checks pair the report's claims with their source, an existing fixture or the probe. They establish
current behaviour, not live-model effectiveness. Results are from 2026-10-08 at af6381e.

```sh
# D: dispatch embeds the kind's tests section and the template path.
grep -qF "section(task.kind, 'Tests that prove it')" ops/task_brief.mjs && grep -qF 'templatePath(task.kind)' ops/task_brief.mjs
# M: the mint brief points at the kind list and the template folder.
grep -qF "Pick the task's kind, one of \${KINDS.join(', ')}" ops/backlog_mint_brief.mjs && grep -qF "join(TEMPLATE_DIR, '<kind>.md')" ops/backlog_mint_brief.mjs
# B, R, U, F, Y: no template wording in these sources.
! grep -qiE 'templates?/kinds|kind template|TEMPLATE' ops/brainstorm_brief.mjs ops/stranded_resume.mjs chain/briefs/AGENT.md chain/briefs/BACKLOG-UNIT.md
! grep -qiE 'template' plugin/lib/autonomy.mjs
# Pp: one bare phrase, no path; Entry facts name no template.
grep -qF 'mint from found lists with the kind templates' chain/briefs/PROGRAM.md && ! grep -qF 'templates/kinds' chain/briefs/PROGRAM.md && ! grep -qi 'template' chain/program_brief.mjs
# Pb: the boundary launches on PROGRAM.md alone, without programBrief's Entry facts.
grep -qF 'Read ${brief} and follow it.' chain/program-runtime.mjs && ! grep -qE 'programBrief|program_brief|template' chain/program-runtime.mjs
# U: the unit agent reads show --json, which has kind; show's text form omits it.
grep -qF 'show <id> --json' chain/briefs/AGENT.md && node ops/backlog_cli.mjs show BF-MUZGL5UNO17J --json | grep -qF '"kind":"bugfix"' && ! node ops/backlog_cli.mjs show BF-MUZGL5UNO17J | grep -q 'kind'
# Lint is the shared backstop; npm test lints the real backlog.
grep -qF "kind: required once the task has acceptance criteria" ops/backlog_cli.mjs && grep -qF "spawnSync(join(ROOT, 'ops', 'backlog_cli.mjs'), ['lint']" tests/backlog-cli.test.mjs
# The pointer precedent.
grep -qF 'export const YOLO_POINTER' plugin/lib/autonomy.mjs && grep -qF 'read(f).includes(YOLO_POINTER)' tests/yolo-briefs.test.mjs
# No unfilled template placeholder in any task's check command (the one hit names a literal "kind <id>").
grep -lE 'command: .*<[a-z-]+>' backlog/*.md backlog/archive/*.md
# The fixtures this task names, and the brief tests in the backlog suite.
node --test tests/templates.test.mjs tests/brainstorm-brief.test.mjs tests/batch-briefs.test.mjs tests/program-brief.test.mjs
node --test --test-name-pattern=brief tests/backlog-cli.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| Dispatch embeds the kind's tests section | D greps; probe rows D; tests/backlog-cli.test.mjs:697-711 | holds: the whole section in both Claude and Codex briefs | a project's own `taskBrief` is not covered |
| MINT points at the kinds and the folder, without section text | M greps; probe row M; tests/backlog-cli.test.mjs:662-663 | holds | whether the session opens the file is agent behaviour, not checked |
| Brainstorm, NOT LANDED resume, BATCH unit, found-work mint and yolo carry no template guidance | the negative greps; probe rows B, B0, U, Y | holds | R is checked by source only; an adapter's `brainstormBrief` may add its own |
| The program brief names the templates only by phrase | Pp grep; probe row Pp | holds | a project's `programBrief` replaces the planning brief |
| The boundary gets PROGRAM.md without Entry facts | Pb grep; chain/program-runtime.mjs:282-284 | holds | source only; the boundary was not launched |
| The unit agent sees `kind` in `show --json`, not in the text form | U grep; probe rows U | holds | — |
| Lint enforces required tags on every built-in-backlog path | lint grep; tests/backlog-cli.test.mjs:331-340, 719-720 | holds, for open unarchived tasks | lint does not judge criterion quality or placeholders |
| No placeholder check has landed | placeholder grep | one file, backlog/archive/en-muw22u59zhc1.md:42, a false positive (`kind <id>` is literal text in a grep) | absence so far, not a guarantee |
| Existing fixtures pass | the two `node --test` lines | 44 of 44 pass; 5 of 5 brief tests pass | they establish current behaviour only |

**The probe.** Saved as a file and run with `node` from the repository root, it renders each brief and prints the
flags in the "same task" table:

<details><summary>path probe (read-only; not committed as a test)</summary>

```js
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const R = process.cwd();
const imp = (p) => import(`${R}/${p}`);
const { section, KINDS } = await imp('ops/templates.mjs');
const tpi = section('bugfix', 'Tests that prove it');
const tacs = section('bugfix', 'Acceptance criteria');
const probe = (name, text) => console.log(JSON.stringify({ path: name, chars: text.length,
  kindList: KINDS.every((k) => text.includes(k)), pathPtr: /templates\/kinds/.test(text),
  tpiWhole: text.includes(tpi), acsWhole: text.includes(tacs), required_tag: text.includes('regression-test'),
  lint: /\blint\b/.test(text), memoryRule: /inbox-add/.test(text) }));
const id = 'BF-MUZGL5UNO17J';
const rows = execFileSync('node', ['ops/backlog_cli.mjs', 'list', '--json']);
probe('D claude', execFileSync('node', ['ops/task_brief.mjs', id, 'claude', R, 'b', 'w', '1', '1'], { input: rows }).toString());
probe('D codex', execFileSync('node', ['ops/task_brief.mjs', id, 'codex', R, 'b', 'w', '1', ''], { input: rows }).toString());
const { mintBrief } = await imp('ops/backlog_mint_brief.mjs');
probe('M', mintBrief({ id: 'BF-X', branch: 'b', worktree: 'w', title: 'Investigate the intermittent Codex time-cap process-exit failure on Linux CI' }, { ORBIT_BACKLOG_CLI: 'ops/backlog_cli.mjs', ORBIT_BACKLOG_DIR: 'backlog' }));
const { renderBrief } = await imp('ops/brainstorm_brief.mjs');
probe('B', renderBrief({ agent: 'claude', topic: 't', sha: 'abc', note: 'n.md', ops: 'ops', main: R, backlog: { cli: 'ops/backlog_cli.mjs', dir: 'backlog' }, backlogWt: { worktree: 'w', branch: 'b', dir: 'w/backlog' } }));
probe('B0', renderBrief({ agent: 'claude', topic: 't', sha: 'abc', note: 'n.md', ops: 'ops', main: R }));
probe('U briefs', readFileSync('chain/briefs/AGENT.md', 'utf8') + readFileSync('chain/briefs/BACKLOG-UNIT.md', 'utf8'));
probe('U show', execFileSync('node', ['ops/backlog_cli.mjs', 'show', id]).toString());
probe('U show --json', execFileSync('node', ['ops/backlog_cli.mjs', 'show', id, '--json']).toString());
const { programBrief } = await imp('chain/program_brief.mjs');
const { loadProject } = await imp('plugin/lib/config.mjs');
probe('Pp', programBrief(loadProject(R), { branch: 'b', worktree: 'w' }));
const { yoloRules } = await imp('plugin/lib/autonomy.mjs');
probe('Y', yoloRules({ migrations: 'none', since: '2026-10-08' }));
```

</details>

**Does the recommendation follow from the evidence?** The coverage table is observed; the recommendation rests on
four observed facts: five paths lack any pointer, four of them cannot know the kind when their brief is written, the
Markdown briefs are read rather than rendered, and a tested pointer pattern exists. It does not rest on a measured
effect on test quality, which no evidence here supports; the report says so and names what would change it.

## Review

AC3 asks a reviewer to check that the recommendation follows from the cited evidence. An independent subagent
reviewed the draft against the sources at af6381e. It opened the cited lines, searched for producers the map
missed, re-ran the probe (every yes/no flag matched) and ran the claim checks (all passed). It found three errors,
now corrected:
- the draft's single PROGRAM row assumed the headless boundary gets program_brief.mjs's Entry facts. It does not
  (chain/program-runtime.mjs:282-284), so the row is split into Pp and Pb, and the follow-up adds the boundary
  prompt as a fifth renderer;
- the draft quoted the bugfix template's "parent commit" warning as part of its tests section. It is in the
  criteria section (bugfix.md:22-23), so dispatch does not show it; the example now quotes bugfix.md:25-31;
- NOT LANDED resume (ops/stranded_resume.mjs) was missing from the map. It is now path R and in the follow-up.

Five should-fixes were applied:
- the `programBrief` override's source is corrected, and the point that `chain.briefs.program` keeps the Entry facts
  is added;
- the renderer count now matches the follow-up's list;
- row U says the agent is shown `kind` by `show --json`;
- T6 says it needs a new fixture;
- "kind known" uses one set of paths in both places, and notes `scope.pool`.

Six nits were also applied: line ranges, the paragraph reference, open tasks only, the stronger test citation,
and the note that character counts vary. The effort estimate rose from 3 to 5 points with the two added
renderers. The reviewer judged that the recommendation follows from the evidence, and found no proposed interface
presented as shipped and no machine-specific path.

## Sources

- **R1** ops/templates.mjs:1-56; templates/kinds/*.md; docs/TEMPLATES.md:24-58; lib/templates.mjs (install
  snippets, unrelated), at af6381e.
- **R2** ops/task_brief.mjs:13-14, 61-63; ops/agents.zsh:1313-1316; tests/backlog-cli.test.mjs:697-711.
- **R3** ops/backlog_mint_brief.mjs:15, 43-45; tests/backlog-cli.test.mjs:662-663.
- **R4** ops/brainstorm_brief.mjs:58-125; ops/brainstorm.mjs:102, 247, 326; docs/ADAPTER.md:19;
  ops/stranded_resume.mjs:20-31; ops/agents.zsh:1149.
- **R5** chain/run.mjs:590-623; chain/briefs/AGENT.md:66-67, 74-80; chain/briefs/BACKLOG-UNIT.md:18-30;
  ops/backlog_cli.mjs:570-582 (`showText`).
- **R6** chain/program_brief.mjs:2, 16-27; ops/agents.zsh:535-548; chain/program-runtime.mjs:282-284;
  chain/briefs/PROGRAM.md:20-28, 160-168; tests/program-brief.test.mjs:31; templates/kinds/bugfix.md:22-31.
- **R7** plugin/lib/autonomy.mjs:19, 66, 68; tests/yolo-briefs.test.mjs:11-18.
- **R8** ops/backlog_cli.mjs:250-266 (`kindGaps`), 312-322 (lint), 343-351 (`create`, no kind), 401-430
  (`setKind`); tests/backlog-cli.test.mjs:331-340, 719-720; lib/adopt.mjs:167-182; lib/builtin-backlog.mjs.
- **R9** docs/CONFIG.md:134-146, 183-186; chain/batch_plan_brief.mjs:2.
- **R10** backlog/archive/t-muv5tf88xfs5.md, t-muv6rlpvtljg.md, nf-muw7e2q7rx8y.md (all DONE);
  docs/research/delivery-evaluation-baseline.md (RS-MUY1I3NC2TOF) for what per-unit evidence exists.
- **T1** tests/templates.test.mjs, brainstorm-brief, batch-briefs, program-brief, and the brief tests in
  backlog-cli, run 2026-10-08 at af6381e.
- No external source is used. The question is about Orbit's own briefs, so no benchmark, case study or emulation
  applies, and no savings figure is claimed.
