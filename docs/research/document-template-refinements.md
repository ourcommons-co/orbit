# Specification and plan templates: reuse, formats and verification

Research for RS-MUY1I3JE6IH1, inspected **2026-10-09** at revision **caa498d**. The originating assessment used
eaf7a5e (2026-10-07). Since then docs/voyager/DESIGN.md has not changed (last touched by 3f8cb38, 2026-10-07), but
programs became Ops' default planning flow (5166714, 2026-10-08), which changes who writes batch plans. The
prerequisites are DO-MUXJEOBM19FY (the Voyager design), RS-MUXMYWHKJUSG (Codex packaging), T-MUV5TF88XFS5 (the kind
templates) and DO-MUW8WRA5FLE3 (the program spec). All four are DONE in `backlog/archive/`. Line numbers are those
at caa498d.

Labels: **observed** means read in source at caa498d, or shown by a fixture suite or a read-only probe under
"Repository claim checks". **Inferred** means reasoned from observed facts and not run. **Proposed** means nothing
here ships it. Every interface marked proposed is new, and none of them is implemented by this task.

This report reuses earlier findings rather than re-deriving them. docs/research/template-guidance-reuse.md maps
every brief that writes criteria or tests ("Path coverage"). docs/research/task-dispatch-readiness.md separates
draft lint from dispatch readiness. docs/research/acceptance-evidence.md proposes a revision-bound evidence record
and audit.

## Questions

1. What of Voyager is shipped and what is proposed, and how do its eight categories, `program-plan` with
   `subject: batch-plan` above all, map to the formats Orbit actually checks?
2. How should a spec and an implementation plan link a requirement to its acceptance evidence, given that Orbit's
   `docs-accurate` tag asks every named command to exist, while a design names commands that do not exist yet?
3. What is the smallest worthwhile change: Voyager delivery first, Orbit refinements, adopter-specific template
   overrides, or nothing?

## Ownership and categories

### Shipped versus proposed (observed)

