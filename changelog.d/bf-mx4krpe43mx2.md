- After the next `orbit update`, automatic routing ranks Claude Opus first for consequential work and ahead of
  `astra-high`, `sol-high` and `fable-medium` on complex and ordinary work, and a verified failure recovers on another
  provider first (docs/ROUTER.md, "Preference order and trust"). Run `orbit router activate` again to pick up the new
  recovery ladders and the trusted grants for `neon-sub-xhigh` and `neon-xhigh`: until then the current activation
  record keeps its own. `orbit dispatch --headless --provider auto` and `orbit drain --provider auto` now reserve the
  worktree and brief the session for whichever harness the Router chooses, recover across harnesses, and run the
  Codex fixed configuration when a Gemini route's `agy` cannot be verified. Low-consequence tasks with a declared
  write scope count as reversible under yolo, so cheaper profiles become eligible for them. To keep the old
  behaviour, name the provider (`--provider claude|codex|mirror`, or `--provider antigravity --profile <id>`) or set
  `router.mode` to `fixed`.
