- After the next `orbit update`, `orbit session list`, `orbit session show <name>` and `orbit session self`
  (plus `lib/session-names.mjs`) store and query persistent project-local spoken session names under
  `<main>/.orbit/sessions/bindings.json` without changing the historical `orbit sessions` roll-up; no files are
  written until a caller reserves or binds a session, and there is no opt-out for these read-only lookup commands.
