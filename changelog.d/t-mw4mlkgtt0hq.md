- After the next `orbit update`, `orbit drain` runs a pre-launch protocol: a task with no kind, or without a checked
  criterion for each required tag, is reported blocked (`incomplete(<field>)`) rather than launched, so fill those in
  before draining. Each drain launch creates a plan bound `task:<id>` with the criteria as steps, and a continuation
  runs `orbit plan validate` first. `drain.json` keeps a phase stash (`phases`), so a restarted loop resumes a dispatched
  task. To opt out, do not run `orbit drain`; `orbit dispatch` and everything else are unchanged.
