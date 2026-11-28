- `orbit update` installs a version as soon as CI tags it green: the one-hour soak is gone and `update.soak` is
  retired (a config that still sets it updates as usual, with a note; remove the key when convenient).
  `orbit update --to <version>` rolls back to an older eligible version, and the Ops menu's ROLL BACK Orbit row runs it
  after a confirmation; the next plain `orbit update` moves forward again. To stay on `main`'s head instead, keep
  `update.follow: main`.