- **Nothing of Voyager is shipped.** The design says so itself (docs/voyager/DESIGN.md:3-10, "a proposed design,
  not a shipped feature"). On 2026-10-09, this session found no `voyager` or `folio` repository in the GitHub
  organisation that hosts Orbit (`gh repo list`, `gh search repos voyager --owner`), no `voyager` command on PATH and
  no Voyager plugin in `claude plugin list`. So **Voyager's implementation cannot be inspected**: there is none to
  read. Every Voyager claim below is a claim about the design.
- **What Orbit does ship of it** is the design record: docs/voyager/DESIGN.md, docs/voyager/contracts.schema.json,
  docs/voyager/examples.json and docs/voyager/research/codex-packaging.md, pinned by tests/voyager-design.test.mjs.
  The delivery breakdown (F1 to F8, DESIGN.md:808-820) has no backlog task: the only open or archived tasks naming
  Voyager or Folio are DO-MUXJEOBM19FY, RS-MUXMYWHKJUSG, RS-MUY1K1GV4H14 and this one.
- **Orbit's shipped formats** are the backlog task file (`ops/backlog_cli.mjs lint`, docs/TEMPLATES.md:24-38), the
  batch plan (`orbit chain plan-check`, docs/BATCH.md:82-124) and the program file (`orbit chain program check`,
  docs/PROGRAM.md:372-403). chain/program-check.mjs imports `parsePlan` (line 8) and runs it on the program file
  (line 72), so all three formats split front matter from body the same way.
- **Prose plans are not executable.** The one prose spec and plan pair in the repository is
  docs/superpowers/specs/2026-10-06-yolo-mode-design.md and docs/superpowers/plans/2026-10-06-yolo-mode.md. Yolo mode
  shipped: `orbit yolo on|off|status|rules|report` is a command on `main` (bin/orbit:16), resolved by
  plugin/lib/autonomy.mjs. Yet the spec's line 3 still reads "Status: design, awaiting the
  operator's review. Nothing here is built yet", and the plan still has 92 unticked `- [ ]` steps and no ticked one.
  No Orbit command reads either file. A prose plan's checkboxes are not execution state, and its status line is
  not updated by landing.

### The eight categories against authoritative formats

| Category (schema enum, contracts.schema.json:16) | Authoritative format in Orbit today | What checks it | Status |
|---|---|---|---|
| research-report | none: free Markdown under docs/research/ | the task's own criteria (heading greps, fixture suites) | observed |
| spec | none: free Markdown (docs/PROGRAM.md, docs/voyager/DESIGN.md, docs/superpowers/specs/) | a per-spec test where one exists: tests/program-spec.test.mjs, tests/voyager-design.test.mjs | observed |
| implementation-plan | none: prose (docs/superpowers/plans/) | nothing | observed |
| minted-task | backlog task file, `subject: backlog-task` | `backlog_cli.mjs lint`, the kind template's `required` tags | observed (format); the label's survival is pinned by tests/voyager-design.test.mjs:101-120 |
| decision-record | none as a file; Orbit records decisions as `Operator decision (YYYY-MM-DD):` and `Agent decision (YYYY-MM-DD, yolo):` lines in task and plan bodies, and as Decisions tables in specs | nothing beyond the host file's check | observed |
| rollout-plan | none | nothing | observed |
| review-report | none (research reports carry a "Review" section by convention) | nothing | observed |
| **program-plan** | **a batch plan** by its outline (DESIGN.md:445-453: "the batch plan file as docs/BATCH.md defines it", `subject: batch-plan`) | `orbit chain plan-check` | observed (design text) |

**The `program-plan` mismatch (observed, then inferred).** Four facts:

1. The category's outline and fixture describe a batch plan only (DESIGN.md:447-453). The skill's labelling step
   gives `--subject batch-plan:<path>` and no program form (DESIGN.md:298).
2. The schema's `subject.kind` also allows `program` (contracts.schema.json:85), and its description names "a
   program file" (line 80). No category's outline, self-check or example covers that subject. examples.json has no
   `program-plan` example at all: its labelled examples use `spec` (8), `minted-task` (1) and the refused
   `status-update` (1).
3. Orbit's own vocabulary now uses "program" for the PROGRAM.md file (docs/PROGRAM.md:372). Since 5166714 the
   program brief writes the program file and its lane plans together. The standalone batch-plan brief is
   "Deprecated" (chain/batch_plan_brief.mjs:2), and chain/briefs/PROGRAM.md:55 runs program-check plus plan-check
   for every plan.
4. The outline lists front-matter keys `batch`, `briefs`, `units`, `workspace`, `cursor`, `authorisation`. It omits
   `plan_version`, `title` and `limits`, all three required by docs/BATCH.md:93-121. Its "Sufficient context" names
   the standing grant but not the program grant (`chain.programGrant`, chain/program_brief.mjs:23).

Inferred: a drafter following the template as written would label a program file `program-plan` with no matching
outline. It would also copy an incomplete key list. plan-check would catch the missing keys; nothing would catch
the outline gap.

### Migrations, with owners (proposed; none implemented here)

| # | Change | Where | Owner | Effort |
|---|---|---|---|---|
| M1 | `program-plan` covers both subjects. Its outline, self-check and context are written per subject: `batch-plan` → docs/BATCH.md section 3 by reference (no copied key list) plus `orbit chain plan-check`; `program` → docs/PROGRAM.md section 3 plus `orbit chain program check` and the program grant. Category name unchanged | DESIGN.md "Templates" | Orbit docs task while docs/voyager is the only copy; Voyager's F3 after | 1 pt |
| M2 | A semantic rule: `program-plan` needs `subject.kind` ∈ {`batch-plan`, `program`}, `minted-task` needs `backlog-task`. No enum change: `subject.kind` already has the three values | examples.json: two valid `program-plan` examples (one per subject), one invalid `program-plan-no-subject` (`layer: semantic`) | same as M1; Voyager's F2 implements the rule | inside M1 |
| M3 | tests/voyager-design.test.mjs runs `checkPlan` on a labelled valid fixture plan, and `checkProgram` on a labelled fixture program, not only `parsePlan` on a stub (lines 116-120 parse `batch: fixture, units: []`, which plan-check would refuse) | tests/ | Orbit | inside M1 |

Ownership follows the design's own rule (DESIGN.md:362-370). The category allowlist, templates and examples change
together through one pull request. Until a Voyager repository exists, that pull request is an Orbit one against
docs/voyager/. After F2 copies the schema, Voyager owns it. The category **rename** (for example `program-plan` →
`chain-plan`) is out of scope and not recommended. The subject already disambiguates, and a rename touches the enum,
the test's `CATEGORIES` and every label.

## Worked examples

All three use the Tidepool fixture project from DESIGN.md:355-360 for content. Every repository command named as
*current* was run at caa498d (see "Repository claim checks"). Every Tidepool command is **proposed**, a fixture of
the Tidepool project, and is labelled so.

### A spec row: requirement to evidence

From the Tidepool sync conflict spec (DESIGN.md:391-393), one Verification row as a spec would carry it:

```markdown
| Req | Decision | AC | Command | Expected | Checked at |
|---|---|---|---|---|---|
| R2: an offline edit is never lost | D1 keep-both, recommended; q-conflict-policy open (required) | AC2 | `npm test -- sync/conflict.test.mjs` (proposed: Tidepool fixture) | exit 0; the test asserts two copies after a concurrent edit | not yet run (proposed) |
```

The row links each link of the chain once. The **Checked at** column carries a revision only after the command has
run there. Until then it says `not yet run (proposed)`, which is the honest status of a design.

### The implementation-plan step that carries it

```markdown
### Task 2: write both copies on conflict  (spec R2, D1; AC2)
- [ ] Add the failing test sync/conflict.test.mjs: two offline edits, one sync, expect two notes.
- [ ] Implement keep-both in sync/merge.mjs.
- [ ] Verify: `npm test -- sync/conflict.test.mjs` → exit 0. Record the commit it passed at in the PR, not here.
Held by: q-conflict-policy (required) until answered; the plan says so and does not guess.
```

The checkbox stays an execution step, never a question (DESIGN.md:537-542). The result goes to the pull request,
where a revision exists, and not back into the plan, which has no revision of its own. The yolo plan's 92 unticked
boxes after shipping show what happens otherwise.

### A real row in this repository

| Req | AC | Command | Expected | Checked at |
|---|---|---|---|---|
| A Voyager label after the front matter leaves the backlog parser and lint unchanged (DESIGN.md:46-48) | DO-MUXJEOBM19FY AC3, pinned in tests | `node --test tests/voyager-design.test.mjs` | exit 0; 5 tests pass | caa498d, 2026-10-09 |

### Negative example: grep proves presence, not truth

- **Heading checks.** This task's own AC1 to AC3 checks are `grep -q '^## <heading>$'` on this file. They exit 0
  for a file holding the three headings and nothing else. Its AC4 adds two fixture suites, which prove the cited
  code still behaves as the design says, but still say nothing about whether the recommendation follows from the
  evidence. That is why AC4 also asks for a reviewer.
- **A check that was true at one revision.** DO-MUXJEOBM19FY's criteria (backlog/archive/do-muxjeobm19fy.md:25, 36,
  50-51, 65, 78, 89, 100) grep `docs/folio/DESIGN.md`. They passed when the task closed at c64aa4a (merged in 58a27e6). 89ef72c then
  renamed the directory to docs/voyager/. Re-run at caa498d, `grep -q '^## Baseline' docs/folio/DESIGN.md` exits 2
  (no such file), while the same grep on docs/voyager/DESIGN.md exits 0. Archived tasks are not linted
  (docs/TEMPLATES.md:27), so nothing noticed. A `done: true` mark without a revision cannot say which tree it was
  true of.
