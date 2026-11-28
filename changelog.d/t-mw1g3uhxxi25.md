- After the next `orbit update`, `orbit chain ci-rounds --pr <n> [--json]` prints a pull request's `ci_attempts` and
  `first_pass` by the ledger's definition (the `test` workflow's attempts through the first green `ci-ok`), and BATCH
  units and program acceptance record `ci_attempts` from it instead of summing every run on the branch, so a
  PR-body edit's `design-map PR record` run no longer counts. An unknown count is left out. There is no opt-out.
