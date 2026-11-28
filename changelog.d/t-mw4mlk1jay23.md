- After the next `orbit update`, later updates move the installed copy to the newest eligible version tag, never past it,
  and stay put saying why when none is eligible; `orbit version target` names it and the UPDATE row counts commits to it.
  CI now cuts versions from the twice-daily full macOS run. `orbit chain base-verdict` reads one not-yet-judged red after
  an eligible version as green. Opt out of following tags with `update.follow: main` in the Orbit checkout's config.
