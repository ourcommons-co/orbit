# Design-map consultation A/B: the pre-launch record

[Documentation index](../README.md) · [Consultation plan](design-map-consultation.md#measurement) ·
[Registered re-test](design-map-test-validity.md#re-test-design) · [Re-test stages 0 to 2](design-map-retest.md) ·
[Verdict script](design-map-consultation-ab/verdict.mjs) · [Outcomes record](design-map-consultation-ab/outcomes.json)

Task RS-MVNHYCNU96A6, 2026-11-03. This is the record of the consultation A/B registered in
[design-map-consultation.md](design-map-consultation.md#measurement) (RS-MVNESDUJSCFY) and extended by
[design-map-test-validity.md](design-map-test-validity.md#re-test-design) (RS-MVNGQRVXFXTJ) into stage 3 of the
re-test. It records the study as it stands before any launch: the amendments made before the first launch, the
preconditions checked on 2026-11-03 with their commands, the cohort, assignment, exposure and outcomes sections in
the shape the launch fills, and the verdict under the decision rule as written. `PRODUCT` and `STUDY` stand for
private locations, as in the re-test report; this report names no product repository.

**In short.** The A/B has not launched, so its verdict is **inconclusive: zero merged units per arm** in both
halves, with no effect claim in either direction. Only the **project-map half** may enrol: the design half stopped
at stage 1 (no headroom) and is removed from the required step for this study. No cohort exists today: no study
folder has been prepared on this machine, no program has run since 2026-10-28, and Orbit's own backlog holds 23
eligible units after exclusions, fewer than the 50 merged units two arms of 25 need and fewer than the registered
`--size 60`. The product repository's programs, where the re-test registers this arm, are the operator's to start.
The follow-on task that enrols the next program and fills this record is T-MW0M9CJ9YSMX. What the period since the
step landed does show, observationally, is use: 242 of 313 merged pull requests carry a `## Design map` record and
agents claim an applied entry from each half in about 70 percent of them, with the design map returning `none found`
four times as often as the project map.

## Registered design

What this report applies, with no change after an outcome:

- **Treatment.** B: the routed consultation step (`lib/design-map-brief.mjs`), the PR-body `## Design map` record and
  its checks; A: no map in the prompt and map reads denied (the study's control, stricter than the pointer-only
  brief the comparison cohort got; that widens the contrast and the report says so). The design-map half is removed
  from B's step for this study, so B's routed domains are empty and the step reads the project map only.
- **Units.** The eligible units of the next program enrolled through `orbit design-map study`, up to 60: agent-owned
  delivery work of kinds bugfix, feature, refactor, hook and ops-view; excluded, with a reason recorded in the roster
  before assignment: work on the map, the study, the brief or the measurement. Ops dispatches stay out.
- **Assignment.** The study's `assign`: adjacent pairs by kind key, points and unit id, the lower SHA-256 of
  `[seed, program, unit id]` to B, frozen in `assignment.json` before the first launch.
- **Exposure proof, per unit.** B: query-log rows under the unit's session, one project query (and one per routed
  design domain, none here). A: no query-log row and no read of a map root in the agent log. A failed check is a
  recorded deviation; analyse as assigned.
- **Outcomes.** Primary: a defect within 14 days of merge (a revert of the merge, a later bugfix task naming the task
  id, or a defect a blinded review confirms). Secondary: review findings per pull request, first-pass CI share, CI
  attempts (the PR body's `## CI attempts` lines), tokens and cost per unit, wall time. Use is reported per half.
- **Decision rule.** The re-test's stage 3 rule, applied per half in its registered order: use (fewer than one in
  five B units applied the half: null, not applicable), harm (B's defect share higher with the one-sided 90 percent
  interval of B minus A above zero, or B's median tokens above 1.15 × A's with no defect gain: remove), benefit
  (B's defect share lower with the one-sided 90 percent interval of A minus B above zero, within cost: keep
  required), otherwise optional with no effect claim; inconclusive under 25 merged units with complete records per
  arm, or an exposure failure in more than one unit in five in either arm. `verdict.mjs` carries these constants in
  `RULE` and applies them in that order; its interval is the one `power.mjs` registered (`retestDelivery`: unpooled
  normal standard error, z = 1.2816).
- **Calendar cap.** 60 days from the first launch; units not merged by then count against completeness. Never
  extend the cohort, replace units or pool a second product to obtain a pass.

## Amendments before launch (2026-11-03)

Each was found by reading the tooling against the registration and is recorded here before any unit launches. None
changes the registered rule after an outcome.

1. **The decision rule.** The ratio rule in design-map-consultation.md 'Measurement' is replaced by the re-test's
   rule above, as RS-MVNGQRVXFXTJ's extension records: the ratio rule says "keep" 26 to 28 percent of the time with
   no effect (*computed*, `power.mjs` `consultation`).
2. **The seed.** This task registered seed 20261025. `orbit design-map study assign` has no seed option: it orders
   each pair by SHA-256 of the source map's split seed (`study.manifest.source.seed`, `ops/design_map_study.mjs`
   `freezeAssignment`), the program and the unit id. The served design map's split seed on 2026-11-03 is 20261014
   (`map.json`); the project map's is also 20261014. The outcomes record names both: `seed.registered` 20261025 and
   `seed.tooling`, filled from the frozen `assignment.json` at launch. The assignment is still deterministic and
   frozen before the first launch; what changes is which seed names it.
3. **No `report` command.** `orbit design-map study` offers `prepare`, `assign`, `enrol`, `teardown`, `verify`,
   `launch` and `review`; it records exposures but computes no outcome. The registered report step is
   [verdict.mjs](design-map-consultation-ab/verdict.mjs), which recounts [outcomes.json](design-map-consultation-ab/outcomes.json)
   and checks that this report's Decision block is that recount.
4. **Cohort size.** `assign --size` must be even and at most the roster's eligible count (`assignUnits` refuses a
   smaller roster), so the registered 60 needs a program of at least 60 eligible units. A smaller program enrols at
   the largest even size its roster allows; the rule's 25 per arm still applies, so a program under 50 eligible
   units is inconclusive by construction, and this report says so before it runs rather than after.
5. **One half.** Only the project map enrols; the design map stopped at stage 1 in
   [design-map-retest.md](design-map-retest.md) (no headroom). B's `## Design map` record keeps its project-map
   lines; its design-domain lines read `not applicable`.
6. **The corpus B reads.** The study's B units consult the study's frozen training snapshot (`study.manifest.training`,
   the map less its held-out entries), not the live map, and both arms are denied the live map roots
   (`denyRoots`). The exposure record carries the snapshot hash.

## Stage 0: preconditions on 2026-11-03

| Precondition | Command or record | Result |
|---|---|---|
| Dependencies landed | `ops/backlog_cli.mjs show <id>` for RS-MV7VMKP250RA, CH-MVNHYCNPWPAX, CH-MVNHYCNRJOTS, EN-MVNHYCNSJOKR, EN-MVNHYCNTKWAA, RS-MVROX0IJ1PPB | All DONE; RS-MV7VMKP250RA closed inconclusive by the operator's sign-off (2026-10-28), its delivery arms never enrolled, so no program clash |
| Half eligible for stage 3 | design-map-retest.md '## Decision' | Project map passed; design map null, no headroom |
| Study tooling with the consultation exposure | `orbit design-map study prepare --exposure consultation --project-dir <map>` (`ops/design_map_study.mjs` `prepareStudy`) | Present; `--project-dir` requires `--exposure consultation` |
| A prepared study | search for `study.json`, `assignment.json`, `exposures.jsonl` outside every repository (the study folder must sit outside the map and every git repository) | None found on this machine |
| An enrolled program | `.orbit/programs/*/study.json` | None; three programs exist (2026-10-08-1, 2026-10-08-2, 2026-10-27-1), the last stopped on 2026-10-28, not enrolled |
| Query log on, with session ids | `.orbit/config.json` `designMap.log`; the log's rows | On; 870 rows, 249 sessions, 2026-10-26 to 2026-11-03; each row carries `session_id`, `tool`, `query`, `top10`, `reranker` |
| Cost actuals per unit | `ops/backlog_cli.mjs actuals`; `unit-end` events in the run log | Present for BATCH and program units and for Ops dispatches with a session record |
| Orbit roster | `ops/backlog_cli.mjs list --json`, agent-owned TODO rows of eligible kinds | 26: 13 bugfix, 8 feature, 4 ops-view, 1 hook, 0 refactor; 7 more DEFERRED |
| Exclusions in that roster | task bodies | 3: BF-MVXIJKLGUCDF (map reranking, map work); T-MVVZKO6P3UYO and T-MVVZKOB7KTH7 (a design-map study's verdict and disposition, measurement work) |
| Product repository | the operator's private manifest beside `STUDY` (verified in the re-test's stage 0) | Not reachable from this session; its programs are the operator's to start |

**Conclusion of stage 0.** The arm can be prepared but not launched from this task: the cohort is the next program,
and none is running. Orbit's own roster (23 eligible after exclusions) cannot reach 25 merged units per arm, so an
Orbit-side run under this rule is inconclusive by construction until the backlog grows; the product repository is
where the re-test registers the arm, and the operator starts its programs.

## Use since the step landed (observational, 2026-10-26 to 2026-11-03)

Not the verdict: this section has no arms. Since the routed step landed, consultation is required for dispatched
work, so the merged pull requests of the period have no "map denied" contrast, and a difference between those that
applied an entry and those that did not would compare kinds of work, not the map. What the period does answer is
the stage-3 **use** question, which has a registered threshold (a half applied by fewer than one in five B units is
not applicable to the work): every merged pull request carries a `## Design map` record, and the query log carries
every search and `get`. Rendered by `node docs/research/design-map-consultation-ab/use.mjs` from the committed
[use.json](design-map-consultation-ab/use.json), counted over `gh pr list --state merged` bodies and the log named by
`designMap.log`; the script fails when this block and the record disagree.

<!-- BEGIN USE -->
Merged pull requests 2026-10-26 to 2026-11-03: 313; with a `## Design map` record: 242 (77%); record entirely `not applicable`: 20; at least one `applied` line: 199 (82% of records).

| Half | PRs with an `applied` line | `applied` lines | `not applicable` lines | PRs with `none found` |
|---|---:|---:|---:|---:|
| project map | 166 (69%) | 252 | 32 | 31 |
| design map | 169 (70%) | 316 | 37 | 129 |

| Kind | PRs with a record | Applied a project entry | Applied a design entry |
|---|---:|---:|---:|
| bugfix | 121 | 97 (80%) | 101 (83%) |
| docs | 35 | 10 (29%) | 4 (11%) |
| feature | 30 | 28 (93%) | 28 (93%) |
| hook | 1 | 1 (100%) | 1 (100%) |
| ops-view | 10 | 6 (60%) | 7 (70%) |
| refactor | 3 | 2 (67%) | 3 (100%) |
| unknown | 42 | 22 (52%) | 25 (60%) |

Query log 2026-10-26 to 2026-11-03: 870 rows in 249 sessions (median 4 per session, max 19); by tool: cli-search 660, get 137, search 73; by half: project 258, design 600, both 12.
<!-- END USE -->

Read with care:

- `applied` is the agent's own claim, which the step's checks confirm as a resolvable code, not as a directive the
  diff reflects; the stage-3 rule needs a blinded judge for that. On these claims both halves sit far above the
  one-in-five threshold on Orbit's own work (69 and 70 percent of records), so the "not applicable" null looks
  unlikely here; the product repository is a different corpus and the A/B still measures use there.
- The two halves differ in what a query finds: 129 records (53 percent) report `none found` for a design-map query
  against 31 for the project map, so the design map's routed domains are often searched and return nothing fitting,
  while the project map's history usually returns something. That matches the re-test's stage 1 result for the
  design half (no headroom) and is one reason this study enrols the project half only.
- Docs work applies entries far less (29 and 11 percent) than bugfix and feature work (80 to 93 percent), which the
  kind routing already treats as optional consultation.
- No merge of the period has had its 14-day defect window close on 2026-11-03, so the primary outcome cannot be read
  for any of these pull requests yet; when it can, the comparison remains observational and confounded by kind.

## Cohort

**Not frozen.** The roster is written before assignment as `{program, units: [{plan, unit, kinds, points}],
excluded: [{plan, unit, reason}]}`; `assign` refuses a roster that lists a unit as both assigned and excluded.
Kind strata are the roster's `kinds` and the frozen rows' kind key; per-kind results are reported, not used to keep
the step for one kind. Recorded now, for the roster the launch writes:

- eligible kinds: bugfix, feature, refactor, hook, ops-view; agent-owned; program units only;
- excluded with a reason: work on the map, the study, the brief or the measurement (on Orbit's roster today the three
  tasks named above);
- size: 60, or the largest even number the roster allows, recorded in `assignment.json` `size`.

## Assignment

**Not frozen.** The procedure the launch runs, in order, from the program's main checkout:

```bash
orbit design-map study prepare --dir <served design map> --out "$STUDY" --expect-hash <map hash> \
  --reviewer <codex|claude> --exposure consultation --project-dir <served project map>
orbit design-map study assign "$STUDY" --program <program id> --roster <roster.json> --size <even n>
orbit design-map study enrol "$STUDY" --program <program id>
orbit design-map study verify "$STUDY"
```

`assignment.json` is written once, read-only, and carries `seed` (the tooling's), `size`, `study_sha256`,
`roster_sha256`, `created_at`, the assigned rows and the exclusions. Its `seed` is copied to `outcomes.json`
`seed.tooling`; the map hash and the snapshot hash are read from `study.json`.

## Exposure

**Not observed.** Per unit the record reads two sources:

- `STUDY/records/exposures.jsonl`: the `launch` record (`arm`, `pair`, `attempt`, `provider`, `model`, the prompt's
  hash and bytes, `consultation: {domains, required_domains, sha256, project}`, `corpus` with the snapshot hash,
  `deny`, `read_isolation`, `mcp`) and the `review` record;
- the query log named by `designMap.log`: rows whose `session_id` is the unit's session, with `tool`, `query` and
  `reranker`.

B passes when at least one project query is logged under its session; A passes when no row is logged under its
session and its agent log shows no read of a map root (a Claude unit's shell is sandboxed too, so such a read is
also a sandbox failure to report). `exposure_ok` in the unit record holds the result; a failure stays in the cohort,
analysed as assigned, and counts toward the one-in-five inconclusive threshold.

## Outcomes

**None.** The unit record's fields, each with its source, are the `unit_record` object in
[outcomes.json](design-map-consultation-ab/outcomes.json): `merged` inside the 60-day cap; `defect` within 14 days
of merge (a revert, a later bugfix task naming the task id, or a confirmed finding of a blinded review on the merged
diff with the `## Design map` section and every entry code removed); `applied` per half (B only: the PR-body record
names an entry as applied and a blinded judge confirms the diff reflects it); `findings`; `ci_attempts` and
`first_pass` from the PR body's `## CI attempts`; `tokens` and `cost_usd` from the unit-end record or the task's
actuals; `wall_minutes`. Project-map and design-map use are reported apart; the design half is not enrolled, so its
column stays at zero.

## Decision

Rendered by `node docs/research/design-map-consultation-ab/verdict.mjs` from the committed outcomes record; the
script fails when this block and the record disagree.

<!-- BEGIN RECOMPUTED -->
Program: none enrolled. Status: not launched. Seed registered: 20261025; seed the tooling used: n/a.

| Arm | Enrolled | Merged | Complete | Defects | Defect share | Exposure failures | Median tokens | Median cost (USD) | Median findings | Median CI attempts | First-pass CI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 0 | 0 | 0 | 0 | n/a | 0 / 0 | n/a | n/a | n/a | n/a | n/a |
| B | 0 | 0 | 0 | 0 | n/a | 0 / 0 | n/a | n/a | n/a | n/a | n/a |

| Half | Applied by B units | Verdict | Why |
|---|---:|---|---|
| project map | 0 / 0 | **inconclusive** | fewer than 25 merged units with complete records in an arm (A 0, B 0) |
| design map | 0 / 0 | **not enrolled** | stopped at stage 1, no headroom (docs/research/design-map-retest.md); removed from the required step before any launch |

Step as B received it: **inconclusive** (fewer than 25 merged units with complete records in an arm (A 0, B 0)). One-sided 90 percent lower bounds: harm (B − A) n/a; benefit (A − B) n/a; B/A median tokens n/a.
<!-- END RECOMPUTED -->

**Verdict under the decision rule, applied as written: inconclusive, both halves; no effect claim.** The step
stays as it is today (the routed consultation step in the brief, with its PR-body record and checks) until the
launched cohort's record replaces this block. What the cohort could detect once it runs (*computed*, `power.mjs`
`retestDelivery`): at 30 merged units per arm the benefit rule keeps the step 11 percent of the time with no
effect, and detects a halving of a 35 percent defect share 62 percent of the time and a one-third cut 40 percent;
a null from that cohort therefore reads "no benefit of that size", not "no benefit".

## Launch

The follow-on task T-MW0M9CJ9YSMX runs the arm: it prepares the study, writes the roster with its exclusions,
freezes the assignment and enrols the next program the operator starts (in the product repository under the
re-test's registration, or an Orbit program of at least 50 eligible units beside it; never both in one program),
then, after the 60-day cap and the 14-day defect window, fills `outcomes.json` one unit per row, re-renders the
block above with `verdict.mjs --markdown`, and records the verdict. A change to `RULE` after a launch is a new
study, not an amendment.

## Repository claim checks

`tests/operator-docs.test.mjs` pairs this report with the code it describes: the seed comes from
`study.manifest.source.seed` and `assign` has no seed option; `assignUnits` refuses a roster smaller than `--size`;
`verdict.mjs` returns required, remove (harm, cost and not applicable), optional and inconclusive on synthetic
records in the registered order, and its committed recount matches this report. `use.mjs` classifies a project-map
code by its `PH<20 hex>-S<n>-` shape and its committed recount matches this report's use block. `tests/scan.test.mjs` keeps the
report free of any project, person or home folder.
