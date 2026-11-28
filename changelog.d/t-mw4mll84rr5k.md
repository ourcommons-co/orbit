- After the next `orbit update`, `orbit drain <id> --check` also prints an order compiled from task specs and
  `depends_on` beside the launch order, says `NOPLAN` with the missing fact or `LIMIT` when it has none, and writes
  `domain.pddl` and `problem.pddl` under `<state>/plan/<drain-id>/`. No launch reads it, so there is nothing to opt out of.
