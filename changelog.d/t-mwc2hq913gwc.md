- After the next `orbit update`, `orbit land` under `landing.authority: lander` also reads the labelled pull requests
  (one `gh pr list`) on every third tick of a pending batch run, and cancels the run and rebuilds (`closed: #<n>`) when
  a member was closed or lost its label with nothing moved, where it used to let the run finish first. There is
  nothing to opt out of.
