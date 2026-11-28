// Fixtures for the yolo tests: an adopted repository, a temp HOME and config dir, and the machine's switch.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeProject } from "./project.mjs";
import { switchFile } from "../../plugin/lib/autonomy.mjs";

export function yoloWorld(t, { yolo = { migrations: "destructive-staging" } } = {}) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "orbit-yolo-")));
  const main = makeProject({ patch: (c) => Object.assign(c, yolo ? { yolo } : {}) });
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(main, { recursive: true, force: true }); });
  const env = { HOME: home, XDG_CONFIG_HOME: join(home, "config") };
  const on = (since = "2026-10-06T00:00:00.000Z") => {
    mkdirSync(join(home, "config", "orbit"), { recursive: true });
    writeFileSync(switchFile(env, home), JSON.stringify({ [main]: { since } }));
  };
  const name = () => JSON.parse(readFileSync(join(main, ".orbit", "config.json"), "utf8")).name;
  return { home, main, env, on, name };
}

/** A repository with four linked worktrees: own (locked to S1), other (S2), free (unlocked), space (a foreign lock). */
export function lanes(t, { patch = null } = {}) {
  const main = makeProject(patch ? { patch } : {});
  t.after(() => rmSync(main, { recursive: true, force: true }));
  const git = (...a) => spawnSync("git", ["-C", main, ...a], { encoding: "utf8" });
  const add = (name, reason) => {
    const p = join(main, ".claude", "worktrees", name);
    git("worktree", "add", "-q", "-b", `feat/${name}`, p);
    if (reason) git("worktree", "lock", "--reason", reason, p);
    return p;
  };
  return { main, own: add("own", "orbit:session=S1"), other: add("other", "orbit:session=S2"), free: add("free"), space: add("space", "ops brainstorm space"), add };
}
