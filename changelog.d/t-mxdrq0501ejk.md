- After the next `orbit update`, `orbit chain briefs-report` reads `bugbash.rungs` from drain `report.json` files and
  reports per-rung attempts, landings, eligible failures, attempted escalations and verified rescues summed across
  bugbash drains in text and `--json`, ignoring drains without `bugbash`. There is no opt-out for this read-only
  summary.
