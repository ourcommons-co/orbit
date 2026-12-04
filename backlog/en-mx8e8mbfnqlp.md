---
id: EN-MX8E8MBFNQLP
title: Add orbit yolo status --json, and word the status line and badge to say what yolo grants
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [BF-MX8E6V02BRUD]
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit yolo status --json [dir]` prints one JSON object and exits 0, in each of the three states: `{ \"state\": \"on\", \"since\": <ISO time>, \"reason\": null, \"limits\": \"unrestricted\", \"migrations\": { \"policy\": <none|additive|destructive-staging>, \"enforced\": false } }`; `state: \"off\"` with `since: null`; and `state: \"not-allowed\"` with `reason` saying why (no yolo block, an unreadable config, not a repository) and `migrations.policy: null`. An unstated ceiling gives `policy: \"additive\"`, as the runtime uses (plugin/lib/autonomy.mjs:54). `--json` is not read as the directory argument. The test 'EN-MX8E8MBFNQLP: orbit yolo status --json reports state, limits and migration policy' in tests/yolo.test.mjs drives it through bin/orbit over fixture repositories in all three states."
    check:
      command: "grep -qF 'EN-MX8E8MBFNQLP: orbit yolo status --json reports state, limits and migration policy' tests/yolo.test.mjs && node --test tests/yolo.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The human status line says what is granted without reading as an enforced capability: on is `on since <ISO time> · unrestricted · migration policy: <policy> (not enforced)`, off is `off (allowed here) · migration policy: <policy> (not enforced)`, and not allowed is unchanged. No output of `orbit yolo status` contains `migrations up to`. tests/yolo.test.mjs pins the new lines."
    check:
      command: "! grep -q 'migrations up to' lib/yolo.mjs && grep -qF 'migration policy: ' lib/yolo.mjs && node --test tests/yolo.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Every consumer that parsed the prose status reads the JSON instead: `_ops_yolo_put`, the YOLO pane and `_ops_yolo` (ops/ops_menu.zsh), the CONFIG row (ops/ops_view.sh) and the HOME header (ops/for_you.mjs). None of them matches the prose (`on\\ *`, `off\\ *`, `up to`, `^on since`). The CONFIG row reads `🔥  YOLO · on · unrestricted · migration policy: <policy>` and the HOME header `🔥 YOLO on · unrestricted · migration policy: <policy>`; off and not allowed read as today. The tests 'YOLO is an unnumbered toggle row ...' and 'YOLO toggles ...' (tests/ops-ui.test.mjs) and the HOME header test (tests/ops-home.test.mjs) are updated to feed and assert the JSON form, and a case in each asserts that a changed human line leaves the row and the badge as they were."
    check:
      command: "! grep -q 'migrations up to' ops/ops_view.sh ops/ops_menu.zsh ops/for_you.mjs && ! grep -qF 'on since .*' ops/for_you.mjs && grep -q 'status.*--json' ops/ops_menu.zsh && grep -qF 'migration policy: ' ops/for_you.mjs && node --test tests/ops-ui.test.mjs tests/ops-home.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC4
    done: true
    covers: behaviour-test
    text: "`orbit pm status` shows the migration policy the runtime uses: a yolo block without `migrations` shows `additive` (lib/pm-info.mjs:88 shows `none` today); a stated ceiling shows as stated; a config with no yolo block keeps `none`. No default in plugin/lib/autonomy.mjs, lib/yolo.mjs or plugin/lib/config.mjs changes. The test 'EN-MX8E8MBFNQLP: pm status shows the migration policy the runtime uses' in tests/pm-snapshot.test.mjs proves the three cases."
    check:
      command: "grep -qF 'EN-MX8E8MBFNQLP: pm status shows the migration policy the runtime uses' tests/pm-snapshot.test.mjs && node --test tests/pm-snapshot.test.mjs && git fetch -q origin main && git diff --quiet origin/main...HEAD -- plugin/lib/autonomy.mjs plugin/lib/config.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md (the Switch yolo mode row near line 93, \"The YOLO row\" near 456, and the HOME header sample near 1081) shows the new row and badge; docs/CONFIG.md's `yolo` rows and the `orbit yolo` help in lib/operator-help.mjs name `orbit yolo status --json` and its fields; none of them still says `migrations up to`."
    check:
      command: "! grep -q 'migrations up to' docs/OPS-MENU.md docs/CONFIG.md lib/operator-help.mjs && grep -q 'yolo status --json' docs/CONFIG.md && grep -qE 'orbit yolo .*status.*--json' lib/operator-help.mjs && grep -q 'migration policy: ' docs/OPS-MENU.md && node --test tests/operator-help.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC6
    done: true
    text: "changelog.d/en-mx8e8mbfnqlp.md has one bullet: after the next `orbit update`, `orbit yolo status` and the Ops YOLO row and badge say `unrestricted · migration policy: <policy>` instead of `migrations up to <ceiling>`; a script that parsed the old line should read `orbit yolo status --json`, which is the stable form."
    check:
      command: "test -f changelog.d/en-mx8e8mbfnqlp.md && grep -q 'yolo status --json' changelog.d/en-mx8e8mbfnqlp.md"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/yolo.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: lib/pm-info.mjs }
    - { kind: path, ref: ops/ops_view.sh }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/for_you.mjs }
  outputs:
    - { kind: interface, ref: "orbit yolo status --json: { state, since, reason, limits, migrations: { policy, enforced } }", ac: [AC1] }
    - { kind: interface, ref: "orbit yolo status human line: unrestricted · migration policy: <policy> (not enforced)", ac: [AC2] }
    - { kind: interface, ref: "Ops YOLO row, pane and HOME badge read the JSON status", ac: [AC3] }
    - { kind: interface, ref: "orbit pm status migration policy matches the runtime default", ac: [AC4] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC5] }
    - { kind: doc, ref: changelog.d/en-mx8e8mbfnqlp.md, ac: [AC6] }
  effects:
    writes: ["lib/yolo.mjs", "lib/pm-info.mjs", "ops/ops_view.sh", "ops/ops_menu.zsh", "ops/for_you.mjs", "lib/operator-help.mjs", "docs/OPS-MENU.md", "docs/CONFIG.md", "tests/yolo.test.mjs", "tests/ops-ui.test.mjs", "tests/ops-home.test.mjs", "tests/pm-snapshot.test.mjs", "tests/operator-help.test.mjs", "changelog.d/en-mx8e8mbfnqlp.md", "backlog/en-mx8e8mbfnqlp.md"]
    changes: [cli-surface, ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a24057-ae0b-7442-b91f-3a45e916b617, usage: { input: 113704, cache_read: 5978368, output: 21123 }, context_pct: 28.5 }
