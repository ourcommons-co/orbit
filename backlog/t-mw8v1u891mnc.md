---
id: T-MW8V1U891MNC
title: Turn designMap.sections back on in Orbit's own config once installed copies know it
type: CH
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-09
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Orbit's own .orbit/config.json sets `designMap.sections: true` again, and the installed copy's `validate` from plugin/lib/config.mjs returns no faults for it, so `orbit update` passes its project, auto-mode and adopters steps. Run this only after the operator's installed copy contains #1206."
    check: { command: "grep -q '\"sections\": true' .orbit/config.json && node --input-type=module -e \"import { validate } from '$HOME/orbit/plugin/lib/config.mjs'; import { readFileSync } from 'node:fs'; const f = validate(JSON.parse(readFileSync('.orbit/config.json','utf8'))); if (f.length) { console.error(f.join('; ')); process.exit(1); }\"", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run, named in the pull request body, is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 44.82207, session: d55ae3f3-5c2a-40fa-8a84-eacb283fad40, usage: { input: 711, cache_creation: 2672597, cache_read: 96980948, output: 202113 }, context_pct: 51.4 }
---

T-MW8FZ44KMNUQ (#1206) added `designMap.sections` and turned it on in Orbit's own .orbit/config.json in the same
change. The operator's installed copy (2026.11.08-3) predates #1206. Ordinary commands only warn about the unknown key,
but `orbit update`'s project check fails on it. On 2026-11-09 that failed the project, auto-mode and adopters steps
and rolled the update back. That broke the repository rule that a config change must keep working with the project's
current installed copy (AGENTS.md, "Making a change").

T-MW8V1U891MNC's own pull request took the key back out. Put it back once a version containing #1206 is installed,
which is what the blocked reason records. Sections only take effect then anyway, because the design-map MCP server
runs from the installed copy.

Agent decision (2026-11-09, yolo): take `designMap.sections` out of Orbit's own config now and restore it under this task, instead of making older installed copies tolerate unknown keys. Why: older copies cannot be changed retroactively, and the rule says a project's config must work with its current installed copy. Alternatives: wait for the next version (rejected: every `orbit update` fails until then, and one already rolled back); have adoption warn on unknown keys (rejected: helps only future versions, not the installed one).

Done 2026-11-09: the operator's installed copy moved to 2026.11.09-1 (a2e6903b), which contains #1206 and passed its health check. The key is back in .orbit/config.json, and the installed copy's validate returns no faults for it. The live map now holds 228 books in 6,201 sections (T-MW8L6653XDR1).
