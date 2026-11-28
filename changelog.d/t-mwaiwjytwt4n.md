- After the next `orbit update`, `orbit dispatch <id> --headless --provider <p>`, each `orbit drain` launch and the
  dispatch chooser's Claude, Codex and Beam (Mirror) rows run on the harness they name: under `router.mode: automatic`
  the Router chooses only the model within it, and a decision for another harness refuses the launch instead of
  starting that harness. The chooser's "Let Orbit decide" still lets the Router choose the harness. The
  `dispatched <id> headless to …` line and `run.json` (`requested`, `launched`) name the harness and model that
  started. There is no opt-out: use "Let Orbit decide" to leave the harness to the Router.
