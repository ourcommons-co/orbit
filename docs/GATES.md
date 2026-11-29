# System One / Jev Gates (retired)

[Documentation index](README.md)

The System One / Jev gate subsystem (`lib/gates/`, `ops/gates.mjs`, `ops/design_map_jev.mjs`, `orbit gates check`, and the `jev:` status line in `TOKENS`) was retired in PR-3 following the 2026-11 architecture audit (`docs/research/ml-architecture-audit-2026-11.md`).

- Legacy `gates` keys in `.orbit/config.json` remain accepted by `plugin/lib/config.mjs` as backward-compatible no-ops so existing adopter repositories do not break on `orbit update`.
