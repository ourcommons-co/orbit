// Import this FIRST in a chain test: it points CHAIN_REPO_ROOT at a fresh fixture project before the chain
// modules load, since plan-check.mjs reads the project's chain config when it is imported. A chain agent runs
// the tests with its own run's CHAIN_* variables (chain/launch-agent.sh exports them), naming its real
// repository and runs dir, so every inherited CHAIN_* variable is dropped first.
import "./no-chain-env.mjs";
import { makeProject } from "./project.mjs";
import { hermeticEnv } from "./hermetic-env.mjs";

process.env.CHAIN_REPO_ROOT = makeProject({ prefix: "orbit-chain-" });
export const PROJECT = process.env.CHAIN_REPO_ROOT;

/** A child process's env: hermeticEnv (no inherited CHAIN_*), then the fixture project and `extra` on top. */
export const chainEnv = (extra = {}) => hermeticEnv({ CHAIN_REPO_ROOT: PROJECT, ORBIT_ACTIVATION_TOKEN: process.env.ORBIT_ACTIVATION_TOKEN, ...extra });
