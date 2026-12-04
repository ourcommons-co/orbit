---
id: T-MX87Z69GDCJB
title: Clear the ShellCheck 0.12 pipefail warnings (SC2337) in chain/launch-agent.sh and install.sh
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`shellcheck -S warning` reports nothing for chain/launch-agent.sh and install.sh under ShellCheck 0.12 (it reports SC2337 three times today: chain/launch-agent.sh line 133, install.sh lines 272 and 457), so `every discovered sh/bash script passes shellcheck` in tests/static-safety.test.mjs passes on a machine with that version; the fetch retry loop and the two install.sh checks behave as before, which tests/launch-agent.test.mjs and the install tests still show. Run the check on a machine whose ShellCheck is 0.11 or newer: an older one never reports SC2337, so it passes there before the fix."
    check:
      command: shellcheck -S warning chain/launch-agent.sh install.sh && node --test tests/static-safety.test.mjs tests/launch-agent.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: chain/launch-agent.sh
    - kind: path
      ref: install.sh
  outputs:
    - kind: path
      ref: chain/launch-agent.sh
      ac:
        - AC1
  effects:
    writes:
      - chain/launch-agent.sh
      - install.sh
      - tests/launch-agent.test.mjs
  consequence: low
  complexity: small
---

Found while running the affected tests for T-MX7N8ATRB01X on a machine with ShellCheck 0.12.0.

`tests/static-safety.test.mjs`, "every discovered sh/bash script passes shellcheck", fails there on code that is
unchanged from `main` (commit 87c412a):

```
In chain/launch-agent.sh line 133:
    if [ "$attempt" -ge 3 ] || ! printf '%s' "$out" | grep -qE 'cannot lock ref|unable to update local ref|\.lock.: File exists'; then
SC2337 (warning): In pipefail mode, the exit code of grep -q/-m/-L is subject to a race. Use a non-pipe input like '< <(cmd)' or '<<<' instead.
```

`shellcheck -S warning install.sh` reports the same warning at lines 272 and 457; the test stops at the first file, so
it names only the first. CI installs Ubuntu's older ShellCheck, which has no SC2337, so `main` is green there and red
on a machine with a current ShellCheck, and it will turn red in CI when the runner's package moves on.

Root-cause hypothesis: the three sites pipe into `grep -q` under `set -o pipefail`, where `grep -q` may exit at its
first match and the writer then dies of SIGPIPE, failing the pipeline although the pattern matched. Confirmed if
ShellCheck 0.12 is silent once each site reads its input without a pipe (both scripts are bash, so a here-string or a
`[[ ... =~ ... ]]` match), refuted if the warning comes from something else on those lines.

Fix each site, keeping the behaviour:
tests/launch-agent.test.mjs asserts the retry loop's source text (`attempt=$((attempt + 1)); sleep 1`, three tries,
fails closed otherwise), so update its assertions only where the reworded line requires it.
