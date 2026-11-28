---
id: NF-MVOFH4FU2X33
title: Add a ? keys and glossary view to Ops and BACKLOG
type: NF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    text: A pure help module consumes docs/GLOSSARY.json, with 28 reviewed unique terms and no placeholder entry. Every real menu action, including conditional NOT LANDED and UPDATE, maps to an entry; section separators and dynamic agent IDs are excluded or resolve to their owning term. operator-docs tests check schema, unique terms and action coverage. ARISTOTLE is explicitly unshipped and receives no action row.
    covers: view-test
    check:
      command: test -f tests/ops-help.test.mjs && node --test tests/ops-help.test.mjs tests/ops-ui.test.mjs tests/ops-backlog.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "'?' opens an ops_fzf view from Ops and BACKLOG titled 'keys & glossary', prompt 'find', half preview, footer '↑↓ move · type to filter · tab keys/glossary · esc back'. KEYS and GLOSSARY are separate lenses; tab switches and applies the current query to the active lens. The active uppercase lens is bold reverse with a dim description. Entry from an Ops action selects its term; BACKLOG defaults to BACKLOG. Esc restores the caller's lens/query/selection."
    check:
      command: test -f tests/ops-help.test.mjs && node --test tests/ops-help.test.mjs tests/ops-ui.test.mjs tests/ops-backlog.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: "KEYS rows use a dim 6-cell group, accent 17-cell key and action; GLOSSARY rows use a bold 21-cell term and short text in #a9b1d6 via shared styling. Preview shows bold accent term, dim 'where: …' and the full text through shared paint/markdown roles. Narrow rows and NO_COLOR remain readable. No raw escape codes or new live probes in the view."
    check:
      command: test -f tests/ops-help.test.mjs && node --test tests/ops-help.test.mjs tests/ops-ui.test.mjs tests/ops-backlog.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    text: The help hint stays in Ops and BACKLOG footers when optional hints are dropped. Below the width needed for '? keys & glossary', use '? help', then '?' rather than overflowing. In the new help view printable '?' remains searchable; no bare-letter action intercepts its filter input. Nonterminal invocation prints readable help without launching fzf.
    check:
      command: test -f tests/ops-help.test.mjs && node --test tests/ops-help.test.mjs tests/ops-ui.test.mjs tests/ops-backlog.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    text: docs/OPS-MENU.md has '## Keys and glossary', documents the invocation and both lenses, and includes the new behaviour tests. Actual key bindings, including BACKLOG's Enter-open then d-dispatch from the full view, agree with the help data.
    covers: docs-updated
    check:
      command: rg -Fq '## Keys and glossary' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC6
    text: The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave local suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell checks.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
kind: ops-view
actuals: { model: gpt-6-astra, harness: codex, session: 01a17661-cd10-7111-b95b-f0b0175448b3, usage: { input: 139259, cache_read: 7645312, output: 38683 } }
---

Make keys and Orbit vocabulary discoverable without leaving the current picker.

Design target: [Ops menu v2 handoff](../design/ops-menu-v2/README.md) and its offline mock. The reviewed decisions in the handoff take precedence over sample values in the mock.

Checks name a new regression file explicitly listed below: create it with the implementation. The file-existence guard deliberately fails until then; it prevents an unchanged existing suite or an unmatched test-name filter from certifying new behaviour. Write assertions through real entry points over isolated fixtures. Run `bin/orbit test affected` after the last change and the listed suites; run ShellCheck on changed sh/bash and `zsh -n` on changed zsh. Register new runtime files in the review coverage map. Full suite evidence comes from final-head CI, not a unit's local `npm test`.

Files: create `ops/help_view.mjs` (pure rows/preview), `ops/help.zsh` (picker), `tests/ops-help.test.mjs`; integrate `ops/ops_menu.zsh`, `ops/backlog.zsh`, `ops/fzf_style.sh` as needed and `tests/operator-docs.test.mjs`. Load the already reviewed `docs/GLOSSARY.json`; do not recopy the draft from Downloads.

Independent of EN-MVOFGMJD9TBA: derive KEYS from current shared bindings/section metadata so it describes the legacy layout if it lands first and the four-section layout afterward. Use semantic locations in the glossary instead of obsolete action numbers. Wire the final menu footer when both tasks have landed; shared-file edits need coordination despite no hard dependency.

Tests: every shipped action key maps to a real term; no hard-coded mock task IDs; per-lens filter/switch; invocation target; escape round-trip; query with '?' and quotes; tiny widths; plain/nonterminal path; no repository writes. The reviewed short copy is concise, not padded to an arbitrary word count.

Agent decision (2026-10-26, yolo): replace placeholder criteria with the kind-required tags, focused future regression checks and explicit documentation coverage, leaving all done marks unset. Why: a task must tell its implementer what evidence will prove the change. Alternatives: retain the draft behaviour tag (rejected: it misses required kind coverage); use only an unchanged existing suite (rejected: it can pass before the feature exists).

Agent decision (2026-10-26, yolo): use a nested execute picker and the already-landed section metadata. Why: fzf retains caller state and current sections remain authoritative. Alternatives: close and reconstruct the caller (rejected: risks losing query and selection); copy the mock’s keys (rejected: they can drift from shipped bindings).
