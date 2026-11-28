- After the next `orbit update`, a project with `designMap.rerank.jev` on reranks through TypeSafe directly, so
  `TYPESAFE_API_KEY` must be set where it searches (and `orbit design-map setup` run again for Codex); without it searches
  keep the cross-encoder order and show `auth`. `orbit gates check` sends one known-answer request per System One backend
  and prints its state and snapshot, TOKENS shows a `jev:` line once a state is recorded, and `orbit drain` runs the check
  at its start and warns (never refuses), one small request each time. To stay on OpenRouter, set `gates.rerank` to
  `openrouter` and name it under `gates.backends`; to skip the check for a backend, set its `enabled` to `false`.