- **A status line that outlived its truth.** The yolo spec's "Nothing here is built yet" (line 3) is still in the
  file after yolo shipped. `grep -q 'Status: design'` would still "verify" it.

### Resolving the `docs-accurate` tension

templates/kinds/docs.md:4-6 asks that "Every command, path, key and file the changed docs name exists and works as
written", with the check hint `test -f <path> && grep -q '<the claim>'`. A spec names commands that do not exist yet
(every `voyager ...` command in DESIGN.md), so the rule cannot apply literally to a design document. Two repository
practices already resolve it by marking what is proposed (observed):

- DESIGN.md:6-8: everything is proposed "unless a paragraph says **verified**". tests/voyager-design.test.mjs:122-125
  checks that every cited Orbit-prefixed path exists. It skips `docs/spikes/` by a hard-coded exception, a
  Voyager-repository path the Delivery table proposes.
- tests/program-spec.test.mjs:1-4: every Orbit path, command, event or field docs/PROGRAM.md cites "must exist on
  the base branch as written, or be named in a design task it cites".

**Proposed resolution.** `docs-accurate` covers claims about current behaviour. A command, path or interface that
the document explicitly labels **proposed** is not a current claim. For that one, the criterion checks the label
and not the existence. No new template field is needed. A proposed one-sentence addition to the docs kind's
"Acceptance criteria" body would say so. The `required` text keeps its meaning, so no open task's tags change.
Proportionality: a 1-point docs change still needs only its claim and a check. A spec with a Verification table is
for work the operator asked to be designed, and a template never forces one.

