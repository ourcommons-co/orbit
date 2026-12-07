---
id: CH-MXDBPY27VLS4
title: Repair EN-MXDA23P61BI7 Session Identity member specs for pre-drain Socrates findings
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: backlog/{en-mx5g8fbik237,en-mx5g8h29icer,en-mx5g8g4byirc,en-mx5g8hrrbmbk}.md incorporate all verified pre-drain Socrates spec repairs: EN-MX5G8FBIK237 refreshes bin/orbit:197 and specifies two cross-project bare-name assertions plus recoverable-lock pending reservation semantics; EN-MX5G8H29ICER adds lib/session-native-evidence.mjs (dropping changelog.d/en-mx5g8h29icer.md so effects.writes.length <= 12), sets consequence: high, and specifies receiptless Mirror registration alongside Claude/Codex/Antigravity; EN-MX5G8G4BYIRC depends on EN-MX5G8H29ICER, adds lib/session-native-evidence.mjs and lib/session-names.mjs to writes, refreshes dispatch_headless.mjs lines, and preserves launch-agent.sh's 35s no-ID fail-stop; EN-MX5G8HRRBMBK depends on EN-MX5G8G4BYIRC, sets consequence: high, adds lib/router/delegation-guard.mjs (dropping changelog.d/en-mx5g8hrrbmbk.md), refreshes children.mjs:601-607,711-723, and specifies pending SubagentStart reconciliation until SubagentStop/transcript disambiguation; and parsed backlog_cli show/lint checks exit 0."
    check:
      command: node -e 'const {execFileSync}=require("node:child_process");const show=id=>JSON.parse(execFileSync("node",["ops/backlog_cli.mjs","show",id,"--json"],{encoding:"utf8"})).data;const f=show("EN-MX5G8FBIK237"),h=show("EN-MX5G8H29ICER"),g=show("EN-MX5G8G4BYIRC"),c=show("EN-MX5G8HRRBMBK");if(!h.spec.effects.writes.includes("lib/session-native-evidence.mjs")||h.spec.effects.writes.length>12||h.spec.consequence!=="high")process.exit(1);if(!g.depends_on.includes("EN-MX5G8H29ICER")||!g.spec.effects.writes.includes("lib/session-native-evidence.mjs")||!g.spec.effects.writes.includes("lib/session-names.mjs")||g.spec.effects.writes.length>12)process.exit(1);if(!c.depends_on.includes("EN-MX5G8G4BYIRC")||!c.spec.effects.writes.includes("lib/router/delegation-guard.mjs")||c.spec.consequence!=="high"||c.spec.effects.writes.length>12)process.exit(1);if(String(f.summary||f.body||"").includes("bin/orbit:192"))process.exit(1);' && node ops/backlog_cli.mjs lint
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/backlog-cli.test.mjs included; the final PR head ci-ok run supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: docs
spec:
  inputs:
    - kind: path
      ref: backlog/en-mx5g8fbik237.md
    - kind: path
      ref: backlog/en-mx5g8h29icer.md
    - kind: path
      ref: backlog/en-mx5g8g4byirc.md
    - kind: path
      ref: backlog/en-mx5g8hrrbmbk.md
  outputs:
    - kind: path
      ref: backlog/en-mx5g8fbik237.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mx5g8h29icer.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mx5g8g4byirc.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mx5g8hrrbmbk.md
      ac:
        - AC1
  effects:
    writes:
      - backlog/en-mx5g8fbik237.md
      - backlog/en-mx5g8h29icer.md
      - backlog/en-mx5g8g4byirc.md
      - backlog/en-mx5g8hrrbmbk.md
    changes:
      - backlog-schema
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { harness: antigravity, session: c08e3c54-a997-4b77-af51-0c734122e308 }
---

Operator decision (2026-12-08): Mint the Step 3 EN-MXDA23P61BI7 Session Identity spec repair alongside the Router/Drain BF while T-MXAB57HOVOLK finishes AC5. Why: the 3-seat pre-drain critique of EN-MXDA23P61BI7 caught missing lib/session-native-evidence.mjs and lib/session-names.mjs write declarations, a 13-path MAX_WRITE_PATHS overflow on EN-MX5G8H29ICER, High-tier Router consequence mismatches, shared-file ordering gaps, and ambiguous concurrent Claude SubagentStart semantics. Alternatives: drain EN-MXDA23P61BI7 as-is (rejected: workers would fail checkScopeEscape or readNativeSessionEvidence on unmanaged Mirror, non-headless Antigravity, and fresh Claude launches); defer EN-MX5G8H29ICER or split it later mid-drain (rejected: BF-MXD668JI813F depends on EN-MX5G8H29ICER and one fast backlog-only CH PR fixes all four specs in ~35s CI).

