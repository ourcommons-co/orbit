- After the next `orbit update`, `orbit chain base-verdict` also accepts a main run's `test-macos-subset` job as macOS
  evidence, and `test-macos` keeps working, so nothing changes in a project that keeps that job. Orbit's own workflow runs
  no macOS on pull requests, a Darwin subset on pushes to `main` and `land/**`, and the full macOS suite twice a day. Until
  a machine runs `orbit update` its reader says `unknown` on Orbit's own `main`. There is nothing to opt out of.