---

The badge says "migrations up to none" on a repository with no database, and nothing else about what yolo grants.
`orbit yolo status` prints one of four lines from a template (lib/yolo.mjs:71-78): `not allowed (<reason>)`,
`not allowed (no yolo block in .orbit/config.json)`, `on since <time> (migrations up to <ceiling>)` and
`off (allowed here; migrations up to <ceiling>)`. Orbit's own config is `"yolo": { "migrations": "none" }`, so its
badge reads "migrations up to none". The ceiling is a sentence in the yolo rules that the agent is told
(plugin/lib/autonomy.mjs, rule 6); nothing checks it, so "up to" reads as a capability that is not there. Yolo also
leaves every harness unrestricted in what its process may touch, which the line does not say.

The prose is also an interface. Four runtime files parse it: ops/ops_view.sh:244-251 (the CONFIG row cuts the
ceiling out with `${yolo##*up to }`), ops/ops_menu.zsh:131-142 and :700-721 (the pane and the toggle match `on\ *`
and `off\ *`), and ops/for_you.mjs:385 and :906-918 (the HOME header matches
`^on since .*\(migrations up to ([^)]*)\)$`). Tests pin the wording: tests/yolo.test.mjs (around lines 44-58 and
127-158), tests/ops-ui.test.mjs (around 3484-3523) and tests/ops-home.test.mjs (around 299-327). So the wording
cannot change without a structured form first.

A second mismatch: `lib/pm-info.mjs:88` shows `yoloMigrations: project.yolo?.migrations ?? 'none'`, while the runtime
uses `additive` when a yolo block names no ceiling (plugin/lib/autonomy.mjs:54, lib/yolo.mjs:76). `orbit pm status`
therefore shows a stricter policy than the agents are given.

## What to build

1. `orbit yolo status --json [dir]`: one JSON object, `{ state, since, reason, limits, migrations: { policy,
   enforced } }`. `limits` is `unrestricted` today, the only value; it is there so a later `workspace` value has a
   field to fill without another format change. `enforced` is `false` today. The CLI parses `--json` as a flag; today
   `const [cmd, dir = process.cwd()] = process.argv.slice(2)` would take it as the directory.
