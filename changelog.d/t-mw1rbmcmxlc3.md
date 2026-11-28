- After the next `orbit update`, `orbit version` prints the checkout's `YYYY.MM.DD-N` version and commit, or `untagged`
  and the commit, where it printed the commit alone. `orbit version eligible <version>` judges a version (green checks,
  not revoked, not reverted), and `orbit version revoke <version>` records a
  revocation through origin. There is no opt-out for these read-only commands.