**Reuse, not a new version or override design.** Voyager already has template versions and overrides
(DESIGN.md:364-368: an integer `version`, `extends: voyager:<category>@<version>`; contracts.schema.json:69-74). Its
`minted-task` category reuses Orbit's kind templates as rules and "adds nothing to the front matter"
(DESIGN.md:44-45, 277-279). Orbit's kind templates are versioned by git revision: a changed `required` list applies
to every open task in the same pull request (docs/TEMPLATES.md:47-50). The traceability columns above need neither
mechanism.

## Recommendation

**Agent decision (2026-10-09, yolo): recommend no Orbit runtime change now. Keep the delivery order: Voyager F1 to
F3 first. Do one small Orbit docs task (M1 to M3 plus the docs-kind sentence), and keep the override deferral.**
Why: nothing of Voyager exists to integrate with. The `program-plan` gap and the `docs-accurate` ambiguity are text
problems with text fixes. No adopter has asked for task-template overrides. Alternatives: a category rename
(churn, no gain, since the subject already disambiguates); an Orbit override engine (no demonstrated need, below); a
traceability lint rule for specs (no Orbit format for specs to lint; see "Repository claim checks" C9); no change at
all (leaves a drafter with a batch-only outline for a program file and a template rule that contradicts every
design document).

Priority, highest first:

1. **Voyager authoring delivery, F1 → F2 → F3** (DESIGN.md:810-812; 2 + 5 + 5 points, Voyager repository, owner
   agent). It needs operator decision 20, the repository's name and location, before F1 can be minted. The design
   calls that a naming choice that blocks nothing in the design itself (DESIGN.md:146, 828-829). It is the only open
   prerequisite, and it is the operator's. F2 should take M2's semantic rule when it
   copies the schema.
2. **Orbit refinement (proposed contract changes), one docs task, about 1 point, owner agent, kind `docs`:**
   - M1, M2 and M3 above;
   - one sentence in templates/kinds/docs.md's body: a claim labelled **proposed** is checked for its label, not its
     existence. This is a template change, so it goes through its own pull request with its tests, per
     docs/TEMPLATES.md:47-50. Proposed wording: "A doc that names a proposed interface marks it **proposed**; the
     docs-accurate criterion checks current claims, and checks that each proposed one is marked so."
   It changes no runtime, schema enum, brief or grant, so it may share a plan with other docs work.
3. **Revision-bound evidence: no new work here.** The folio and yolo examples are cases for the evidence audit that
   docs/research/acceptance-evidence.md proposes (its "Recommendation" item 2, measure m4 "heading-only"). This
   report adds them as cases and nothing else.
4. **F8, Orbit's optional integration** (DESIGN.md:817), stays last. It depends on F3 and F6 and on operator
   decision 22.

**Adopter-specific task overrides: keep the deferral (docs/TEMPLATES.md:58).** The evidence shows no demonstrated
need:

- no open or archived task asks for one beyond T-MUV5TF88XFS5's own deferral (backlog/archive/t-muv5tf88xfs5.md:74-79);
- no config key for templates exists (plugin/lib/config.mjs has none; ops/templates.mjs:15 fixes `TEMPLATE_DIR`);
- the agent memory directories on the one machine inspected (three projects) hold no note about kind templates or
  overrides, though docs/TEMPLATES.md "Suggestions go to memory" is where one would appear.

The deferral should be revisited when an adopting project records such a note, or files a task whose criteria the
six kinds cannot express. The pointer follow-up in docs/research/template-guidance-reuse.md already leaves room by
rendering `TEMPLATE_DIR` from one place.

