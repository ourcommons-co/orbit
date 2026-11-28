- After the next `orbit update`, `orbit changelog compile` folds fragments from `changelog.d/` into `[Unreleased]` and
  `orbit changelog check --base <rev>` refuses other edits to that section. Both act on the repository you run them in;
  nothing changes in a project that does not call them, so there is nothing to opt out of.
