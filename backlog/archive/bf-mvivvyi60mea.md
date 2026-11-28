---
id: BF-MVIVVYI60MEA
title: MCP get rejects RFC entry codes with dotted or appendix sections
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The MCP `get` tool accepts exactly the entry codes `lint` accepts, through one shared pattern (`CODE_PATTERN` in ops/design_map.mjs) rather than a second copy: `get` on RFC8446-4.6.1-POST_HANDSHAKE_AUTH and RFC8446-A.1-RECORD_PADDING returns each entry's bytes, and a malformed code is still refused. A test in tests/design-map-mcp.test.mjs covers a dotted and an appendix RFC code, red before the fix."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while implementing NF-MV8S578P1Q6G (2026-10-22). `lint` (ops/design_map.mjs) accepts an RFC entry code whose
chapter is a dotted or appendix section, `RFC8446-4.6.1-<SLUG>` or `RFC8446-A.1-<SLUG>`, as the RFC intake
(ops/design_map_rfc.mjs) writes them: 2,077 such entries are in the live map. The MCP adapter's `get`
(ops/design_map_mcp.mjs) checked the code against an older copy of the pattern, `<BOOK>-<NN>[A]-<SLUG>` or
`<BOOK>-S<NN>-<SLUG>`, so it answered "Invalid entry code" for every RFC entry whose section had a dot or a letter,
while `search` returned those codes. An agent that searched, then asked for the entry, got nothing.

The fix exports the pattern from ops/design_map.mjs and has `get` use it, so the two cannot drift again.
