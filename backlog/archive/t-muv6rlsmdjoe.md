---
id: T-MUV6RLSMDJOE
title: Add safe contextual help to Orbit’s operator commands
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: wt --help, task --help, backlog_cli.mjs --help, orbit help, orbit chain --help and orbit memory --help
      print useful usage to stdout with exit 0, including outside an adopted repository. Unknown commands
      still fail distinctly. Add tests/operator-help.test.mjs using a temporary HOME, fixture project and
      captured output.
    check:
      command: node --test tests/operator-help.test.mjs
      expected_exit: 0
  - id: AC2
    text: orbit help <family> and orbit <family> --help show the family’s supported arguments and examples,
      including adopt, update and deck. Help performs no project registration, fetch, pull, plugin refresh,
      worktree creation, agent launch or picker open. Failing command stubs and before/after filesystem
      snapshots in tests/operator-help.test.mjs prove this.
    check:
      command: node --test tests/operator-help.test.mjs
      expected_exit: 0
  - id: AC3
    text: Top-level help explains how ops/wt/task are loaded as zsh functions; wt help names list, map, mint,
      brainstorm, chain, stranded and clean -n and distinguishes opening work from dispatching it. Backlog
      help lists new’s existing flags. Link the corresponding reference sections from README.md and docs, and
      pin representative examples against the actual parsers.
    check:
      command: node --test tests/operator-help.test.mjs tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: feature
Surfaces: bin/orbit, ops/agents.zsh, ops/backlog_cli.mjs and CLI usage handlers reached by bin/orbit; README.md, docs/CONFIG.md, docs/OPS-MENU.md; orbit help, wt --help, task --help and backlog_cli.mjs --help.

Running bin/orbit --help lists executable command families but omits the shell commands ops, wt and task. In a minimal fixture, wt --help is parsed as a branch and fails with the branch-prefix error. backlog_cli.mjs --help returns exit 1 with a short usage line that omits new's owner/points/dependency options. orbit chain --help and orbit memory --help print a family list with exit 2. task has no help branch and forwards its argument as an engine. Help discovery currently requires reading source comments or the long Ops reference.

Provide a consistent, read-only help path before loading a project, opening a picker or considering any lifecycle action. Distinguish shell functions from executable commands, show their normal entry points and meaningful examples, and give subcommand-specific arguments. In particular lifecycle --help must never fall through to adopt/update/deck; this is a help interface task, not a redesign of lifecycle validation.

Related: T-MUV5SC56O328 adds backlog options, and T-MUV5TF88XFS5 adds templates. Help should describe the landed commands without implementing either. T-MUV6AP7JOOFN owns generic parser robustness and error cleanup; this task adds an explicit help contract and discoverability, with no prerequisite.