2. The human line and both Ops surfaces reworded as the criteria say. For Orbit today the HOME badge reads
   `🔥 YOLO on · unrestricted · migration policy: none`. "Policy" is on purpose: until the ceiling is checked, the
   badge must not read as a capability that is enforced (a point the Socrates review of the plan made).
3. Every consumer reads the JSON. `_ops_yolo_put` can write the JSON to the cache (as `yolo.row` or a new file the
   cache list in ops/ops_menu.zsh:317 names); ops/ops_view.sh is POSIX sh, so read its fields there with a small node
   call or have `_ops_yolo_put` render the row from the JSON. Either is fine as long as no consumer matches the human
   line, so the wording can change again without breaking them.
4. `lib/pm-info.mjs` shows `additive` for a block without `migrations`, the default the runtime already uses. No
   default changes anywhere.
5. Docs, help and the tests above updated; a changelog fragment, since anyone scripting `orbit yolo status` sees new
   wording, and the JSON form is the opt-out.

## Decisions

Operator decision (2026-12-04): fix both: the same limits on what an agent may touch in every harness, enforced by Orbit, and the same prompt behaviour in every harness. Why: the operator's answer to the three options offered ("We should fix both 1 & 2"). Alternatives: limits only; prompt behaviour only; neither, fixing just the badge wording and the stale table.

Agent decision (2026-12-04, yolo): the pinned wording is `on since <time> · unrestricted · migration policy: <policy> (not enforced)` for the status line, `🔥  YOLO · on · unrestricted · migration policy: <policy>` for the CONFIG row and `🔥 YOLO on · unrestricted · migration policy: <policy>` for the HOME badge; the operator may adjust it at review, and since every consumer reads the JSON a change is a text edit and its tests. Why: it is the badge the plan proposed after its Socrates review, it names both dimensions yolo has today (limits and powers), and "policy" plus "(not enforced)" on the line keep it from reading as a check. Alternatives: keep `migrations up to <ceiling>` and only add the JSON (rejected: the operator's complaint is the wording itself); drop the ceiling from the badge until it is enforced (rejected: it is the one grant a repository states, and the operator should see it); `migrations: <ceiling> (rules only)` (rejected: longer than the HOME header's right side fits at 100 columns beside the live pulse and clock).

Agent decision (2026-12-04, yolo): `orbit pm status` shows `additive` only for a yolo block without `migrations`, and keeps `none` when there is no yolo block. Why: with no block yolo is not allowed and no agent gets a ceiling, so `none` is true there; the mismatch is only for a block that names no ceiling. Alternatives: `additive` whenever the key is absent (rejected: shows a migration allowance in a repository that does not allow yolo); `null` with no block (rejected: changes the `pm status --json` shape for no gain to the operator).

## What this task does not do

It adds no config key, no limits and no enforcement; `limits` stays `unrestricted` and `enforced` stays `false`. It
does not show one row per harness (that waits for the one permissions table, the plan's parked phase 3). It does not
write the one definition of YOLO in the glossary, CONFIG, the pane prose and operator help: DO-MX8EAF8ZG43Y
(which depends on this one) owns those sentences, so leave the pane's three explanatory lines
(ops/ops_menu.zsh:134-136) as they are.

Related: DO-MX8EAF8ZG43Y, which depends on this one because it edits the same files after this lands; EN-MX8EHPJ8QG94, the
initiative that lists both.


Agent decision (2026-12-04, yolo): retain yolo.row as the JSON cache, derive yolo.fields and yolo.line once for CONFIG and the pane with the shared human renderer. Why: all consumers read structured fields and frame rebuilds stay within the process-start budget. Alternatives: parse JSON in every frame (rejected: exceeds the process-start budget); keep parsing human text (rejected: defeats the stable interface).

Agent decision (2026-12-04, yolo): read the validated raw yolo block in pm-info and prove it through pm orbit-info --json, the existing command exposing these controls. Why: loadProject does not include yolo in its resolved object and pm status exposes a separate snapshot, so changing the fallback alone cannot fix the stated mismatch. Alternatives: add yolo to resolved config (rejected: expands the contract and touches a file the task excludes); add controls to pm status (rejected: broadens its separate snapshot interface).

Agent decision (2026-12-04, yolo): compact HOME's badge before dropping collection timing when the longer header cannot fit. Why: slow and stale collection diagnostics remain visible at the existing width. Alternatives: drop the timing (rejected: hides freshness evidence); widen HOME (rejected: breaks the configured terminal width).
