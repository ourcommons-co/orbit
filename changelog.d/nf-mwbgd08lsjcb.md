- After the next `orbit update`, `orbit pr audit` reports a repository's pull request pipeline health, one row per
  ISO week: time to merge, reopens, catch-up merges, pull-request runs failed and cancelled, failed heads by job and
  pin-to-landed minutes, ending with what the sweep cost the GitHub API pool. It reads through `gh` in any repository,
  adopted or not, and writes nothing; there is nothing to opt out of.
