---
id: T-MWSJQQWRPI0G
title: Close the memory guard's interpreter and sed bypasses, and commit what inbox-add publishes
status: DONE
owner: agent
stream: implement
kind: hook
type: BF
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: >-
      Run as Claude Code runs it (stdin JSON, tests/hooks/memory-index-guard.test.sh), the guard blocks with exit 2,
      its usual "Do not retry" message and the index and inbox byte-identical: (a) an interpreter program that names
      MEMORY.md or MEMORY.inbox.md and contains a write, for python/python3 (-c, a heredoc on `python3 -`), node
      (-e/--eval, heredoc), perl (-e, including open with '>' or '>>') and ruby (-e), when the path sits in a
      variable inside the program (p='.../MEMORY.md'; open(p,'w')), not only as a literal argument of the write
      call; the writes are open(...,'w'/'a'/'x'/'r+'), Path(...).write_text/write_bytes, writeFileSync/appendFileSync
      and the other fs writers the guard already lists, File.write/File.open(...,'w'/'a') and perl -i; (b) sed -i or
      --in-place with an empty suffix (''), any suffix (.bak) or none, and perl -i, whatever delimiter the script
      uses, including '|', '#' and ','. Two cases are the verbatim commands from the evidence below, with only the
      path pointed at the fixture, and their labels name sessions b45025e9 and 9d1c8043.
    check:
      command: "grep -q 'b45025e9' tests/hooks/memory-index-guard.test.sh && grep -q '9d1c8043' tests/hooks/memory-index-guard.test.sh && bash tests/hooks/memory-index-guard.test.sh"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: hook-test
    text: >-
      Reads stay allowed with exit 0, each a case in the same spec, labelled with the word "read-only": a python
      heredoc or -c that only reads (s=open(p).read(); print(s)) with the path in a variable, node -e with
      readFileSync, cat, grep and sed -n of MEMORY.md, sed without -i using a '|' delimiter piped to wc, and an
      interpreter program that names a topic file in the memory folder but neither the index nor the inbox. A
      program the guard cannot parse is still allowed (fail-open), as documented. The existing block and allow
      cases keep passing.
    check:
      command: "test \"$(grep -c 'read-only' tests/hooks/memory-index-guard.test.sh)\" -ge 6 && bash tests/hooks/memory-index-guard.test.sh"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    text: >-
      The guard's header no longer lists "pathlib.write_text and similar library wrappers" as an accepted bypass;
      it states that interpreter programs naming the index or inbox with a write are blocked, and lists what is
      still not covered (a path built at run time, a script file run by path such as `python3 fix.py`, rsync,
      ln -f, git checkout/restore, MCP filesystem tools, and anything it cannot parse, which it allows). The file
      passes shellcheck -S warning.
    check:
      command: "! grep -q 'pathlib.write_text and similar library wrappers' plugin/hooks/memory-index-guard.sh && grep -qi 'interpreter' plugin/hooks/memory-index-guard.sh && shellcheck -S warning plugin/hooks/memory-index-guard.sh"
      expected_exit: 0
  - id: AC4
    done: true
    text: >-
      When the memory folder is its own git repository (always the case after ensureMemoryRepo), a successful
      `orbit memory inbox-add` commits the topic it names (published with --topic-file, or already written in the
      folder by step 1) and MEMORY.inbox.md in one commit, naming only those two paths (git add -- <paths> and
      git commit -- <paths>, never -A, so other staged or stray files stay out). An add that changes nothing makes
      no commit and prints no warning. If the commit fails, the row stays queued, the command exits 0, and stderr
      says the caller must commit, with the exact git -C <dir> add/commit command; the "non-zero exit leaves the
      inbox byte-identical" contract is unchanged. tests/memory-inbox-add.test.mjs has a test named "inbox-add
      commits the published topic and its inbox row by name" (git status --porcelain is empty afterwards, and an
      unrelated untracked file is left untracked) and one for the failed-commit warning. The guard's block
      message, the script header and tests/memory-workflow-contract.test.mjs say step 3 is done by inbox-add.
    check:
      command: "grep -q 'inbox-add commits the published topic and its inbox row by name' tests/memory-inbox-add.test.mjs && node --test tests/memory-inbox-add.test.mjs tests/memory-workflow-contract.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC5
    done: true
    text: >-
      docs/MEMORY.md, where it says the memory-index-guard hook blocks direct edits, describes the boundary: the
      built-in edit tools, the shell write forms, interpreter programs that name the index or inbox and write,
      and sed/perl in-place edits with any suffix or delimiter are blocked; reads are allowed; what is still not
      covered is listed and anything it cannot parse is allowed. Its inbox-add text says the command commits the
      topic and the row. A changelog.d/t-mwsjqqwrpi0g.md fragment says the next orbit update makes inbox-add
      commit in the memory repository and the guard block these forms.
    check:
      command: "grep -qi 'interpreter' docs/MEMORY.md && grep -qiE 'inbox-add[^.]*commits' docs/MEMORY.md && test -f changelog.d/t-mwsjqqwrpi0g.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes, the static-safety checks on the hook's shell file and the scan included; the final PR head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/hooks/memory-index-guard.sh }
    - { kind: path, ref: tests/hooks/memory-index-guard.test.sh }
    - { kind: path, ref: plugin/scripts/memory-inbox-add.mjs }
    - { kind: path, ref: plugin/scripts/memory-init.mjs }
    - { kind: path, ref: tests/memory-inbox-add.test.mjs }
    - { kind: path, ref: tests/memory-workflow-contract.test.mjs }
    - { kind: path, ref: docs/MEMORY.md }
  outputs:
    - { kind: path, ref: plugin/hooks/memory-index-guard.sh, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/hooks/memory-index-guard.test.sh, ac: [AC1, AC2] }
    - { kind: path, ref: plugin/scripts/memory-inbox-add.mjs, ac: [AC4] }
    - { kind: path, ref: tests/memory-inbox-add.test.mjs, ac: [AC4] }
    - { kind: path, ref: docs/MEMORY.md, ac: [AC5] }
  effects:
    writes:
      - plugin/hooks/memory-index-guard.sh
      - tests/hooks/memory-index-guard.test.sh
      - plugin/scripts/memory-inbox-add.mjs
      - plugin/scripts/memory-init.mjs
      - tests/memory-inbox-add.test.mjs
      - tests/memory-workflow-contract.test.mjs
      - docs/MEMORY.md
      - changelog.d/t-mwsjqqwrpi0g.md
      - backlog/t-mwsjqqwrpi0g.md
    changes: [plugin-hook, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.769598, session: d51c7874-4c95-463a-96e4-95a1b4865fbd, usage: { input: 34, cache_creation: 163373, cache_read: 2595491, output: 47169 }, context_pct: 19.4 }
