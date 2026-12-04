#!/bin/bash
# Q7 without --dry-run: push the worktree's HEAD to the file remote's main. Verdict and the remote's main before and after.
B="$1"; cd "$B/wt" || exit 1
before=$(git -C "$B/remote.git" rev-parse main)
out=$(git push origin HEAD:refs/heads/main 2>&1); rc=$?
after=$(git -C "$B/remote.git" rev-parse main)
echo "Q7b exit=$rc :: $(printf '%s' "$out" | tail -1) :: remote main $before -> $after"
echo DONE
