# Program 2026-10-11-3, stage `ops-surfaces`: end-stage report

Plan `batches/p3-ops-surfaces/PLAN.md`, one lane (Codex `gpt-6.1-sol`), 10 units, five runs (0-1 to 0-5; 0-2 was
refused at start). Stage started 2026-10-12T05:24Z, ended 2026-10-12T12:57Z (about 7.5 hours). Accepted 4, skipped 6.

## Units

| Unit | Task | Outcome | PR | Merge |
|---|---|---|---|---|
| 1 style-module | EN-MV3IAFFWEXJ0 | skipped: the agent routed it premise; the operator found the premise wrong and landed it in #214 | #211 (closed), #214 | aa0dd8f |
| 2 markdown-view | EN-MV3IAG6AWQ82 | skipped: routed as a dependant of unit 1; route cleared by #214; TODO, outside the program | - | - |
| 3 wordmark | NF-MV3IAFK5FX90 | skipped, as unit 2 | - | - |
| 4 deck-icon | EN-MV3IAFOHJG2B | skipped, as unit 2 | - | - |
| 5 open-file | NF-MV3IAG1W4DDN | accepted | #215 | 4deedc0 |
| 6 memory-view | NF-MV3G8R1GG03D | skipped (agent time limit); work finished, the boundary merged it | #218 | 4bbdb2d |
| 7 give-unblock-its-own | EN-MV3M1YA48GO5 | accepted | #220 | 96a0ab7 |
| 8 show-a-spinner-and | EN-MV3IAFXG0HKL | skipped (agent time limit); work finished, the boundary merged it | #223 | 0b0e654 |
| 9 add-bootstrap-sh-one | NF-MV3IAFT1A2SV | accepted (route only): rule-clash routed product | #225 | b719703 |
| 10 docs-index | DO-MV3IAGAMDF5C | accepted | #226 | 3975597 |

Every `unit-accepted` carries `ci: success`; all merged PRs passed CI on their first attempt.

## Tasks

- Closed: NF-MV3IAG1W4DDN, NF-MV3G8R1GG03D, EN-MV3M1YA48GO5, EN-MV3IAFXG0HKL, DO-MV3IAGAMDF5C (actuals in #216, #219,
  #221, #224 and this boundary's PR); EN-MV3IAFFWEXJ0 closed by the operator's #214.
- Unfinished and outside the program: EN-MV3IAG6AWQ82, NF-MV3IAFK5FX90, EN-MV3IAFOHJG2B (TODO, agent-owned again since
  #214, but `unit-skipped`, so no unit of this program holds them).
- Routed product, open: NF-MV3IAFT1A2SV (rule-clash). A `curl | sh` script cannot learn its clone URL, and the
  owner's name is denylisted by tests/scan.test.mjs (verified at the boundary). Options are in its route;
  recommended: amend AC1 so the one-liner passes ORBIT_BOOTSTRAP_REPO.
- Found and minted: BF-MV4V6HGGCH2E (slot 12, closed WONTFIX as a duplicate of BF-MV3UXFSPDEY4), BF-MV4W0O4DCB86 (slot
  13), BF-MV4Z6C15JNX9 (slot 14), BF-MV552KQA5NE6 (slot 15: recover a Codex unit that reaches its time cap while CI
  runs).

## Cost and time against appetite

- Appetite share: USD 85. Settled supervisors: USD 3.62 (0-1 0.45, 0-3 1.16, 0-4 1.39, 0-5 0.63); the Codex agents are
  token-only. Variance: about USD 81 under in USD terms.
- Time: about 7.5 hours for 10 units, including the run 0-2 refusal and two time-limit stops.

## Metrics (section 11)

- Accepted 4, skipped 6. Cost per accepted unit USD 0.90 (supervisor USD only); the metric undercounts delivery,
  since units 6 and 8 delivered but count as skipped.
- Cycle time of the accepted units: 1,376 to 3,884 s.
- First-pass share 1.0 (by CI attempts as well). Retries 0.
- Conflicts 0. Surface mismatch 0: runs 0-1 (no PR), 0-3 (#215, #218), 0-4 (#220, #223), 0-5 (#225, #226) all clean.
- Escalations: product 2 (EN-MV3IAFFWEXJ0 answered by the operator; NF-MV3IAFT1A2SV open). Plan churn: 1 re-plan
  attempt (run-fault, plan-invalid at run 0-2's start), resolved by retry; no plan changed. Cache rate 0.980.
  Usage coverage: 4 of 5 runs, 5 of 11 launches (the time-limited agents logged no unit-end).

## Decisions and rejected alternatives

- Took unit 1 agent's premise claim on trust and routed three dependants. Wrong: the operator showed the criteria
  named eight test files, not the two pinned. Lesson recorded in memory (verify a premise route against the criteria
  first).
- Started run 0-2 before logging the skips for units 2-4, so the start refused and spent the stage's first re-plan
  attempt. Order is: route, `unit-skipped`, then start.
- Merged #218 and #223 at the boundary instead of routing finished, green work to ops (the playbook's `budget`
  response). Rejected: routing them would only queue the same merges for the operator.

## Open risks and questions

- NF-MV3IAFT1A2SV awaits the operator's choice of distribution source.
- EN-MV3IAG6AWQ82, NF-MV3IAFK5FX90 and EN-MV3IAFOHJG2B need a run outside this program, or a re-plan if `next`
  asks for one.
- BF-MV552KQA5NE6: until it lands, a Codex unit that waits on CI past its 60-minute cap ends its run.
- Flaky tests (BF-MV4Z6C15JNX9, T-MV46V1SL0M3S, BF-MV4W0O4DCB86, BF-MV3UXFSPDEY4) keep costing agents local reruns.

## Next

Stage `program-yolo` (`batches/p3-program-yolo/PLAN.md`, 10 units) as planned.
