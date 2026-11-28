---
id: T-MUV5SC56O328
title: Prefix task ids with their work type
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: >-
      ops/backlog_cli.mjs exports one TYPES table and one id pattern for the whole repository: AR architecture, DB
      data or schema, BF bug fix or remediation, NF new feature (greenfield), EN enhancement to an existing feature,
      CH chore, tooling or CI, DO docs, RS research, decision or spike, and T untyped (every existing id). TASK_ID
      becomes /^[A-Z]{1,3}-[0-9A-Z]{12}$/ and TASK_FILE /^[a-z]{1,3}-[0-9a-z]{12}\.md$/; newId(now, rand, type)
      prefixes the given code (default T). tests/backlog-cli.test.mjs covers each code, the default and that an
      existing T- id still parses.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC2
    text: >-
      A task carries an optional `type` front-matter field holding one of the codes. `new --type <CODE>` mints
      <CODE>-... with the field set; `type <id> <CODE>` changes only the field (the id never changes, so a retyped
      task keeps its old prefix and the field wins). rowOf passes `type` through, defaulting to the id's prefix.
      lint rejects an unknown code and a prefix outside the table. tests/backlog-cli.test.mjs covers all of it.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      Every place that matches a task id accepts the new form. That covers chain/plan-check.mjs, chain/run.mjs,
      chain/backlog_records.mjs (extractTaskIds), ops/agents.zsh (both regexes), ops/stranded_tasks.mjs and
      ops/task_brief.mjs (branchNameFor gives feat/bf-<id>-<slug>). Each imports or mirrors the shared pattern, so
      `git grep -nE 'T-\[0-9A-Z\]\{12\}'` finds nothing outside tests. Existing tests pass, and new cases with a
      BF- id cover plan-check, ready (worktree ids), stranded tasks and the branch name.
    check: { command: npm test, expected_exit: 0 }
  - id: AC4
    text: >-
      MINT asks for the type before it mints, with a picker of the codes and their labels (default T, untyped).
      backlog_mint.mjs takes --type and passes it to create, so the file, branch and brief carry the prefixed id. The
      mint brief (ops/backlog_mint_brief.mjs) tells the minting session to set `type` if the interview shows the
      task is of another kind. tests/ops-backlog.test.mjs covers mint with --type.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC5
    text: >-
      `list` shows the type code as a column, `list --type BF[,NF]` filters on it, and the BACKLOG view shows the
      code on each row plus a per-type count in its header, giving the shape of the open work at a glance. The file
      header of backlog_cli.mjs, docs/CONFIG.md ("The built-in backlog" and the contract's optional `type` row field),
      docs/ADAPTER.md (extractTaskIds default) and backlog/README.md describe the codes. A project whose own backlog
      CLI gives no `type` still renders, with no code shown.
    check: { command: npm test, expected_exit: 0 }
---

Every task id starts with `T-`, so the id tells the operator nothing about the work. Wanted: a short type code in
place of `T` (`BF-MUV5...` for a bug fix, `AR-` for architecture, `NF-` for a greenfield feature, and so on). Then a
glance at `list`, a branch name or a PR title shows what kind of work it is. Grouping and counting by type also gives
the shape of the backlog and feeds backlog mapping.

An id is permanent: it is in file names, branches, commits and depends_on. So the code also lives in a `type`
field, which can be corrected later, and views read the field. Existing `T-` ids stay valid and mean untyped. No
migration renames them.

Related: T-MUV5KYG5H3L3 (blocker map) also touches backlog_cli.mjs, backlog_view.mjs and the mint brief, and adds
an `unblock.kind` field. This task's field is named `type` to stay distinct from it. Neither waits on the other;
whichever lands second rebases.
