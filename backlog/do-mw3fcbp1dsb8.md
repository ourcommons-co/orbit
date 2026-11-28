---
id: DO-MW3FCBP1DSB8
title: Mark docs/PROGRAM.md retired and triage the open tasks that assume programs
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PROGRAM.md opens with a retirement notice linking docs/research/drain-vs-program.md and docs/DRAIN.md, saying existing records stay readable and the commands still run. docs/DRAIN.md no longer says programs stay available during a trial or that T-MW1M7LVN3VRQ will decide, and it says a load refusal comes at memory pressure `warn` or above, as `checkLoad` does (ops/load.mjs), not at `critical`. docs/AGENT-REFERENCE.md's request table points new work at the drain."
    check:
      command: "grep -q 'drain-vs-program' docs/PROGRAM.md && grep -qi 'retired' docs/PROGRAM.md && ! grep -q 'stay available while the drain' docs/DRAIN.md && ! grep -q 'memory pressure at critical refuses' docs/DRAIN.md && grep -q 'orbit drain' docs/AGENT-REFERENCE.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Each open task that assumes programs carries one dated line saying what retirement means for it (keep as written, re-point, or close with a reason): BF-MW22ND8Y5YV2, EN-MW1D2UF82KQW, EN-MW1GTUWDR4DW, EN-MW1S8FDF8MPS, RS-MW1GTSV1HZL1, T-MVZTP6F5SCN1, T-MW1G3UHXXI25, T-MW1RBLR9J0B1, T-MW1RBNBKCUO5, T-MW1RBNLJY6CI, T-MW22UHHKUJFM, T-MW2BQAE134OL. The list came from a grep of open task files for `next program`, `programEnded`, `PROGRAMS`, `docs/PROGRAM.md`, `chain/program`, `program-runtime` and `limits.lanes` on 2026-11-05; rerun it for tasks minted since. T-MW0M9CJ9YSMX and EN-MW1E5UMS3FSL have their own follow-ups, so skip them."
    check:
      command: "for f in bf-mw22nd8y5yv2 en-mw1d2uf82kqw en-mw1gtuwdr4dw en-mw1s8fdf8mps rs-mw1gtsv1hzl1 t-mvztp6f5scn1 t-mw1g3uhxxi25 t-mw1rblr9j0b1 t-mw1rbnbkcuo5 t-mw1rbnljy6ci t-mw22uhhkujfm t-mw2bqae134ol; do g=backlog/$f.md; [ -f \"$g\" ] || g=backlog/archive/$f.md; grep -q 'drain-vs-program' \"$g\" || exit 1; done"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1acf4-b58c-7171-bb10-60e9c4385c89, usage: { input: 83611, cache_read: 592000, output: 4453 }, context_pct: 31.7 }
---

Programs retire (docs/research/drain-vs-program.md, Decision), so the docs that describe them and the open tasks that assume them must say so. Docs and task lines only; EN-MW3FCB8KN4CU changes the menu.

Operator decision (2026-11-05): programs retire now, without the matched comparison, waiving the two retirement-bar events that have not happened in a real drain (a member blocked on an out-of-scope dependency, and a fold-in).

Each task line cites docs/research/drain-vs-program.md, which is what AC2's check looks for. Do not change the program grant's or the standing grant's terms: BATCH and existing records still rely on them.

Tests that prove it: the greps above, and tests/operator-docs.test.mjs if it pins docs/PROGRAM.md.

Agent decision (2026-11-06, yolo): retain compatibility bugfixes and shared BATCH work, re-point mint quality and plan-authoring guidance to active drain/BATCH paths, and keep the three retirement follow-ups as written. Why: retirement leaves commands runnable and records readable. Alternatives: close every program-related task (rejected: loses live-command fixes and shared work); keep all tasks unchanged (rejected: leaves new work aimed at retired program planning).

Retirement scan (2026-11-06): reran the AC2 patterns over open backlog files; besides the twelve listed tasks and this task, the matches are the three retirement follow-ups EN-MW3FCB8KN4CU, EN-MW3FCC6X1U3C and EN-MW3FCCLJ9KX4 (triaged here), and the two explicitly excluded tasks T-MW0M9CJ9YSMX and EN-MW1E5UMS3FSL. DONE tasks were excluded.

Design map: not applicable (documenting the recorded operator decision, no new design rationale).
