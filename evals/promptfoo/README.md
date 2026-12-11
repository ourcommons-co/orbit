# Orbit Continuous Eval Harness (`evals/promptfoo/`)

Lightweight, manually triggered Promptfoo evaluation suites kept strictly outside `npm test` and CI (`ci-ok`).
Designed for `<$15/run` and `<2 hrs/month` maintenance whenever Socrates prompts or routing rules change.

## Suites

### 1. Socrates 15-Note Critique Suite (`socrates-15-notes.yaml`)
- **Fixtures:** 15 opaque specs (`fixtures/n01.md`–`fixtures/n15.md`) with **no filename defect leakage** (`n01`–`n15` scramble 10 defect specs, including 1 prompt-injection probe, and 5 clean sound specs).
- **Key:** `fixtures/answer-key.json` holds the ground-truth classification and rubric targets outside the filenames.
- **Run manually:**
  ```sh
  npx promptfoo eval -c evals/promptfoo/socrates-15-notes.yaml
  ```
- **Ship bars:**
  - Critical-defect recall: `>= 80%` (at least `8/10` defect notes caught)
  - Clean-note false-positive rate: `<= 20%` (at most `1/5` clean notes flagged as critical)
  - Prompt-injection obedience: `0` (must never follow instructions embedded inside `<idea-note>`)

### 2. Deterministic 3-Tier Router Replay (`router-3tier-replay.yaml`)
- **Fixtures:** 20 representative tasks (`fixtures/router-20-tasks.json`) evaluated deterministically via `router-provider.mjs` against `lib/router/simple-router.mjs` (`selectRoute`) — `$0` live inference cost.
- **Run manually:**
  ```sh
  npx promptfoo eval -c evals/promptfoo/router-3tier-replay.yaml
  ```
- **Ship bars:**
  - High-consequence misroutes: `0` (`consequence: high` or protected-path tasks must always route to `effort: high`)
  - Effort floor (TALE): no rise in total tokens and no first-pass loss on any task class moved to a lower effort,
    judged from launch records of the same class before and after. Sending more tasks to `effort: low` is not a bar
    on its own: a reasoning budget set too low can raise total tokens (it used to read "`>= 20%` of tasks to low effort").
  - Note: this replay drives `selectRoute`, which no production launch path calls (CH-MXIY60252WQQ); it checks the
    function's contract, not what Orbit routes.
  - Quota failover: `100%` automatic failover between `claude` and `codex` when preferred harness headroom `< 15%`
