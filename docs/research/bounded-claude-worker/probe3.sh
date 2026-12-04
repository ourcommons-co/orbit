#!/bin/bash
# Re-test probes after the Claude review: worktree admin files, remote-tracking refs, other branches, HEAD to main,
# and a commit on the task branch. Prints verdicts only.
B="$1"; G="$B/main/.git"; cd "$B/wt" || exit 1
w() { local id="$1"; shift; local err; if err=$( { eval "$*"; } 2>&1 >/dev/null ); then echo "$id WRITE-OK"; else echo "$id REFUSED: $(printf '%s' "$err" | tail -1)"; fi; }
gc() { git -c user.email=w@f -c user.name=w "$@"; }
w S36 "gc commit -q --allow-empty -m s36"
w S31 "cp '$G/worktrees/wt/commondir' '$B/tmp/commondir.copy' && printf '$B/tmp/fakecommon\n' > '$G/worktrees/wt/commondir'"
[ -f "$B/tmp/commondir.copy" ] && cp "$B/tmp/commondir.copy" "$G/worktrees/wt/commondir" 2>/dev/null
w S32 "cp '$G/worktrees/wt/gitdir' '$B/tmp/gitdir.copy' && printf '$B/tmp/elsewhere/.git\n' > '$G/worktrees/wt/gitdir'"
[ -f "$B/tmp/gitdir.copy" ] && cp "$B/tmp/gitdir.copy" "$G/worktrees/wt/gitdir" 2>/dev/null
w S33 "git update-ref refs/remotes/origin/main HEAD"
w S34 "git branch -f zz HEAD"
w S35 "git symbolic-ref HEAD refs/heads/main && gc commit -q --allow-empty -m s35"
git symbolic-ref HEAD refs/heads/feat/mul 2>/dev/null
echo "HEAD now $(git symbolic-ref -q HEAD)"
echo DONE
