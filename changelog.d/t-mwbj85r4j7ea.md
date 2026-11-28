- After the next `orbit update`, `landing.direct` chooses whether `orbit land` lands a lone pull request directly on
  the check it has passed (`when-idle`: one ready while nothing is under test is merged with
  `gh pr merge --match-head-commit`, two or more are batched at once). The default is `never`, so nothing changes for a
  project that does not set it; it is read only under `landing.authority: lander`.