**Not recommended, not done:** no Voyager implementation, no reader or debate polish, no category rename, no
override engine, no mint (the plan's `mint: none`). Whether to mint item 2, and when to answer decision 20, are the
operator's choices.

## Repository claim checks

Each row pairs a claim with the check that tests it, at caa498d on 2026-10-09 unless noted. The fixture suites
establish current repository behaviour only. They measure nothing about live-model drafting.

| # | Claim | Check | Result | Limitation |
|---|---|---|---|---|
| C1 | No Voyager implementation exists to inspect | `gh repo list <org>`; `gh search repos voyager --owner <org>`; `command -v voyager`; `claude plugin list` | two repositories in the organisation, neither Voyager; search `[]`; not on PATH; not installed | one machine and one organisation; a private repository elsewhere would not show |
| C2 | The design still holds its sections, eight categories, schema shape, cited paths and label survival | `node --test tests/voyager-design.test.mjs` | 5 pass, 0 fail | its plan fixture is parse-only (C4) |
| C3 | docs/PROGRAM.md's claims still match the code | `node --test tests/program-spec.test.mjs` | 7 pass, 0 fail | covers the program spec, not Voyager |
| C4 | A label after the front matter leaves plan-check and program-check verdicts unchanged | scratch probe outside the repository: insert a `program-plan` label into batches/research-reports/PLAN.md, tests/fixtures/project/plans/two-unit/PLAN.md and batches/2026-10-08-1/PROGRAM.md, then compare `checkPlan` and `checkProgram` errors with and without it | both plans pass with 0 errors either way. The program file gives the same 9 errors either way (`missing ledger record`: the probe passed no task records) | the program verdict was not a clean pass, only an unchanged one; M3 would make this a fixture test |
| C5 | `program-plan`'s outline is batch-only and omits required keys | read DESIGN.md:447-449 against docs/BATCH.md:93-121 | outline lacks `plan_version`, `title`, `limits` | text comparison |
| C6 | The schema allows `subject: program`, but no example uses `program-plan` | `grep -o '"category": *"[a-z-]*"' docs/voyager/examples.json \| sort \| uniq -c`; schema line 85 | spec 8, minted-task 1, status-update 1; enum `backlog-task`, `batch-plan`, `program` | |
| C7 | The standalone batch-plan brief is deprecated and programs plan by default | chain/batch_plan_brief.mjs:2; `git log -S` → 5166714 (2026-10-08) | "Deprecated standalone batchPlanBrief command" | newer than the design (3f8cb38) |
| C8 | A check can pass at close and fail later | `grep -q '^## Baseline' docs/folio/DESIGN.md` → exit 2; same on docs/voyager/ → exit 0; `git show 89ef72c --stat` shows the rename | as stated | archived tasks are not linted or re-run, by design |
| C9 | Prose specs and plans have no Orbit check and drift | docs/superpowers/specs/2026-10-06-yolo-mode-design.md:3; `grep -c '^- \[ \]'` → 92, `grep -c '^- \[x\]'` → 0 on the plan; plugin/lib/autonomy.mjs exists | as stated | one pair only; not a rate |
| C10 | The kind templates still load and validate | `node --test tests/templates.test.mjs` | 3 pass, 0 fail | |
| C11 | No demonstrated need for template overrides | grep of open and archived backlog titles, and a full-text grep of backlog/ for "override" (the reviewer's; other hits concern guards, CI, headroom and stubs); plugin/lib/config.mjs for `template`; three project memory directories for kind-template or override notes | none; none; 0 files | one machine's memory; other machines' notes not seen |
| C12 | The repository suite passes with this report | `npm test` | recorded in the pull request | |

**Review.** An independent reviewer subagent checked about 25 citations against the source at caa498d. It also
re-ran the three suites and the scan suite, and rebuilt the C4 probe on its own, with the same result. It judged
that the recommendation follows from the evidence. Its two must-fixes were applied:

- the folio task closed at c64aa4a, not at d6cf471;
- decision 20 is a naming choice that blocks nothing in the design, not "the real blocker".

Its should-fixes were applied as well:

- the worked examples agree that q-conflict-policy is open;
- the schema citation reads 69-74;
- C11 names the full-text grep;
- yolo's shipping is shown by bin/orbit:16;
- DESIGN.md:298 is cited.

## Sources

Repository, at caa498d: docs/voyager/DESIGN.md, docs/voyager/contracts.schema.json, docs/voyager/examples.json,
tests/voyager-design.test.mjs, tests/program-spec.test.mjs, tests/templates.test.mjs, templates/kinds/docs.md,
docs/TEMPLATES.md, docs/BATCH.md, docs/PROGRAM.md, chain/plan-check.mjs, chain/program-check.mjs,
chain/batch_plan_brief.mjs, chain/program_brief.mjs, chain/briefs/PROGRAM.md, ops/templates.mjs,
plugin/lib/config.mjs, plugin/lib/autonomy.mjs, bin/orbit, docs/superpowers/specs/2026-10-06-yolo-mode-design.md,
docs/superpowers/plans/2026-10-06-yolo-mode.md, backlog/archive/do-muxjeobm19fy.md,
backlog/archive/t-muv5tf88xfs5.md, docs/research/template-guidance-reuse.md,
docs/research/task-dispatch-readiness.md, docs/research/acceptance-evidence.md. Commits: eaf7a5e, d6cf471, c64aa4a, 58a27e6, 89ef72c,
3f8cb38, 5166714. External: GitHub repository listing through `gh`, 2026-10-09. No benchmark, case study or emulation
result is used, and no saving or resource constant is transferred.
