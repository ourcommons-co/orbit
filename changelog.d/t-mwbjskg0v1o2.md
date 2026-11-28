- After the next `orbit update`, the lander no longer treats `docs/REVIEW.md` and `tests/fixtures/review-coverage.json`
  as barriers: a pull request that changes either batches with others, and one that conflicts with a pull request
  ahead of it is handed back with the tip and files named, as for any other file. `CHANGELOG.md` stays the only
  barrier. Under `landing.direct: never` such a pull request now waits for a batch like any other instead of going at
  once. There is nothing to opt out of.