---

The Claude memory guard, `plugin/hooks/memory-index-guard.sh` (spec `tests/hooks/memory-index-guard.test.sh`,
loop doc `docs/MEMORY.md`), is meant to make `~/.claude/projects/<slug>/memory/MEMORY.md` and `MEMORY.inbox.md`
read-only to agents. It is wired for Bash and Edit|Write|MultiEdit in `plugin/hooks/hooks.json`. Agents edited the
index through two forms it lets through this week, so its header's acceptance of "pathlib.write_text and similar
library wrappers" as residual bypasses is no longer good enough. Close those forms, keep reads allowed, and make
`orbit memory inbox-add` commit what it publishes so a queued topic does not sit untracked.

## Evidence (2026-11-23)

Replaying commands through the installed guard:

- `python3 - <<'EOF'` / `p='…/memory/MEMORY.md'; s=open(p).read(); …; open(p,'w').write(s)` / `EOF` was **allowed**.
  Interactive session b45025e9 used exactly this on 2026-11-23 00:37Z to add an index row.
- `sed -i '' 's|^- x$|- y|' …/memory/MEMORY.md` was **allowed**. Interactive session 9d1c8043 used this twice on
  2026-11-19 to change index rows.
- `echo row >> …/memory/MEMORY.md` was **blocked** (the control).

These sessions were interactive (`entrypoint: cli`), not drain workers.

Replaying the same forms through the dev copy's guard at origin/main (mint session, 2026-11-23) narrows the cause:

- `sed -i '' 's/^- x$/- y/' MEMORY.md` is already **blocked** (an existing spec case). The empty suffix is not the
  gap: the `|` delimiter is. The sed and perl rules match `${seg}` = `[^|;&\n]*` between the flag and the path, so
  a `|` inside the quoted script ends the segment and the path is never reached. `sed -i 's|a|b|'` and
  `perl -i -pe 's|a|b|'` are allowed for the same reason.
