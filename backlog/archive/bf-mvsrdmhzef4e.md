---
id: BF-MVSRDMHZEF4E
title: Keep ops_fzf working under set -u on bash 3.2 when a picker has no help key
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Sourcing ops/fzf_style.sh in /bin/bash under `set -euo pipefail` and calling `ops_fzf --mode multi --keys 'enter confirm,esc cancel' -- x`, with a stub `fzf` that records its arguments, exits 0 and hands fzf the style arguments with no help binding and no empty argument. The same call with `--keys 'enter confirm,? help'` still passes the resize help binding. A named test 'ops_fzf runs under set -u on /bin/bash with no help key' in tests/ops-ui.test.mjs does this for both the input mode (the `</dev/null` call) and a list mode. Where /bin/bash is older than 4.4 (macOS's 3.2), it fails on the code before the fix with `help_binds[@]: unbound variable`."
    check:
      command: "grep -q 'ops_fzf runs under set -u on /bin/bash with no help key' tests/ops-ui.test.mjs && node --test --test-name-pattern 'ops_fzf runs under set -u on /bin/bash with no help key' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "tests/static-safety.test.mjs refuses a discovered sh/bash file that initialises an array empty (`name=()`, or `local -a name` with no values) and later expands it bare as `\"${name[@]}\"`. The required form is `${name[@]+\"${name[@]}\"}`, because Linux CI's bash 5 accepts the bare form and so cannot catch it behaviourally. A named test 'an array initialised empty is never expanded bare' checks two fixtures through trackedRepo: the bare form is reported with file and line, and the guarded form passes. The current tree passes once ops/fzf_style.sh is fixed."
    check:
      command: "grep -q 'an array initialised empty is never expanded bare' tests/static-safety.test.mjs && node --test --test-name-pattern 'an array initialised empty is never expanded bare' tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.434031, session: 05b4004b-eaba-4df1-ba71-711d322b5186, usage: { input: 96, cache_creation: 101956, cache_read: 4644996, output: 34450 } }
---

`ops_fzf` (ops/fzf_style.sh) builds a `help_binds` array that stays empty unless a picker's `--keys` include `?`. It then expands that array as `"${help_binds[@]}"` at both fzf calls (lines 120 and 122). Bash older than 4.4, including macOS's /bin/bash 3.2, treats an empty array expansion under `set -u` as an unbound variable. So any picker that sources this helper from a `set -euo pipefail` script and passes no help key dies on entry. The fix makes ops_fzf safe for those callers, and adds a static rule so Linux CI, whose bash accepts the bare form, cannot let the pattern back in.

Evidence (2026-10-29): an adopting project's refresh picker (a `#!/usr/bin/env bash` script with `set -euo pipefail`, keys `enter confirm,esc cancel`) failed twice on entry with `fzf_style.sh: line 122: help_binds[@]: unbound variable`. The crash exits 1, the same status as fzf's own no-match (measured with /bin/bash 3.2.57 on macOS). So the caller's `|| cancelled` branch reported the crash as a cancel. Introduced by 29847919 (feat(ops): add searchable keys and glossary help), which added `help_binds`.

Root cause: an empty-array expansion under `set -u` on bash < 4.4. `ops_fzf` is sourced, so it inherits the caller's `set -u`. The existing ops-ui tests source the helper with plain `bash -c` and without `set -u`, and CI's Ubuntu shards run bash 5, so the failing path never ran. `tests/ops-ui.test.mjs` already loops over `/bin/bash` with `set -euo pipefail` for progress.sh (near line 2008), which is the shape AC1 follows.

Fix shape: expand it as `${help_binds[@]+"${help_binds[@]}"}` at both calls (lines 120 and 122). Sibling sweep at mint time: the only bare array expansions in tracked sh/bash files are `OPS_FZF_STYLE` and `args` in ops/fzf_style.sh, which are always populated, and `CMD` in chain/launch-agent.sh, which every branch sets. `help_binds` is the only one that can be empty. AC2's rule should be precise enough to pass those, and narrowed to arrays initialised empty rather than every `[@]`.

## Agent decisions

- Agent decision (2026-10-29, yolo): the AC2 rule counts a `${#name[@]}` length test after the empty initialisation as a guard, and a non-empty `name=(...)` assignment as filling the array; `+=` fills nothing, since it appends conditionally. Why: the mint-time sweep missed `CHAIN` in codex/orbit-notify.sh and `missing` in install.sh, both initialised empty and expanded bare only behind a length test, so neither can fail at runtime, and recognising that guard keeps the current tree passing with only ops/fzf_style.sh changed, as AC2 states. Alternatives: rewrite both to the guarded expansion (rejected: edits install.sh and the Codex notify script for no runtime fault, outside this task's scope); a same-line allow comment, as `safety-allow` does (rejected: still edits both files, and the length test already says what the comment would).
