- After the next `orbit update`, TOKENS and `orbit chain headroom` read the Actions allowance as well as the budget: set
  `github.includedUsd` in `~/.config/orbit/tokens.json` to the plan's monthly allowance in dollars to get a percentage
  and a warning at the warn threshold; unsetting the key drops the percentage and leaves the dollars covered. The pane
  also shows gross per repository and runner, a `pace:` estimate of when the allowance and budget run out, and
  repository-scoped Actions budgets, one of which, spent with usage stopped, now blocks BATCH, programs and the drain in
  that repository's checkouts. A spent organization budget blocks as before.
