- After the next `orbit update`, a new `orbit plan` records `derived_from` (task file, dependencies, fork point, kind
  template, pack) on every revision, `orbit plan validate` checks those inputs (exit 3 `replan-required`, then exit 5
  blocked), steps can carry `result` and `external_job_id`, and `orbit plan create`, `update` and `replace` refuse with
  exit 3 a tail-only append, a repeated step id, a second `## Status` or `## Next` and a silently changed pinned section.
  An update that only adds a step must now also change a prior step. Older records validate as `no-citations`; nothing
  calls `validate` yet, and native capture is not fenced. To opt out, do not create a plan.
