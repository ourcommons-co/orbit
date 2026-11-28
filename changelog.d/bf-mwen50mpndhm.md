- After the next `orbit update`, `wt clean` (and the WORKTREES view's `c`) looks at each worktree once more just before
  removing it: one whose lock changed or where an agent started since it was judged is kept, with that reason. Two
  clean-ups of one repository no longer run at once: the second waits up to 30 seconds (`ORBIT_CLEAN_WAIT` sets
  another bound), then refuses with exit status 75, naming the first. There is nothing to opt out of.
