- After the next `orbit update`, a project whose backlog CLI answers USAGE to `ledger` gets routing-ledger rows derived
  from Orbit's own launch records (headless run folders, drain attempts, pull-request merges on the base branch), so
  Router shadow mode records a recommendation for each launch instead of `no-decision` / `input pending`. A CLI that
  implements `ledger --json` is still read first. To opt out, set `router.mode` back to `fixed`.
