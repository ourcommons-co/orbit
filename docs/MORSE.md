# Morse (retired)

[Documentation index](README.md)

The Morse coordinator subsystem (`lib/morse/`, `ops/morse*.mjs`, `plugin/hooks/morse.mjs`, `orbit morse`, and FOR YOU Morse rows) was retired in PR-4 following the 2026-11 architecture audit (`docs/research/ml-architecture-audit-2026-11.md`).

- Shared launch admission (`lib/admission.mjs`) was preserved.
- Legacy `morse` keys in `.orbit/config.json` remain accepted by `plugin/lib/config.mjs` as backward-compatible no-ops so existing adopter repositories do not break on `orbit update`.
