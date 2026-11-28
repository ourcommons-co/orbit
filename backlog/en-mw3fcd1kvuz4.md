---
id: EN-MW3FCD1KVUZ4
title: Keep program records readable for Einstein and add drain records to its run evidence
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/program-records.test.mjs reads a fixture retired program through the code the readers use (`runsDir` and `readLog` from chain/run.mjs, the program log and `program.json`) and asserts its unit costs, cycle timestamps and `unit-end` rows come back, whether or not the program can still be started. It pins that retirement removes no reader these records rely on."
    check:
      command: "node --test tests/program-records.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Einstein's brief (ops/einstein_brief.mjs, Authority) names the run evidence an investigator can read: `<state>/chain/<run>/log.jsonl` and `<state>/programs/<id>/log.jsonl` for the program history, and `<state>/drain/<id>/report.json`, `attempts.jsonl` and `<state>/dispatch/<run>/evidence.json` for drains. tests/einstein-brief.test.mjs asserts those paths in the built brief."
    check:
      command: "node --test tests/einstein-brief.test.mjs && grep -q 'evidence.json' ops/einstein_brief.mjs && grep -q 'report.json' ops/einstein_brief.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/EINSTEIN.md names both record families and says program records stay as history. docs/research/einstein-method.md's R1 evidence row is unchanged; a new row or note adds drain evidence."
    check:
      command: "grep -q 'evidence.json' docs/EINSTEIN.md && grep -q 'report.json' docs/EINSTEIN.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1acf6-6be7-7a02-a117-8312e5f32d0f, usage: { input: 81875, cache_read: 580480, output: 5682 }, context_pct: 28.6 }
---

Einstein reads run actuals: docs/research/einstein-method.md's R1 goes through `runsDir()` and `readLog` over `<state>/chain/`. Retiring programs must not cost that history, and a drain's runs live elsewhere (`<state>/dispatch/<run>/evidence.json`, `<state>/drain/<id>/`), so with new work moving to drains Einstein would stop seeing fresh evidence unless it is told where it is.

Operator decision (2026-11-05): programs retire now, without the matched comparison, waiving the two retirement-bar events that have not happened in a real drain (a member blocked on an out-of-scope dependency, and a fold-in).
Operator decision (2026-11-04): keep spend and time logs, along with reports and metrics, to inform Einstein, ongoing learning and meta-harness work.

Tests that prove it: tests/program-records.test.mjs (new, over a fixture program and run folder) and tests/einstein-brief.test.mjs.

Agent decision (2026-11-06, yolo): Pin existing historical readers with isolated fixtures and add evidence pointers without changing runtime readers. Why: the readers already preserve the required records independently of startup. Alternatives: add a new history reader (rejected: duplicates an existing contract); migrate old records into drain storage (rejected: unnecessary format and retention risk).
