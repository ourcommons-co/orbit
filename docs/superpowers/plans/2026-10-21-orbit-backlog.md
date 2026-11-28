# Orbit backlog Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this single task inline. Steps use checkbox syntax for tracking.

**Goal:** Expose the configured project backlog CLI through `orbit backlog <verb> [args]`.

**Architecture:** Follow bin/orbit's shell dispatch and exec convention. Discover the current Git checkout, load its config through plugin/lib/config.mjs with fromMain false, resolve the configured executable, and exec it from that checkout's root. Keep family help read-only; forward help flags following a verb.

**Tech Stack:** Bash, Node.js, node:test; no added dependencies.

**Spec:** backlog/nf-mvhog0nzn26j.md (moves to backlog/archive/ at closure).

## Global Constraints

- Work only in the dispatched worktree; do not install or update Orbit.
- Fixtures use temporary HOME and withoutOrbitEnv; no operator data.
- Full-suite evidence comes from final PR ci-ok, not a local npm test.
- Keep the configured backlog contract; malformed config must fail explicitly.

## Review Focus

- Nested directories must execute relative CLI paths from the checkout root.
- Shell metacharacters, empty args, and flags after the verb must pass literally.
- CLI stdout, stderr, and nonzero exit codes must pass through.
- Worktrees must use their own config and stay inside their checkout.
- Unadopted directories and malformed config must fail with a useful config diagnostic.

### Task 1: Expose and document the backlog command

**Files:** bin/orbit, lib/operator-help.mjs, docs/CONFIG.md, tests/orbit-backlog.test.mjs, tests/operator-help.test.mjs, the then-single extra coverage map.

**Interfaces:** Consumes loadProject(from, { fromMain: false }) and the existing backlog.cli executable-path contract. Produces orbit backlog <verb> [args], preserving child output and status.

- [x] Write fixture tests comparing built-in CLI commands from root/subfolder, custom argv/cwd/status, worktree config, and adoption errors; pin top-level help discovery.
- [x] Run node --test tests/orbit-backlog.test.mjs tests/operator-help.test.mjs; expect failures for missing dispatch/help.
- [x] Add dispatch and help exception, update help/docs, and map bin/orbit to the added coverage.
- [x] Run those tests and shellcheck -S warning bin/orbit; expect exit 0. Run orbit test affected and the listed test files.
- [ ] Mark AC1/AC2, propose task closure conditional on CI, and commit explicit paths. Review the complete diff, open/queue the PR under YOLO, and record final-head ci-ok evidence in its body.
