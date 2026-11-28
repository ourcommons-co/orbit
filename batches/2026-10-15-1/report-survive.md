# Program 2026-10-15-1, stage `survive`: end-stage report

Plan `batches/p5-survive/PLAN.md`, one lane (Codex `gpt-6.1-sol`), 5 units, one run (`2026-10-15-1-survive-0-1`).
Stage started 2026-10-15T04:10Z, its run ended `plan-complete` at 08:09:57Z (about 4.0 hours). All 5 units
accepted; none skipped, superseded or unfinished.

## Units

| Unit | Task | PR | Merge | CI (ci-ok run) | CI attempts |
|---|---|---|---|---|---|
| 1 supervisor-exited-naming | DO-MV5Y9CQNO7TY | #354 | 9882802 | actions run 38681499266 | 1 |
| 2 headless-supervisor-foreground | BF-MV5XYLMUIW82 | #357 | dbafd00 | actions run 38685755867 | 1 |
| 3 headless-boundary-foreground | BF-MV6M3S1L7B6R | #359 | e8a3888 | actions run 38691071112 | 1 |
| 4 stop-drains-dead-lease | BF-MV5XYMOPTC68 | #360 | 2aefd8f | actions run 38698316982 | 1 |
| 5 wake-on-live-run-research | RS-MV5XYQXD91FS (routed, not closed) | #362 | f6e75f8 | actions run 38702164422 | 1 |

