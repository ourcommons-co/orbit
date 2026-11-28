---
id: T-MUV6RM3U8A0T
title: Consolidate the operator journey and recovery instructions
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: README links directly to a concise daily-use section at the front of docs/OPS-MENU.md covering every
      current menu row and the wt/task equivalents, with clear distinctions between inspect, launch and
      cleanup actions. It explains BACKLOG lens keys, WORKTREES c/n, BATCH status, MERGE QUEUE, MEMORY and NOT
      LANDED, plus tab-state limits. Human review can follow the path without first reading implementation
      tables.
    check:
      command: node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC2
    text: The recovery section maps install report statuses and each plugin guard/notice family to a safe
      diagnostic and a concrete next step, links docs/MEMORY.md and AGENTS.md where their rules govern
      recovery, and distinguishes project PULL from Orbit update. It does not advise guard overrides or
      destructive resets as routine recovery. Add tests/operator-docs.test.mjs to check local links/anchors
      and the documented read-only diagnostic commands against fixture projects.
    check:
      command: node --test tests/operator-docs.test.mjs tests/hooks.test.mjs tests/install.test.mjs
        tests/installed-copy.test.mjs
      expected_exit: 0
  - id: AC3
    text: Remove obsolete project-specific examples, nonexistent standing-grant links and fixed backlog/base paths
      where configuration controls them. Preserve the config/adapter/run-log contracts and relocate rather
      than duplicate technical reference material. Tests/operator-docs.test.mjs checks local Markdown link
      targets, while tests/scan.test.mjs checks that guidance remains generic.
    check:
      command: node --test tests/operator-docs.test.mjs tests/config.test.mjs tests/scan.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: consolidation
Surfaces: README.md, docs/OPS-MENU.md, docs/CONFIG.md, docs/ADAPTER.md, docs/BATCH.md, docs/MEMORY.md; references to bin/orbit, lib/orbit.mjs, install.sh, plugin/hooks/*, wt/task commands and Ops views.

README.md explains installation, adoption and updating, then ends without a daily-work entry point. docs/OPS-MENU.md starts with a large implementation-file table and mixes operator steps, change history and test inventories. Its BATCH section names a project-specific supervisor and a standing-grant link that is absent from this repository; NOT LANDED prose still hardcodes docs/backlog while the config controls backlog.dir. The hook messages contain recovery instructions, but there is no short operator route from a warning to the appropriate read-only diagnosis and next action.

Write one concise daily-work path at the front of the Ops guide and link it from README: open Deck, choose/create work, dispatch, find a waiting agent, inspect batch/merge/memory state, land work and preview cleanup. Move implementation/test inventories later without deleting the reference. Consolidate recovery instructions into a small symptom/diagnosis/next-step section linked from the relevant existing docs. Cover installation report states (including manual Codex notify edits from lib/orbit.mjs), launch-checkout and worktree notices, installed-copy refusals and curated-memory refusals. Preserve the operator-only memory swap and repository landing permissions.

Related: T-MUV5GNL196VU, T-MUV5KYG5H3L3, T-MUV5RY7D8T3N, T-MUV5SC56O328, T-MUV5TF88XFS5, T-MUV5TS985YMO and T-MUV5FVRFPVAZ each own documentation for their pending features. Document only landed behavior; do not write those features in advance. T-MUV6AP7JOOFN owns hook/error changes, so this task reads those messages and reorganizes operator guidance without rewriting guards. No prerequisite is required.
