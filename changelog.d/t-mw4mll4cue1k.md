- After the next `orbit update`, a backlog task may carry an optional typed `spec:` block, which `backlog lint` checks
  against the new catalogue `templates/capabilities.yaml`. `backlog ready` warns `spec_missing` on an open feature,
  bugfix, refactor or hook without one (a warning only: the verdict and exit code do not change) and refuses
  `output_unmapped` or `capability_unknown` on a task that declares one. To opt out, leave the block off; the warning
  stays until a later release makes the block required for those kinds.
