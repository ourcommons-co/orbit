---
id: EN-MV3FHHFWML4D
title: Point every criteria- and test-writing brief at the kind templates
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/templates.mjs exports TEMPLATE_POINTER, one sentence rendered with the absolute TEMPLATE_DIR. On the built-in backlog, the brainstorm brief (backlogWork), the resume brief (ops/stranded_resume.mjs resumeBrief), the program brief's Entry facts (chain/program_brief.mjs), the boundary launch prompt (chain/program-runtime.mjs) and the chain handover (chain/run.mjs renderHandover) each carry it. For one bugfix row, every one of those paths names the same TEMPLATE_DIR, which exists and lists KINDS (the research's T1 and T2)."
    check:
      command: "node --test tests/templates.test.mjs tests/brainstorm-brief.test.mjs tests/program-brief.test.mjs tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Nothing changes where it must not: the dispatch brief for a bugfix row is byte-for-byte today's (T3); for a fixture project on its own backlog CLI, the handover, program brief, boundary prompt, resume brief and brainstorm brief are byte-for-byte today's (T4); a brainstorm without a backlog worktree is unchanged (T5); a brainstormBrief adapter receives the pointer inside ctx.defaultBrief (T6, a new fixture)."
    check:
      command: "node --test tests/backlog-cli.test.mjs tests/brainstorm-brief.test.mjs tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "chain/briefs/AGENT.md step 5, chain/briefs/BACKLOG-UNIT.md step 3 and chain/briefs/PROGRAM.md 'Found work' each carry one fixed sentence deferring to the kind template the handover, Entry facts or launch prompt names, and docs/TEMPLATES.md lists every path that now points at the templates. The comment at chain/program_brief.mjs:2 about the boundary sharing that brief is corrected."
    check:
      command: "grep -qi 'kind template' chain/briefs/AGENT.md && grep -qi 'kind template' chain/briefs/BACKLOG-UNIT.md && grep -qi 'kind template' chain/briefs/PROGRAM.md && grep -q 'TEMPLATE_POINTER' docs/TEMPLATES.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 8, model: gpt-6.1-sol, pr: 188, cycle_minutes: 45, ci_attempts: 1, first_pass: true }
---

Only dispatch (ops/task_brief.mjs) and MINT (ops/backlog_mint_brief.mjs) show an agent the kind templates. Seven
other paths that write a task's criteria or tests (brainstorm, resume, the chain handover for units and found work,
the program brief, the boundary prompt, the yolo rules) never point at them, so those agents write criteria without
the template's good and bad examples or its test shapes.

The fix is the one docs/research/template-guidance-reuse.md recommends (RS-MUY1I3BGQE9V, section "The follow-up"):
canonical pointers, not a shared renderer, following the YOLO_POINTER pattern (plugin/lib/autonomy.mjs,
tests/yolo-briefs.test.mjs). Read that section and its parity scenarios T1-T7 before starting. Out of scope, as
the report says: the yolo rules, `show` text output, project-level template overrides, template content, and any
lint rule.

It changes briefs the chain engine reads, so a program or batch puts it in a stage of its own, last in its plan
(chain/briefs/PROGRAM.md, BACKLOG-UNIT.md "Traps").

Source: found work 4 of the 2026-10-10 triage brainstorm. Recommended by RS-MUY1I3BGQE9V, never minted.

Agent decision (2026-10-11, yolo): typed EN, not NF. Why: it extends the existing kind-template feature to more
paths rather than adding a capability. Alternatives: NF, as the research's "feature" kind might suggest (kind stays
feature either way).

Agent decision (2026-10-12, yolo): use the canonical sentence only where the existing builtinBacklog detector
identifies Orbit's backlog, and preserve replacing adapters' own prose. Why: custom CLIs need no kind guidance;
brainstorm adapters already receive defaultBrief. Alternatives: embedding sections or a new shared renderer.
The pointer keeps template observations in the idea note for read-only brainstorms, preserving their memory guard.

Agent decision (2026-10-12, yolo): shorten adjacent Found work wording to keep the existing program brief below
its tested 16,000-character limit. Why: the fixed pointer made the fixture brief 16,090 characters; the same
mint-slot, reconciliation, refusal, freeze and cap instructions fit more concisely. Alternatives: raise the
limit (rejected) or omit the pointer (does not meet AC3).

Verification note: the first full suite passed 1,428/1,429; only the repository name/secret scan failed on
untracked diagnostic logs containing local checkout paths. Moving scratch output into ignored .orbit/unit-8/
made the unchanged scan pass 2/2. The second full suite also passed 1,428/1,429; only the launcher guard fixture
in tests/run.test.mjs failed because pgrep returned internal-error exit 3, expected no-match exit 1. It passed
in the preceding full run and twice in isolation. Found task T-MV46V1SL0M3S (program mint slot 7) preserves
this discovery; a final complete suite with test concurrency capped at two avoids broad local fan-out.