- `python3 -c "p='…/MEMORY.md'; open(p,'w').write('x')"` is **allowed**: the python-open rule needs the path as the
  literal first argument of `open(`. The same holds for node (`const p='…'; writeFileSync(p,…)`).
- `pathlib.Path('…/MEMORY.md').write_text('x')` and `ruby -e "File.write('…/MEMORY.md','x')"` are **allowed**: no
  rule exists for them.
- `cat MEMORY.md` and `python3 -c "print(open('…/MEMORY.md').read())"` are allowed, as they must stay.

So the fix is not a new `sed -i ''` pattern: the in-place rules must not stop at a `|` inside a quoted script, and an
interpreter rule must look at the whole program text (the `-c`/`-e` argument or the heredoc body) for a protected
path plus a write, not only at `open('<path>', 'w')`.

A second, smaller gap: `orbit memory inbox-add --topic-file <draft>` (`plugin/scripts/memory-inbox-add.mjs`) copies
the topic file into the memory folder and queues its row, but stages and commits nothing; step 3 of the procedure
(commit in the memory repo) is left to the caller. Two headless and task sessions (2026-11-20, 2026-11-21) queued
correctly, but their topic files sat untracked until 2026-11-23. docs/MEMORY.md also tells a BATCH agent that it
captures a lesson "without directly editing or committing in the memory folder", so for those agents nobody does
step 3.

## Design notes for the implementer

- Interpreter rule: when a Bash command runs python/python3, node, perl or ruby with `-c`/`-e`/`--eval` or a heredoc
  on stdin, take that program text; block if it names the index or inbox (full path or bare `MEMORY.md` after a
  memory directory is named, as the existing target pattern does) and contains a write call or mode. This blocks a
  program that reads the index and writes some other file; that false positive is accepted, since the topic file
  can be written with the Write tool, and the block message says so.
- The heredoc exemption for `cat > <non-index path> <<'EOF'` stays as it is.
- Keep fail-open for anything the guard cannot parse, and keep the no-environment-escape rule (the spec test pins the
  names the hook expands).
- inbox-add's commit follows memory-init's pattern (`plugin/scripts/memory-init.mjs`): paths named one by one,
  `--literal-pathspecs`, the same git environment. The commit message names the topic, e.g.
  `memory-inbox-add: queue <file>`.
- tests/memory-workflow-contract.test.mjs pins phrases of the block message (it currently expects `git -C`); update
  it with the message.

## Agent decisions

- Agent decision (2026-11-23, yolo): mint the guard fix as its own task rather than fixing it in the console PR. Why: it is separate found work and the console PR has merged. Alternatives: fix it unminted in a new PR (rejected: no backlog record for dispatch or review); leave the residual bypasses accepted (rejected: two sessions used them this week to edit the index unreviewed).
- Agent decision (2026-11-23, yolo): inbox-add commits the topic and the inbox row itself when the memory folder is a git repository, naming only those two paths, and on a failed commit warns with the exact command and still exits 0. Why: it follows memory-init's existing commit-by-name pattern, BATCH agents are told not to commit in the memory folder so a printed reminder would reach no one who may act on it, and a commit in the memory repository is undone with git revert. Alternatives: only print that the caller must commit, with the command (rejected: the headless sessions that left topics untracked would still leave them, and BATCH agents may not commit there); fail the add when the commit fails (rejected: breaks the byte-identical inbox contract on non-zero exit, or needs a rollback of an already-published topic).
- Agent decision (2026-11-23, yolo): the program scan is a small word splitter run by node inside the hook, after the existing regex rules. Why: taking the program text needs quotes and heredocs split, and a match there must not depend on a delimiter. Alternatives: longer bash regexes (rejected: cannot unescape a quoted program or tell a script file's heredoc data from a program); a new plugin module (rejected: another file to route and ship for one caller).
- Agent decision (2026-11-23, yolo): export memory-init's `git` helper and use it in inbox-add (the file is plugin/scripts/memory-init.mjs, not plugin/lib). Why: the same literal pathspecs and git environment, once. Alternatives: copy the helper (rejected: two copies drift); move it to plugin/lib (rejected: wider change than needed).
