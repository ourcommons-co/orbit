- After the next `orbit update`, `orbit router severity <base> <head> [--task <id>]... [--json]` prints a change's
  severity tier (High, Medium, Routine, or unknown when an input cannot be read) with every reason, from the two
  commits alone. A project names its own High and Medium paths in the new `router.severity` config key; without it only
  the built-in change types apply, and the answer says so. It is a read-only review signal: no route, launch or landing
  reads it, so there is nothing to opt out of, and a project that never runs the command or sets the key sees no change.
