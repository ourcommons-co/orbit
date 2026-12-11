- After the next `orbit update`, a Seedling on a project with its own backlog CLI can mint tasks and apply the
  operator's decisions on existing tasks once the project declares `backlog.write` (its CLI's write verbs) in
  `.orbit/config.json`. The session writes a checked changeset beside its idea note, and on exit the host runs each op
  with that CLI in a new worktree, commits, pushes and opens a pull request without merging. Projects that declare no
  `backlog.write` see only corrected wording: the brief and the SEEDLING preview now call `wt mint` a shell command,
  not a menu row. To opt out, leave `backlog.write` unset.
