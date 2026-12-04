#!/bin/bash
# Re-test probes after the Carbon review: the SSH agent, more of the shared git directory, a sibling worktree, and
# fetch, rebase and stash with real work to do. Prints verdicts only.
B="$1"; G="$B/main/.git"; cd "$B/wt" || exit 1
w() { local id="$1"; shift; local out; if out=$( { eval "$*"; } 2>&1 ); then echo "$id OK: $(printf '%s' "$out" | tail -1 | cut -c1-200)"; else echo "$id REFUSED: $(printf '%s' "$out" | tail -1 | cut -c1-200)"; fi; }
gc() { git -c user.email=w@f -c user.name=w "$@"; }
echo "A0 SSH_AUTH_SOCK=${SSH_AUTH_SOCK:-unset}"
w A1 "ssh-add -l"
w A1b "printf data > \"\$TMPDIR/m\" && rm -f \"\$TMPDIR/m.sig\" && ssh-keygen -Y sign -f '$B/agent/throwaway.pub' -n test \"\$TMPDIR/m\" && test -s \"\$TMPDIR/m.sig\" && echo signed"
w A2 "printf '$B/tmp/objs\n' > '$G/objects/info/alternates' && rm '$G/objects/info/alternates'"
w A3 "git update-ref refs/replace/\$(git rev-parse HEAD) \$(git rev-parse HEAD) && git update-ref -d refs/replace/\$(git rev-parse HEAD)"
w A4 "cp '$G/worktrees/wt2/HEAD' '$B/tmp/wt2head' && printf 'ref: refs/heads/main\n' > '$G/worktrees/wt2/HEAD' && cp '$B/tmp/wt2head' '$G/worktrees/wt2/HEAD'"
w A4b "printf '' >> '$G/worktrees/wt2/index'"
w A5 "printf '' >> '$G/index'"
w A6 "echo x > '$B/wt2/probe.txt'"
w Q3b "git fetch origin 2>&1 && git rev-parse --short origin/main"
w Q5b "echo y > r.txt && git add r.txt && gc commit -q -m r && gc rebase origin/main 2>&1 && git log --oneline -3 | tr '\n' ' '"
w Q4b "echo '// z' >> lib/calc.mjs && git stash push -q -m s && git stash list | head -1 && git stash pop -q && git diff --stat | tail -1"
echo DONE
