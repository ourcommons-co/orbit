- After the next `orbit update`, TOKENS and HOME's LIMITS read an optional `accounts` block in
  `~/.config/orbit/tokens.json` (`deepseek.budget_usd`, `typesafe.usd`/`resets_day`, `reflection.tokens`) and draw a
  bar for each provider it names. Jev usage is metered from every TypeSafe response into
  `~/.orbit/router/jev-usage.json`, and routing advice settles at its measured cost instead of staying `usage unknown`.
  Without `accounts` the rows stay words as before; leave the block out to opt out.
