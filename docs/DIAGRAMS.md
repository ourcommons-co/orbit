# Architecture diagrams: checked against the code, with no model

[Documentation index](README.md)

The Ops row is in [OPS-MENU.md](OPS-MENU.md#diagrams-architecture-checked-against-the-code); the config key in
[CONFIG.md](CONFIG.md).

A project can keep architecture diagrams that are built from its code by its own command, so a diagram is never
redrawn by hand or by a model just to stay current. Orbit's part is small and project-neutral: it runs that command on
a schedule, records whether each diagram still matches the code, shows the result in the Ops DIAGRAMS row, and opens a
rendered diagram in the browser.

## The project's side

`.orbit/config.json` names the command and the diagrams:

```json
"diagrams": {
  "command": "node scripts/architecture/mirror.mjs",
  "items": [{ "id": "runtime", "label": "Runtime architecture", "rules": "docs/architecture/runtime/runtime.rules.json" }]
}
```

The command is a contract with two verbs, each given one rules file and run in the main checkout:

| Verb | Must |
|---|---|
| `check <rules>` | Exit 0 when the committed diagram matches the code, 1 when it is stale. Any other exit, a signal or a command that cannot start is recorded as **could not be checked**. Its last stdout line is the summary Orbit shows. |
| `render <rules>` | Exit 0 and print, as its last stdout line, the absolute path of an existing `.html` file. Orbit opens that file and nothing else. |

What the command does inside is the project's choice: Orbit runs no model and makes no network call for either verb.
A rules-file approach (each box and arrow names the code that proves it, and the build fails when that code goes away)
keeps the check exact and free; the rendered HTML can live in a local cache rather than in git, since it can be
re-rendered from the committed diagram source.

## Orbit's side

**It turns itself on.** `orbit update` (and `orbit adopt`) checks every adopted project: one whose config names
`diagrams` gets the daily check scheduled and a first check run, so its DIAGRAMS row shows a real badge straight away,
with nothing to set up by hand. A second update changes nothing. `orbit diagrams schedule off` opts out: it removes the
job and records `schedule-off` in the state folder, which later updates respect; `orbit diagrams schedule daily` (or
`weekly`) turns it back on and clears the opt-out. A scheduler failure during an update is a warning, never a failed
update.

| Command | What it does |
|---|---|
| `orbit diagrams` / `orbit diagrams list [--json]` | Each diagram and its last check. |
| `orbit diagrams check [--scheduled] [--json]` | Runs `check` for every diagram and records the result. Exit 0 when all are fresh, 1 otherwise. |
| `orbit diagrams open <id> [--print]` | Runs `render` and opens the HTML (`open`, `xdg-open` or `ORBIT_OPENER`); `--print` only prints the path. |
| `orbit diagrams schedule daily\|weekly\|off [--check]` | Installs, replaces or removes the scheduled check: a launchd agent on macOS, a marked crontab line on Linux. It refuses from a dev copy; `--check` prints the job and writes nothing. |

Each check writes `<main>/.orbit/diagrams/` (or `$ORBIT_STATE_DIR/diagrams/`):

| File | Holds |
|---|---|
| `status.json` | The last check: when, what triggered it (`manual` or `scheduled`), and each diagram's state, summary and duration. |
| `row` | The Ops row: `<level><TAB><label>`, read by `ops/ops_view.sh` without starting Node. |
| `status.txt` | The row's preview. |
| `check-log.jsonl` | One line per check, appended: the history of when each diagram went stale. |
| `schedule.json` | The scheduled cadence, while a schedule is on. |
| `schedule-off` | The operator's opt-out, written by `orbit diagrams schedule off`; `orbit update` then leaves the schedule off. |

To stop: `orbit diagrams schedule off` removes the job; removing `diagrams` from the config hides the row.
