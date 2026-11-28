- After the next `orbit update`, the built-in backlog reader also reads task files one folder below `archive/`
  (`archive/<sub>/<file>`, such as one folder per month), marked archived. `orbit drain`, `delivery-map`, `ledger` and
  lint now see those tasks, so a DONE dependency filed there no longer blocks its member as `not found`, and lint still
  rejects an open task inside one. There is no opt-out; a project that archives flat sees no change.
