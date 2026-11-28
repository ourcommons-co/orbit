---
id: CH-MVFUHYDFAKQ8
title: Run scan, adopt and propagation once per CI job, not again inside the functional suite
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "On each platform, tests/scan.test.mjs, tests/adopt.test.mjs and tests/propagation.test.mjs each run exactly once per pull request: as the named steps (Ubuntu shard 1 and macOS) and not again in the Ubuntu functional selection or the macOS functional suite, or the other way round, chosen and recorded. A tests/ci-workflow.test.mjs case pins it: the union of named-step files and functional files covers every tests/*.test.mjs exactly once per platform, so no test is dropped. The tests' assertions are unchanged."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-2-ci-levers-0-1, unit: 2, model: gpt-6.1-sol, pr: 478, cycle_minutes: 17, ci_attempts: 1, first_pass: true }
---

Found by the cross-model critique of RS-MVEMUCQO4FEG's gate study (docs/research/gate-reachability.critique-fable.md,
finding 2; verified 2026-10-20). In .github/workflows/test.yml, Ubuntu shard 1 runs `scan for project-specific names
and secrets`, `adopt a scratch repository` and `a change reaches every adopted project` as named steps
(`if: matrix.shard == 1`), and its functional selection from tests/helpers/ci-shard.mjs can include the same files
again (#441's shard 1 CI_SHARD list included tests/scan.test.mjs and tests/propagation.test.mjs). macOS runs the
three as named steps and again inside `tests/*.test.mjs`. That is 21 to 31 s on the job that bounds Ubuntu and up
to 31 s on macOS, for no coverage.

Keep the file glob authoritative (docs/BATCH.md: timing data never exclude a test); the exclusion is the explicit
list of files that already ran as named steps in that job. Order: this and CH-MVFUHYHNNFCR and CH-MVFUHYUBL1CI all
edit the workflow or the shard helper, so run them one after another.

Expected effect, from the critique's arithmetic (an estimate): 21 to 31 s off shard 1, up to 31 s off macOS. On macOS
the larger saving (about 31 s, serial, before the suite) comes from dropping the named steps rather than excluding
the files from the overlapped suite, so measure both there or pick the step drop. The gate study's claim checks that
the shards and macOS run the whole `tests/*.test.mjs` glob (docs/research/gate-reachability.md, Repository claim
checks) will fail once this lands; update them in the same pull request to the new selection. After
it lands, the timing snapshot's shard balance changes for shard 1, which CH-MVFUHYHNNFCR's overhead weighting covers.

## Tests that prove it

- A workflow test: per platform, named steps plus functional files cover the glob exactly once.
- The three files' own tests unchanged.

Agent decision (2026-10-20, yolo): Keep Ubuntu's three named acceptance steps and filter exactly their files from every Ubuntu functional selection; drop macOS's named steps and retain its complete functional glob. Why: Ubuntu keeps separate acceptance failure labels while macOS avoids serial duplicate work and overlaps these files with its suite; the glob still discovers all other files. Alternatives: drop named steps on both platforms (rejected: loses Ubuntu's separate acceptance failure labels); keep named steps and filter functional files on both platforms (rejected: retains macOS's avoidable serial acceptance work).
