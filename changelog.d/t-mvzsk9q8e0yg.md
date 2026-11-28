- After the next `orbit update`, a second Ops → REFRESH on the same day no longer reuses `chore/refresh-<date>` as
  it was left: it fetches `origin/<base>` and fast-forwards the day's branch and worktree to it before it re-scans.
  It now refuses, naming them, a day worktree with uncommitted changes or a day branch with a commit that is not on
  `origin/<base>`; and a REFRESH that fails before its commit puts the task files it changed back, while one that
  fails after it says which branch and commit are left and what is still to do. There is no opt-out: commit, move
  or remove the named files, or land the named commit (push the branch and merge its pull request) or discard it
  (the message gives the command), then run REFRESH again.
