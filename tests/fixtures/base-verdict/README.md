# Observed rerun 38704568701

Fetched 2026-10-17 from GitHub Actions jobs endpoints: attempts/1/jobs, attempts/2/jobs,
and jobs?filter=all, each with per_page=100 (all returned jobs fit one page).

Operator-approved exception (2026-10-17): only repository owner/name identity in
run_url, url, html_url and check_run_url is replaced with example/project to satisfy
AGENTS.md's generality rule. Every other response byte, including every execution
field, is preserved. Original responses remain in the task worker's temporary evidence
folder; these hashes identify them without retaining denied identifying URLs.

| Fixture | Original SHA-256 | Redacted SHA-256 |
|---|---|---|
| `38704568701-attempt-1-jobs.json` | `0f450189f568f162f35a1624453c2e4284db381ac595689536fef4a076ef1ae6` | `a2aa4ca58a61075ef5693ebb8c5092447e4b2a85178d8cf46fb4701efa2b1918` |
| `38704568701-all-jobs.json` | `3e8ecd0142130ae38a14f397a4c91823e3cd7667b38beaae613c7a7cacc8f90b` | `ce23cff155234e76bf8a3ea169e47991b879e0b8f26aade5974902148bd12f01` |
| `38704568701-attempt-2-jobs.json` | `626ac7ec94e2a6c81a6f108108c9913472da4c6d7d59b57d9ee56bb83759f72d` | `6c814b87248a32fe55fddacb3181cfe95f3df883e5603fc1c574d94a4fd34d7c` |
