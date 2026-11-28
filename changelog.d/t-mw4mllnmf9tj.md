- After the next `orbit update`, `orbit einstein scan` computes recurring patterns, failure signatures, RRR and verification
  strength from Orbit's records, with no model, and writes only `<state>/einstein/candidates.json`. `orbit chain
  briefs-report` adds a table of drain outcomes by pack revision. Nothing runs the scan on its own, so there is nothing to
  opt out of.
