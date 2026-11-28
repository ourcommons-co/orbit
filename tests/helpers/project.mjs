// Test projects: tests/fixtures/project copied into a temporary git repository, so a test runs Orbit
// against a real adopted project (its .orbit/config.json, briefs, plans and stub backlog CLI).
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hermeticGit } from "./hermetic-git.mjs";

export const FIXTURE_PROJECT = join(import.meta.dirname, "..", "fixtures", "project");

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });

/**
 * A new project: the fixture copied into a temp dir, its config patched by `patch(config)` when given,
 * committed on its base branch. Returns its root (realpath, so it compares equal to git's view of it).
 */
export function makeProject({ patch = null, prefix = "orbit-project-" } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  cpSync(FIXTURE_PROJECT, root, { recursive: true });
  const file = join(root, ".orbit", "config.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  if (patch) writeFileSync(file, `${JSON.stringify(patch(config) ?? config, null, 2)}\n`);
  const base = JSON.parse(readFileSync(file, "utf8")).branches.base;
  git(root, "init", "-q", "-b", base); hermeticGit(root); // no background Git maintenance racing filesystem snapshots in read-only tests
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "fixture project");
  return root;
}
