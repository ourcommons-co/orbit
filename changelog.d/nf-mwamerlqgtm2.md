- `orbit dispatch --headless --provider auto` and `orbit drain --provider auto` let the Router choose the harness per
  task (falling back to Codex when no automatic decision can be built) and refuse `--profile`. Pass an explicit
  `--provider` (`claude`, `codex`, `mirror` or `antigravity`) to keep a pinned harness.