Each pull request was read with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup`: MERGED, every check
SUCCESS (`backlog` SKIPPED by its path filter). Every `unit-accepted` carries `ci: success`. Actuals for the four
closed tasks were filled by `backlog_cli done --run 2026-10-15-1-survive-0-1 --unit <n>` and land with this report.

## Tasks

- Closed: DO-MV5Y9CQNO7TY, BF-MV5XYLMUIW82, BF-MV6M3S1L7B6R, BF-MV5XYMOPTC68.
- Routed: RS-MV5XYQXD91FS, class ops (access), by unit 5's agent in #362: AC1 needs the adopting project's
  2026-10-12/13 program and member logs and the boundary output, which are not on this machine. The boundary
  verified the claim: this machine's adopting-project program records hold only program 2026-10-08-1. The code
  analysis, options and a provisional recommendation (keep `wake` as it is) are in
  docs/research/program-wake-live-run.md; the task stays open for the operator's evidence.
- Transferred: none.
- Found during the stage (program mint slots 1-3, minted by the planning session, never admitted mid-program):
  EN-MV91WATQ5OAR (#355; done outside the program by #361), EN-MV934L4P5YYA and EN-MV934L92FOGL (#358, TODO,
  intake for a later program). The units' own found lists were empty. No found-held.
- Found at this boundary (slot 4): the yolo rule-bypass guard refuses the boundary's write of this report into the
  program state dir; see Decisions and Next.

## Cost and time against appetite

- Appetite share: USD 40 (5 of 15 units).
- Settled for the stage: USD 1.57, the run's Claude supervisor. The five Codex agent sessions are token-only
  (subscription): USD 0. This boundary session (lease 1, cap USD 8) is program-level and unsettled at writing.
  Variance: about USD 38 under the share in USD terms (about USD 30 under with the boundary's full cap).
- Time: about 4.0 hours for 5 units; the program's appetite assumed 55 to 65 minutes a unit (4.6 to 5.4 hours),
  so the stage ran about 0.6 to 1.4 hours under.

## Metrics (section 11)

- Cost per accepted unit: USD 0.31 (supervisor USD only).
- Cycle time per unit: 1,583 s, 2,010 s, 2,951 s, 4,190 s, 1,744 s; median 2,010 s (34 min). Unit 4, the only
  runtime code change, was the longest.
- First pass: 5 of 5 units green on the first CI attempt (`ci_attempts` 1 each; the actuals record
  `first_pass: true`).
- Rework: 0 retries, 0 skipped, 0 health episodes.
- Conflicts: 0. Surface mismatch: 0 (surface check for `2026-10-15-1-survive-0-1` read #354, #357, #359, #360,
  #362; every file lies in chain/**, ops/**, docs/**, tests/**, backlog/** or batches/p5-survive/**).
- Escalations: ops 1 (RS-MV5XYQXD91FS, open), plus the boundary's ops route below. Plan churn: 0. Cache rate 0.989.
  Usage coverage: 1 of 1 run, 5 of 5 launches.
- Clean: yes by the events (the run ended `plan-complete`, no throttling, no admission hold, the surface check is
  empty); `stage-end` is not yet logged (see Next).

## Decisions and rejected alternatives

- Accepted unit 5's ops route as made, rather than closing RS-MV5XYQXD91FS as "no change" from code alone (AC1
  requires the incident evidence explicitly) or re-planning a retry (no agent can reach logs that are not on this
  machine). The route's claim was checked against this machine's records before it was accepted.
- The brief's stage-end step writes `report-survive.md` into the program state dir, which lives under the main
  checkout (`<main>/.orbit/programs/2026-10-15-1/`), and `stage-end.report` must name a file inside it
  (chain/program-records.mjs:80). In yolo, Orbit's rule-bypass guard refuses any write in the main checkout
  (plugin/lib/rule-guard.mjs:160), and a guard's refusal means stop. So the boundary landed this report here, in
  the worktree, logged no `stage-end` (that would point at a file that does not exist), minted the fix as found
  work and held the program until the operator finishes the step. Alternatives rejected: writing the file through
  another tool (works around a guard, which the rules forbid); logging `stage-end` with a report path outside the
  state dir (`program report` refuses it at program end, so settlement would fail later instead of now).
- The operator update point stays as planned: hold c5cde4d3-370a-4194-85ea-74d5af2e95d4 (after this stage, task
  T-MV910BJ6GA3F) is not released by the boundary.

## Open risks and questions

- Stage `survive`'s brief changes (foreground waits for headless supervisors and boundaries, BF-MV5XYLMUIW82 and
  BF-MV6M3S1L7B6R) are pinned by tests but are observed only on the first run after the operator's `orbit update`.
- Unit 5's recommendation for the next stages: the review predicate (`needsSession`) must tell a routine queued,
  unmerged pull request from a review that needs judgement; pipelining (NF-MV6MG0V3W85G) and code-side acceptance
  (NF-MV7I001HTHP9) must not mark a queued unit accepted just to avoid a session. This is within their criteria;
  the boundary that accepts those units checks it.
- RS-MV5XYQXD91FS waits on the operator's evidence; if it later recommends changing `wake`, the change touches
  chain/program-runtime.mjs, a surface stage `pipeline` also edits, so it should land between programs.
- Every later stage-end of this program, under yolo, meets the same guard refusal until the minted fix lands.

## Dependencies changed

None. The remaining ten plan tasks (stage `pipeline`: BF-MV6A8E55ZZS4, BF-MV5ILF35PXD3, NF-MV6MG0V3W85G,
BF-MV552KQA5NE6; stage `accept-widen`: NF-MV7I001HTHP9, BF-MV5XYJI7UHQK, EN-MV5XYOVRE0ZZ, EN-MV6CIQAEFI1F,
EN-MV6CIQEYYNCM, BF-MV5XYPV4LOSM) exit 0 from `backlog_cli ready` on f6e75f8.

## Next

1. The operator copies this file to `<main>/.orbit/programs/2026-10-15-1/report-survive.md`, logs
   `orbit chain program log 2026-10-15-1 stage-end --json '{"stage":"survive","units_done":5,"cost_usd":1.567595,"clean":true,"report":"report-survive.md"}'`
   and releases the boundary's hold with `orbit chain program wake 2026-10-15-1 --release <hold id>` (the minted
   task names the id).
2. The operator update point (T-MV910BJ6GA3F): `orbit update`, then release c5cde4d3-370a-4194-85ea-74d5af2e95d4.
3. Stage `pipeline` (`batches/p5-pipeline/PLAN.md`, 4 units, Codex `gpt-6.1-sol`) as planned. Headroom at this
   boundary: Claude 5h 15% (resets 2026-10-15T08:30:00Z), Claude 7d 3% (resets 2026-10-19T18:00:00Z), Codex 7d 1%
   (resets 2026-10-22T06:13:31Z). No exception plan.
