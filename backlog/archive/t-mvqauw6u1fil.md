---
id: T-MVQAUW6U1FIL
title: Remove the machine-bound embed and rerank commands from Orbit's design-map config
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test (tests/config.test.mjs or tests/design-map-setup.test.mjs) reads this repository's own `.orbit/config.json` and asserts that `designMap.embed` and `designMap.rerank` each carry a `model` and no `command`, and that `preparedProvider` on that config, with a runtime manifest present under a temporary HOME, resolves the embed and rerank providers to the manifest's Python instead of a configured shell command. It fails on the parent commit (both `command` keys name `~/orbit-design-map/.venv-embeddings/bin/python`) and passes with the fix."
    check:
      command: node --test tests/config.test.mjs tests/design-map-setup.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "docs/DESIGN-MAP.md's sentence beginning 'Orbit's own config names' no longer says the embedding and rerank commands are the build folder's virtual-environment Python; it says Orbit's config names only the models, so every machine serves the map through the runtime `orbit design-map setup --install` prepares, and that the build folder `~/orbit-design-map` keeps its own environment for the retrieval evaluations that pin the frozen map."
    check:
      command: "! grep -q 'build folder.s virtual-environment Python' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
---

Prerequisite of NF-MVPWU8SQ5NVB (open choice 2, option C, the plan's default in
docs/superpowers/plans/2026-10-27-design-map-second-machine.md, phase 0).

The bug, reproduced on the operator's second machine on 2026-10-27: `orbit design-map setup --install` ran
clean (venv and runtime manifest under `~/.orbit/design-map/`, both models, both clients registered) and
`setup --check` reported seven ok rows, yet `orbit design-map search --hybrid --rerank ...` on either map and
`orbit design-map embed --dir ~/orbit-project-map-live` both failed with
`embedding command failed: /bin/sh: ~/orbit-design-map/.venv-embeddings/bin/python: No such file or directory`.
Orbit's `.orbit/config.json` sets `designMap.embed.command` and `designMap.rerank.command` to a Python under the
frozen build folder, which exists only on the first machine.

Root cause, confirmed in ops/design_map_provider.mjs `preparedProvider` (line 16 at 4dae5f19): the setup-managed
runtime is substituted only when the configured command is the built-in default; a custom command runs as
written. So the runtime setup prepares is never used while the config names a custom command, on any machine
that lacks that path, and `setup --check` cannot see it because it inspects its own runtime, not the config.

Fix: delete both `command` keys from Orbit's `.orbit/config.json`, keeping `embed.model` and `rerank.model`,
and reword the docs sentence (AC2). The embeddings' `command_hash` then becomes the location-independent
built-in identity (`orbit:sentence-transformers-v1`, ops/design_map_provider.mjs `commandHash`), which
docs/DESIGN-MAP.md names as the precondition for ever committing embeddings; `swap`'s and the brief pointer's
"same model and command" checks pass on both machines.

Operator step after it lands, on the first machine: `orbit update`, then `orbit design-map embed` and
`orbit design-map embed --dir ~/orbit-project-map-live` (the saved `command_hash` changes, so the existing
embeddings read as stale until re-embedded), then `orbit design-map setup --check`. The research evaluations
pinned to the frozen build folder keep their own venv and are untouched. On the second machine the same two
embeds and check prove the fix.

Why not option D (keep the custom command and recreate `~/orbit-design-map/.venv-embeddings` on every
machine): a third clone and a second Python environment per machine, both undocumented, and the embeddings keep
a machine-coupled identity, so committing them stays closed.

Tests that prove it: AC1, next to the config validation tests; the `preparedProvider` assertion is the part a
config-only test cannot cover. Follow templates/kinds/bugfix.md without editing it.

## Cause and fix (2026-10-27)

Red before the fix: `node --test --test-name-pattern="resolves embed and rerank to the prepared runtime"
tests/design-map-setup.test.mjs` failed with `embed runs ~/orbit-design-map/.venv-embeddings/bin/python
ops/design_map_embed.py, not the prepared runtime`. `resolveConfig` (plugin/lib/config.mjs:447) merges the
project's `designMap.embed`/`rerank` over the defaults, and `preparedProvider` (ops/design_map_provider.mjs:16)
substitutes the setup-managed runtime only when the merged command equals the default. Orbit's config named a
custom command, so the merged command never matched and the runtime was never used. The hypothesis held.

Fix: `.orbit/config.json` names `embed.model` and `rerank.model` only (rerank's model, previously implicit, is now
explicit at its default); docs/DESIGN-MAP.md's "Orbit's own config names" sentence says so. Green after it, and
the affected files (batch-briefs, design-map-check-pr, design-map-setup, operator-docs, review-inventory) plus
config.test.mjs pass, 186 of 186. Sibling search: no other tracked file outside historical research notes names
the interpreter path.

The original choice is recorded in the project map (`PHD6400551DA98580181F8-S1-NAME_EMBED_INTERPRETER_IN_CONFIG`):
the custom command was added when the default `python3` lacked the embedding stack, and that entry's own
trade-off names a tracked machine-specific path. The setup-managed runtime, which did not exist then, now provides
the interpreter on every machine, so the decision is superseded rather than contradicted.

Live proof waits for the merge: a dev copy's commands read the main checkout's config, so on each machine after
`orbit update` the operator runs `orbit design-map embed`, `orbit design-map embed --dir ~/orbit-project-map-live`
and `orbit design-map setup --check`. Until that re-embed, hybrid search reports `embedding command changed; run
embed again` once and uses BM25.
