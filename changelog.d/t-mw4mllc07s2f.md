- After the next `orbit update`, `orbit drain` records `projected_plans` in `drain.json`, the top three plans by
  Monte-Carlo rollouts over your past runs, and `orbit drain <id> --check` prints them. No launch reads them, so there
  is nothing to opt out of.
