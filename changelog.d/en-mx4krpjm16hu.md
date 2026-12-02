- After the next `orbit update`, the Router knows five more profiles: `sonnet-medium` and `sonnet-high` (Claude
  Sonnet 5.5, `claude-sonnet-5-5[1m]`), `astra-62-high` (Codex's `gpt-6.2-astra` at `high`), and `carbon-high` and
  `carbon-sub-high` (`gemini-4-carbon-high` on `google` and `google-sub`); BATCH plans may name the three models, and
  `orbit dispatch <id> --headless --provider antigravity --profile carbon-high` (or `carbon-sub-high`) pins Carbon at
  high effort. The Sonnet and astra-62 profiles are trusted with high-consequence work. Automatic selection is
  unchanged: the new profiles rank in no preference class yet, and run only when pinned or as a recovery successor.
  Run `orbit router activate` again with the same settings to add them to a project's activation (docs/ROUTER-ADOPTING.md,
  "6. Repeat on each machine and renew"); until then the current record keeps its own profiles and a pinned
  `carbon-high` is refused as not activated. To opt out, do not re-activate, or leave Google out of the settings to
  keep both Carbon high profiles out.
