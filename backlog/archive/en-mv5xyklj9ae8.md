---
id: EN-MV5XYKLJ9AE8
title: Let the surfaces grammar name a route module with a dynamic segment
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`surface()` and `checkProgram` in chain/program-check.mjs accept a hub `app/api/x/[id]/route.ts` and a module `app/api/x/[id]/**` as canonical surfaces, treat `app/api/x/[id]/**` and `app/api/x/[other]/**` as disjoint lanes, and still refuse `*`, `?`, `{`, `}`, `\\` in a name and the value `**/**`, each with the `not a canonical surface` error. Named cases in tests/program-check.test.mjs: 'a bracketed segment is a literal path', 'bracketed sibling modules are disjoint', 'a root module **/** is refused'."
    check:
      command: node --test tests/program-check.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md's 'Surfaces: grammar, canonical paths, overlap and the check against the merged diff' section lists every character the grammar refuses (today the code refuses `\\ * ? [ ] { }` and control characters while the doc names only `*` and `?`), says a bracketed segment such as `[id]` is a literal directory name as `git ls-files` prints it, shows a parameterised route module in the worked example, and says why `**/**` (the whole repository) is not a surface. chain/briefs/PROGRAM.md's planning rule names the same example so a planner no longer widens to the parent module."
    check:
      command: grep -q '\[id\]' docs/PROGRAM.md && grep -q '\[id\]' chain/briefs/PROGRAM.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/program-brief.test.mjs (brief length) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 6, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 644, cycle_minutes: 21, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found in the adopting project's first large unattended program (71 units, 11 stages, 2026-10-12 and 13).
Its API lives in a file-system router where a route module's directory is a dynamic segment:
`app/api/x/[id]/route.ts` is a real file, and `git ls-files` prints it with the brackets. The planner could not
name it as a surface: `surface(value, root)` at chain/program-check.mjs:47-53 refuses any name matching
`/[\\*?\[\]{}\x00-\x1f\x7f]/` with `not a canonical surface: <value>`, so both the hub `app/api/x/[id]/route.ts`
and the module `app/api/x/[id]/**` are refused, and `**/**` (name `**`) is refused for its `*`. The planner's only
move was to widen each lane to the parent module (`app/api/x/**`), at which point sibling lanes overlapped
(`checkProgram`, chain/program-check.mjs:175, "lanes have overlapping surfaces") and the stage fell back to one
lane.

The code as it is. A surface is a module (`<dir>/**`) or a hub (a literal file); matching is plain text prefix
comparison in `containsSurface` (chain/program-check.mjs:54), with no globbing anywhere, so brackets carry no
glob meaning that the overlap rule would have to decide. The refusal of `[` and `]` is stricter than
docs/PROGRAM.md:428-441 says: the doc names `*` and `?` as the refused glob characters and never mentions
brackets or braces. tests/program-check.test.mjs:79 pins `bin/[a].js` as a refusal, the only bracket case.

Expected: the grammar is decided and documented for parameterised route modules. The recommended decision is
that `[` and `]` are literal characters in a segment (they are in every file-system router that uses them, and
in git), so a bracketed hub or module is canonical, overlap stays text-prefix, and `*`, `?`, `{`, `}` and `\`
stay refused. `**/**` stays refused: the whole repository is not a lane. If the implementer decides otherwise,
the task records why and the doc says what a planner names instead.

Agent decision (2026-10-13, yolo): mint as an enhancement that accepts bracketed segments as literal path text. Why: it keeps the two-kind grammar and the text-prefix overlap rule, and changes one regular expression and its doc. Alternatives: a glob grammar with `[id]` as a pattern (rejected: the overlap rule stops being decidable by text comparison, docs/PROGRAM.md:431); keep the refusal and have planners widen to the parent (rejected: that is the collision this task was minted for).
