- After the next `orbit update`, fresh worktree associations used by REFRESH and dispatch verify Git state without
  reading every worktree's task files. Unreadable Git state still refuses the scan; malformed task files are checked
  by `orbit backlog-state snapshot --fresh --json` instead. There is no opt-out for this association contract.
