- After the next `orbit update`, an update no longer fails and rolls back when a registered project's
  `.orbit/config.json` holds a key the updating Orbit does not know (such as a key merged ahead of the installed
  version): the project step is `warn`, naming the ignored keys, which take effect once the installed Orbit knows
  them, and the auto-mode step writes the project's rules with those members omitted, the way the runtime reads the
  config. A malformed known key still fails and rolls back; `orbit adopt` in a repository and `orbit config check`
  still refuse an unknown key. There is nothing to opt out of. A copy already installed cannot gain this until it
  updates, so until every machine runs a version with it, a new key still lands in a form the current installed copy
  accepts (AGENTS.md).
