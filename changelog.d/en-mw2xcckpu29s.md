- After the next `orbit update`, `orbit drain <EN-id> --land-routes` can publish twice-failed tasks' operator routes
  in one backlog-only pull request from its own worktree. The loop never merges it, and publication errors stay
  in the report without changing the drain result. Omit `--land-routes` to keep the existing report-only behavior.
