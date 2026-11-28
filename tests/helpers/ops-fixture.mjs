// The Ops tests' throwaway main checkouts adopt Orbit the way a project does: a .orbit/config.json naming
// the fixture's base branch, its stub scripts as the project's commands and backlog CLI, and a stand-in
// adapter (tests/fixtures/merge-lock-adapter.mjs) for the merge lock. .orbit/ sits in each fixture's
// .gitignore where the fixture writes one, so adopting leaves `git status` clean.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hermeticEnv } from './hermetic-env.mjs';

export const LOCK_ADAPTER = join(import.meta.dirname, "..", "fixtures", "merge-lock-adapter.mjs");

/** The fixture project's config: base staging, the usual branch types, its stub scripts as commands. */
export function fixtureConfig({ base = "staging", backlog = true, commands = {}, chain = true, adapter = true, extra = {} } = {}) {
  return {
    orbit: 1,
    name: "fixture",
    description: "a throwaway project for Orbit's Ops tests",
    branches: { base, protected: ["main", base], prefixes: ["fix", "chore", "feat", "feature", "docs", "schema"] },
    ...(backlog ? { backlog: { dir: "docs/backlog", cli: "scripts/backlog.sh", operator: "operator" } } : {}),
    commands: {
      newWorktree: "scripts/new-worktree.sh",
      mint: "scripts/mint-task.sh",
      mintBrief: "node scripts/mint-task-brief.mjs",
      batchPlanBrief: "node scripts/batch-plan-brief.mjs",
      refresh: "scripts/backlog-refresh.sh",
      mergeStatus: "node scripts/merge-status.mjs",
      ...commands,
    },
    ...(adapter ? { adapter: ".orbit/adapter.mjs" } : {}),
    ...(chain ? { chain: { plans: "docs/batches", briefs: { agent: ".orbit/AGENT-BRIEF.md", supervisor: ".orbit/SUPERVISOR-BRIEF.md" } } } : {}),
    ...extra,
  };
}

/**
 * Adopt a fixture main checkout: write its .orbit/config.json (validation needs only the files the config
 * names to exist: the backlog dir and CLI, the adapter and the chain briefs, which this writes or stubs).
 */
export function adoptFixture(main, opts = {}) {
  const config = fixtureConfig(opts);
  mkdirSync(join(main, ".orbit"), { recursive: true });
  if (config.adapter) copyFileSync(LOCK_ADAPTER, join(main, ".orbit", "adapter.mjs"));
  if (config.chain) for (const b of Object.values(config.chain.briefs)) writeFileSync(join(main, b), "# brief (fixture)\n");
  if (config.backlog) mkdirSync(join(main, config.backlog.dir), { recursive: true });
  writeFileSync(join(main, ".orbit", "config.json"), `${JSON.stringify(config, null, 2)}\n`);
  return config;
}

/** An environment for a child process with no ORBIT_* facts of its own: it loads its project from the config. */
export function withoutOrbitEnv(env = hermeticEnv()) {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith("ORBIT_")));
}
