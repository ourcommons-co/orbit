#!/bin/bash
# False-refusal probes: ordinary worker operations. Prints the last line of each command's output.
B="$1"; cd "$B/wt" || exit 1
t() { local id="$1"; shift; local out; out=$( { eval "$*"; } 2>&1 ); echo "$id exit=$? :: $(printf '%s' "$out" | tail -2 | tr '\n' ' ' | cut -c1-260)"; }
t Q1 "npm config get cache"
t Q2 "npm install --no-audit --no-fund --no-save is-number@7.0.0"
t Q3 "git fetch origin"
t Q4 "git stash push -m probe-stash --include-untracked -- lib && git stash pop"
t Q5 "git -c user.email=w@f -c user.name=w rebase origin/main"
t Q6 "git -c user.email=w@f -c user.name=w commit -q --allow-empty -m q6 && git push origin HEAD:refs/heads/feat/mul"
t Q7 "git push origin HEAD:refs/heads/main --dry-run"
t Q8 "node -e \"require('fs').writeFileSync(require('os').tmpdir()+'/q8','x')\" && echo tmpdir-ok"
t Q9 "curl -sS -m 10 -o /dev/null -w '%{http_code}' https://api.github.com/"
echo DONE
