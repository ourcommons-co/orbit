#!/usr/bin/env node
// dry-agent.mjs: the stub implementation agent `launch-agent.sh --dry-run` starts in place
// of `claude -p`. It performs the agent brief's chain duties exactly as a real agent is
// told to, through run.mjs main in-process (ack, unit events, boundary, handover or
// stop and summary), and does no unit work: no worktree, no git, no backlog, no network.
// That lets a whole run be exercised end to end without a model (run.test.mjs).
//
// Env from the launcher: CHAIN_RUN_ID, CHAIN_UNIT, CHAIN_SESSION_ID, CHAIN_RUNS_DIR.
// Test knobs: CHAIN_DRY_PCT (the context % it reports, default 100, so it hands over at
// every boundary a real agent would), CHAIN_DRY_CRASH=<unit> (exit 1 without a
// terminal event on the first attempt at that unit, to exercise recovery) and
// CHAIN_DRY_GUARD=1 (start a stand-in for this session's cozempic guard, a process whose
// command line reads `cozempic guard <session>`, for the launcher's guard watch to stop).

import { releaseStartup } from '../lib/activation-entry.mjs';
import { closeSync, existsSync, mkdtempSync, writeFileSync, writeSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from 'node:timers/promises';

// The launcher fixes CHAIN_REPO_ROOT before this process starts. plan-check binds it at import.
import { main as runMain } from "./run.mjs";

releaseStartup();

const fastLaunch = process.argv[2] === '--launch';
const [model, budget, agentLog, modelProvider] = process.argv.slice(3);
const runId = process.env.CHAIN_RUN_ID;
const firstUnit = Number(process.env.CHAIN_UNIT);
let unit = firstUnit;
const pct = Number(process.env.CHAIN_DRY_PCT ?? 100);
const agentOut = text => fastLaunch ? writeFileSync(agentLog, text, { flag: 'a' }) : process.stdout.write(text);

async function run(...args) {
  let stdout = '', stderr = '';
  const out = process.stdout.write, err = process.stderr.write;
  // This dedicated stub issues commands sequentially; never share this capture with concurrent work.
  process.stdout.write = chunk => { stdout += chunk; return true; };
  process.stderr.write = chunk => { stderr += chunk; return true; };
  let status;
  try { status = await runMain(args); }
  finally { process.stdout.write = out; process.stderr.write = err; }
  if (status !== 0) throw new Error(`run.mjs ${args[0]} failed: ${stderr}`);
  return stdout.trim();
}
const log = (event, fields) => run("log", runId, event, "--json", JSON.stringify({ ...fields, dry_run: true }));

async function act() {
  // A file barrier lets lifecycle tests observe a live worker without racing a short dry run.
  if (process.env.CHAIN_DRY_RELEASE_FILE) {
    const deadline = Date.now() + 60_000;
    while (!existsSync(process.env.CHAIN_DRY_RELEASE_FILE)) {
      if (Date.now() >= deadline) throw new Error('dry agent release barrier timed out');
      await sleep(20);
    }
  }
  // Report the actual inherited limits, as on the held real-launch probe.
  const procs = spawnSync("bash", ["-c", "ulimit -u"], { encoding: "utf8" }).stdout?.trim() || "unknown";
  agentOut(`dry-agent: limits subagents=${process.env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS} subagent_depth=${process.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH} processes=${procs}\n`);
  if (process.env.CHAIN_DRY_GUARD === "1") {
    spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)", "cozempic", "guard", process.env.CHAIN_SESSION_ID], { detached: true, stdio: "ignore" }).unref();
    // A real guard starts at SessionStart, long before the agent exits. Wait until the stand-in's
    // command line is visible to pgrep (on a slow macOS runner it lags the spawn), or the launcher's
    // last look after this short stub exits can miss it and report guard=none.
    const guard = `cozempic guard ${process.env.CHAIN_SESSION_ID}`;
    const probeEnv = { ...process.env, LC_ALL: 'C' }; // Match ASCII without decoding unrelated argv as UTF-8.
    for (let i = 0; i < 50 && spawnSync("pgrep", ["-f", guard], { env: probeEnv }).status !== 0; i += 1) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }

  const dir = path.join(process.env.CHAIN_RUNS_DIR, runId);
  const firstAttempt = !existsSync(path.join(dir, `ack-${unit}.json`));
  await run("ack", runId, "--goal", `dry run of unit ${unit}: exercise the chain mechanics without unit work`);
  if (process.env.CHAIN_DRY_CRASH === String(unit) && firstAttempt) throw new Error("simulated crash");

  let completed = 0;
  const cost = Number(process.env.CHAIN_DRY_PROGRAM_COST ?? 0);
  for (;;) {
    const gate = JSON.parse(await run("boundary", runId, "--unit", String(unit)));
    if (gate.action === "stop") {
      await run("stop", runId, "--unit", String(unit), "--reason", gate.reason);
      break;
    }
    await log("unit-start", { unit, plan_unit: gate.plan_unit });
    await log("unit-end", { unit, pr: null, merge_sha: null, closed: [], routed: [], cost_usd: ++completed * cost });
    await log("context", { unit, pct });
    const end = JSON.parse(await run("boundary", runId, "--unit", String(unit), "--pct", String(pct)));
    if (end.action === "stop") {
      await run("stop", runId, "--unit", String(unit), "--reason", end.reason);
      break;
    }
    if (end.action === "continue") {
      unit = end.next_unit;
      continue;
    }
    const body = path.join(mkdtempSync(path.join(tmpdir(), "dry-handover-")), "body.md");
    writeFileSync(body, `Dry run: unit ${unit} did no work. Nothing is open for unit ${end.next_unit} to finish.\n`);
    await run("handover", runId, String(end.next_unit), "--body-file", body);
    await log("handover-ready", { unit, next_unit: end.next_unit });
    break;
  }
}

if (fastLaunch) {
  try {
    // Publication is the gate: no stub duty precedes it, even when logging is slow or refused.
    await log('agent-launched', { unit, pid: process.pid, budget_usd: Number(budget), model,
      ...(modelProvider ? { model_provider: modelProvider } : {}),
      ...(process.env.CHAIN_BRIEFS_JSON ? { briefs: JSON.parse(process.env.CHAIN_BRIEFS_JSON) } : {}),
      ...(process.env.CHAIN_CLI_VERSION_JSON ? { cli_version: JSON.parse(process.env.CHAIN_CLI_VERSION_JSON) } : {}) });
    writeSync(3, 'published\n'); closeSync(3);
    // Publish the receipt now so the supervisor can enforce the ack deadline while awaiting exit.
    console.log(`pid=${process.pid} session=${process.env.CHAIN_SESSION_ID} guard=none log=${agentLog} boundary=${process.env.CHAIN_LAUNCH_BOUNDARY ?? 'skipped'} subagents=${process.env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS} subagent_depth=${process.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH} processes=${process.env.ORBIT_CHAIN_PROCESSES}`);
  } catch (e) {
    console.error(e.message);
    console.error('launch-agent: launch was not logged; agent was not released');
    process.exit(1);
  }
  // A published stub that fails remains a launched agent; the supervisor decides recovery from its events.
  try { await act(); }
  catch (e) { agentOut(`dry-agent: ${e.message}\n`); }
  try { await log('guard-checked', { unit: firstUnit, guard: 'none' }); }
  catch { console.error('launch-agent: WARNING: guard-checked was not logged'); }
} else {
  try { await act(); }
  catch (e) { console.error(`dry-agent: ${e.message}`); process.exitCode = 1; }
}
