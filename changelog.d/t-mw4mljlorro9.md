- After the next `orbit update`, Orbit's own pull-request check changes: `ci-ok` on a pull request passes on a pre-screen
  (affected tests, changed tests and a ten-test floor on one Ubuntu runner), and the full Linux suite runs on the push to
  `main` instead. An adopter's workflow is its own: `orbit test affected` keeps its output, so nothing changes in a project
  that does not copy this job, and there is nothing to opt out of.
