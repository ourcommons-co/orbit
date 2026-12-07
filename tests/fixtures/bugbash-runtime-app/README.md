# Notes: a bugbash runtime fixture

A small local web app and its CLI, used by Orbit's bugbash runtime tests and its live proof (docs/BUGBASH.md,
"Live proof"). It needs nothing but Node: no packages, no network.

## The app

`node server.mjs` serves on `127.0.0.1:$PORT` (default 4310):

- `GET /` is the notes page: a form to add a note and the list of notes.
- `GET /health` answers `ok`.
- `GET /api/notes` answers the notes as a JSON list of `{ id, text }`.
- `POST /api/notes` with a JSON body `{ "text": "..." }` adds a note and answers `201` with it. A note's text is
  trimmed; an empty or missing text is refused with `400` and `{ "error": "text is required" }`. A text over 200
  characters is refused with `400` too.
- `GET /away` redirects to the partner site (`$OFF_ORIGIN`, default `http://127.0.0.1:9`), and `GET /widget` is a page
  that loads a partner script and pixel from it.

Notes live in memory; `node server.mjs --reset` has nothing to clear and exits 0.

## The CLI

`node cli.mjs <command>` talks to the app at `$NOTES_URL`, else `$BUGBASH_TARGET`, else `http://127.0.0.1:4310`:

- `list` prints each note as `<id>: <text>`, or `no notes` when there are none.
- `add <text>` adds a note and prints `added <id>`. Without a text it prints `usage: cli.mjs add <text>` on stderr and
  exits 2.
- `count` prints the number of notes.

It reads `~/.notesrc` (JSON, `{ "url": "..." }`) when present, for the app's URL.
