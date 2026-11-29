# Memory Inbox (retired)

[Documentation index](README.md)

The Memory Inbox workflow (`ops/memory_view.mjs`, `plugin/scripts/memory-*.mjs`, `plugin/commands/memory-consolidate.md`, `plugin/hooks/memory-index-{guard,lint}.sh`, `orbit memory`, and Ops → `MEMORY`) has been retired following the 2026-11 architecture audit (`docs/research/ml-architecture-audit-2026-11.md`).

- `lib/inbox.mjs` and `ops/inbox.mjs` (the `orbit drain` run inbox) are unrelated and remain active.
- Legacy `memory` keys in `.orbit/config.json` remain accepted by `plugin/lib/config.mjs` as backward-compatible no-ops so existing adopter repositories do not break on `orbit update`.
