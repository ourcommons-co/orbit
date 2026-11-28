- Morse, the project coordinator (docs/MORSE.md): `orbit morse` and a new plugin hook. Nothing changes until a project
  sets `morse.enabled` in `.orbit/config.json`; then its Claude sessions and headless runs are enrolled, workers ask with
  `orbit morse ask`, FOR YOU shows each question, and Morse answers only under `orbit morse grant` at the configured
  `morse.stage` (default `observe`: it proposes, applies nothing). `orbit drain` now names itself to the dispatch's
  shared admission, and `reserve` and `claim` take one per-repository transition lock. To opt out, leave `morse` unset.