Agent decision (2026-12-08, yolo): sequence EN-MX5G8FBIK237 -> EN-MX5G8H29ICER -> EN-MX5G8G4BYIRC -> EN-MX5G8HRRBMBK, keep every member's effects.writes.length <= 12 by relying on ALLOWED_SCOPE_EXTRAS for changelog.d/*.md, and validate with parsed backlog_cli.mjs show --json checks. Why: EN-MX5G8H29ICER lands its lib/session-native-evidence.mjs reader extension first and unblocks BF-MXD668JI813F early, while parsed JSON assertions directly verify frontmatter fields instead of raw substring greps. Alternatives: keep changelog.d/*.md inside EN-MX5G8H29ICER effects.writes (rejected: 13 paths trips MAX_WRITE_PATHS = 12 in checkWellScoped); validate edits with plain grep strings only (rejected: substring greps do not prove parsed frontmatter structure).

## Exact Spec Repairs to Apply
1. **backlog/en-mx5g8fbik237.md (Member 1):**
   - Replace stale `bin/orbit:192` with `bin/orbit:197`.
   - In `AC1` and body, replace `'reject a bare name from another project'` with two explicit project-scope tests: (a) a foreign-only bare name misses, and (b) an identical bare name allocated in two projects resolves strictly to the selected project's native key.
   - Specify recoverable locking (`plugin/lib/state.mjs`) and pending pre-transcript reservation vs verified binding so fresh Claude preallocations / `SessionStart` reserve a spoken name before `<uuid>.jsonl` has a turn, and a losing concurrent reservation against one native key settles deterministically after crash/restart without recycling its published name.
2. **backlog/en-mx5g8h29icer.md (Member 2 — runs right after EN-MX5G8FBIK237, unblocking BF-MXD668JI813F):**
   - Add `lib/session-native-evidence.mjs` to `spec.inputs` and `spec.effects.writes`, and remove `changelog.d/en-mx5g8h29icer.md` from `spec.effects.writes` (still written and permitted via `ALLOWED_SCOPE_EXTRAS` in `lib/task-readiness.mjs:43`) so `effects.writes.length` remains `12` (`<= MAX_WRITE_PATHS`).
   - Set `spec.consequence: high` so Router characterization floors routing to `consequential` for `plugin/hooks/*.mjs`.
   - Specify per-provider hand-started `orbit session register` verification: Claude transcript store, Codex rollout store, receiptless Mirror native conversation store (extending `readNativeSessionEvidence` so `.orbit/mirror/.../record.json` is not required for unmanaged Mirror), and explicit `unsupported-evidence` diagnostic when hand-started Antigravity lacks local stream/run evidence; require `AC1` to test a raw receiptless Mirror conversation.
3. **backlog/en-mx5g8g4byirc.md (Member 3 — sequenced after EN-MX5G8H29ICER):**
   - Set `depends_on: [EN-MX5G8FBIK237, EN-MX5G8H29ICER]`.
   - Add `lib/session-native-evidence.mjs` to `spec.inputs` and add `lib/session-native-evidence.mjs` and `lib/session-names.mjs` to `spec.effects.writes` (`<= 12` paths), covering BATCH Mirror and BATCH Antigravity (`chain/antigravity-agent.mjs`).
   - Refresh `ops/dispatch_headless.mjs:553–565,640–645,697–704,774–800` to `ops/dispatch_headless.mjs:658-677,752,809,970` and explicitly state that `chain/launch-agent.sh:306-311`'s ~35s no-ID fail-stop stays intact.
4. **backlog/en-mx5g8hrrbmbk.md (Member 4 — sequenced after EN-MX5G8G4BYIRC):**
   - Set `depends_on: [EN-MX5G8FBIK237, EN-MX5G8G4BYIRC]` and `spec.consequence: high`.
   - Add `lib/router/delegation-guard.mjs` to `spec.inputs` and `spec.effects.writes` (removing `changelog.d/en-mx5g8hrrbmbk.md` from `writes`, covered by `ALLOWED_SCOPE_EXTRAS`).
   - Refresh `lib/router/children.mjs:591–602` to `lib/router/children.mjs:601-607,711-723` and replace `tests/ops-tooling-agent-holds.test.mjs:464` with `lib/session-native-evidence.mjs`.
   - Specify in `AC1` and body that because Claude's `SubagentStart` payload lacks prompt and `agent_transcript_path` (`lib/router/children.mjs:713-715,726`), two concurrent same-type Claude `SubagentStart` events remain pending/unreconciled at start (never assigning one sibling's name or receipt to the other) until `SubagentStop` or transcript lineage disambiguates them.
