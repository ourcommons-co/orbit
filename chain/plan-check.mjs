#!/usr/bin/env node
// plan-check.mjs: validate a batch plan for the batch orchestrator.
//
// A batch plan is a Markdown file whose YAML front matter says what a supervised chain
// of headless agents may do and in what units; its body is the unit brief unless
// `briefs.unit` names another file. The format is specified in docs/BATCH.md, and this file
// is its enforcement: run.mjs refuses to start a run on a plan this rejects.
//
// It also says whether a valid plan is inside the project's standing grant (chain.standingGrant
// in its Orbit config: a file and the terms that put a plan outside it), which start.mjs uses
// for such a plan when it has no grant of its own.
//
// The project is the repository the plan is checked in: CHAIN_REPO_ROOT when set, else the top
// level of the current directory's checkout. Its Orbit config names the default briefs, the
// standing grant, its extra stop codes and its branch types.
//
// The schema is strict. An unknown key is an error rather than ignored, so a typo such
// as `unit_caps` cannot silently fall back to a default limit.
//
// Usage:
//   node chain/plan-check.mjs <plan.md> [--root <repo>] [--json]      (orbit chain plan-check)
// Exit: 0 valid, 1 invalid (every error printed), 2 usage error or unreadable file.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { containedPath } from "../plugin/lib/paths.mjs";
import { loadProject, readConfig, topLevel } from "../plugin/lib/config.mjs";
import { TASK_ID } from "../ops/backlog_cli.mjs";
import { nativeEfforts } from '../lib/router/profiles.mjs';
import { BATCH_HARNESS_IDS, DEFAULT_HARNESS, HARNESSES, HARNESS_IDS, MODELS, acceptsModel, harness, metering, modelRow } from "./harnesses.mjs";

/** The project a chain runs in: CHAIN_REPO_ROOT, else the top level of the current directory's checkout. */
export const REPO_ROOT = process.env.CHAIN_REPO_ROOT ? path.resolve(process.env.CHAIN_REPO_ROOT) : topLevel(process.cwd()) ?? process.cwd();

/** Paths compare as text, including literal brackets and paths to files not yet created. */
export function surface(value, root = REPO_ROOT) {
  if (typeof value !== 'string') throw new Error('surface must be a string');
  const module = value.endsWith('/**'), name = module ? value.slice(0, -3) : value;
  if (!name || /[\\*?{}\x00-\x1f\x7f]/.test(name) || name.split('/').some(p => !p || p === '.' || p === '..')) throw new Error(`not a canonical surface: ${value}`);
  containedPath(root, name);
  return { name, module };
}

export const containsSurface = (a, b) => a.module ? (a.name === b.name || b.name.startsWith(`${a.name}/`)) : !b.module && a.name === b.name;
export const surfacesOverlap = (a, b) => containsSurface(a, b) || containsSurface(b, a);

/**
 * The chain section of the project's Orbit config, resolved: { briefs, standingGrant, stopCodes, prefixes,
 * supervisorModel, defaultProvider, orchestratorDoc }. A repository without one gets no briefs and no standing grant, so
 * every plan there must name its briefs and bring its own grant.
 */
export function chainConfig(root = REPO_ROOT) {
  let r = null, defaultProvider = DEFAULT_HARNESS;
  try {
    // Retain an invalid default for plan-check to reject, even if loadProject fails validation.
    // Monitoring callers still need the existing fallback for incomplete/unadopted projects.
    const configured = readConfig(root)?.chain?.defaultProvider;
    if (configured !== undefined) defaultProvider = configured;
    r = loadProject(root, { fromMain: false });
  } catch { /* not adopted or invalid; plan-check validates the provider below */ }
  const c = r?.chain ?? {};
  return {
    briefs: { agent: c.briefs?.agent ?? null, supervisor: c.briefs?.supervisor ?? null, backlogUnit: c.briefs?.backlogUnit ?? null, program: c.briefs?.program ?? null },
    standingGrant: c.standingGrant ?? null,
    programGrant: c.programGrant ?? null,
    stopCodes: c.stopCodes ?? [],
    prefixes: r?.prefixes ?? ["fix", "chore", "feat", "docs"],
    supervisorModel: c.supervisorModel ?? null,
    defaultProvider,
    programModel: c.programModel ?? c.supervisorModel ?? 'opus',
    orchestratorDoc: c.orchestratorDoc ?? null,
    headroom: c.headroom ?? {},
    transport: { nudge: c.transport?.nudge ?? false },
    launch: { subagents: c.launch?.subagents ?? 5, subagentDepth: c.launch?.subagentDepth ?? 1, processes: c.launch?.processes ?? 2000 },
    base: r?.base ?? "main",
  };
}
export const CHAIN = chainConfig();

export const DEFAULT_BRIEFS = Object.freeze({ agent: CHAIN.briefs.agent, supervisor: CHAIN.briefs.supervisor });
// The registry's defaults (chain/harnesses.mjs), under the names older callers import.
export const DEFAULT_MODEL = HARNESSES.claude.default_model;
export const DEFAULT_CODEX_MODEL = HARNESSES.codex.default_model;
/**
 * The dollar allowance a unit launch reserves from the program budget: the plan's per-agent budget for a
 * dollar-metered harness; nothing for a token-metered one, and nothing for a harness metered at its hosted provider
 * (its cap is the provider's and its cost unknown here, never an allowance drawn on the program's account).
 */
export const agentAllowance = plan => metering(plan.engine?.provider) === 'dollars' ? plan.limits.budget_usd_per_agent : 0;
// The project's standard unit brief for batches of ordinary backlog work (chain.briefs.backlogUnit), or null.
export const BACKLOG_UNIT_BRIEF = CHAIN.briefs.backlogUnit;

// The project's standing default grant for batch runs (chain.standingGrant): start.mjs uses it for a plan
// inside it that has no authorisation.md of its own. Its terms are what put a plan outside it; a project
// should pin them to its grant's wording in a test, so the two change together. Null without one.
export const STANDING_GRANT = CHAIN.standingGrant?.file ?? null;
export const STANDING_GRANT_TERMS = CHAIN.standingGrant
  ? Object.freeze({ exactly: Object.freeze({ ...(CHAIN.standingGrant.terms?.exactly ?? {}) }), atMost: Object.freeze({ ...(CHAIN.standingGrant.terms?.atMost ?? {}) }) })
  : null;

// Stop reason codes every run understands: the agent's and the supervisor's, then the project's own
// (chain.stopCodes). A plan's `stop.extra` adds its own codes and may not reuse these. The meaning of
// each is in docs/BATCH.md, "Stop rules".
export const ORBIT_STOP_CODES = Object.freeze([
  "stop-file", "unit-cap", "wall-clock", "plan-complete", "smoke-complete", "base-red", "base-pending",
  "coordinator-refused", "test-failure", "oom", "external", "budget", "recovery-complete",
  "second-crash", "hang", "launch-failed", "no-handover", "authorisation-missing", "operator", "usage-limit", "vendor-capacity",
]);
export const STANDARD_STOP_CODES = Object.freeze([...new Set([...ORBIT_STOP_CODES, ...CHAIN.stopCodes])]);

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
// A model id as a plan names it: a vendor id (claude-opus-5-5[1m], gpt-6.1-sol) or a host slug with one "/"
// (reflection/beam-1.0-501b-a23b, OpenRouter's); the harness rows decide which ids a provider accepts.
const MODEL_ID = /^[A-Za-z0-9.\-[\]]+(?:\/[A-Za-z0-9.\-[\]]+)?$/;
// The planner's routing reasons (docs/research/routing-evidence.md, "Routing ledger").
export const ROUTING_REASONS = Object.freeze(["quota", "operator", "default", "gate-trial", "capability"]);
const ROUTING_REASON = new RegExp(`^(?:${ROUTING_REASONS.join("|")})(?:: \\S.*)?$`);
const BRANCH_PREFIX = new RegExp(`^(${CHAIN.prefixes.join("|")})/`);

/** Split a plan's text into its YAML front matter and Markdown body. */
export function splitPlan(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text); // safety-allow: regular-expression match, no child process
  if (!match) return null;
  return { frontMatter: match[1], body: text.slice(match[0].length) };
}

/**
 * Validate a plan's text. Returns { ok, errors, plan } where `plan` is the normalised
 * front matter (defaults filled in, `briefs.unit` resolved) when ok, else null.
 * `planPath` is the plan's repo-relative path; `root` the directory paths resolve
 * against; `files: false` skips the checks that named files exist.
 */
export function checkPlan(text, options = {}) {
  const parsed = parsePlan(text);
  if (parsed.error) return { ok: false, errors: [parsed.error], plan: null };
  return checkPlanObject(parsed.frontMatter, parsed.body, options);
}

/** Parse a plan's text into { frontMatter (object), body }, or { error }. */
export function parsePlan(text) {
  const parts = splitPlan(text);
  if (!parts) return { error: "plan: must start with a YAML front matter block between --- lines" };
  let fm;
  try {
    fm = parseYaml(parts.frontMatter);
  } catch (e) {
    return { error: `front matter: not valid YAML (${e.message.split("\n")[0]})` };
  }
  if (!isObject(fm)) return { error: "front matter: must be a mapping" };
  return { frontMatter: fm, body: parts.body };
}

/** checkPlan for an already-parsed front matter object and body. */
export function checkPlanObject(fm, body, { planPath = null, root = REPO_ROOT, files = true,
  defaultProvider = chainConfig(root).defaultProvider, models = MODELS } = {}) {
  const errors = [];
  const err = (where, message) => errors.push(`${where}: ${message}`);
  const v = validator(err, root);
  v.keys("plan", fm, ["plan_version", "batch", "title", "briefs", "cursor", "handoff_log", "workspace", "authorisation", "limits", "handover", "stop", "engine", "units"]);
  if (fm.plan_version !== 1) err("plan_version", "must be 1");
  v.pattern("batch", fm.batch, SLUG, "a lowercase slug of 2-64 letters, digits and dashes");
  v.text("title", fm.title);

  const briefs = v.block("briefs", fm.briefs, ["agent", "supervisor", "unit", "read_first"], false) ?? {};
  const cursor = v.block("cursor", fm.cursor, ["path", "max_lines"]) ?? {};
  const workspace = v.block("workspace", fm.workspace, ["worktree", "branch"]) ?? {};
  const auth = v.block("authorisation", fm.authorisation, ["merge", "migrations", "mint", "production"]) ?? {};
  const limits = v.block("limits", fm.limits, ["unit_cap", "wall_clock_hours", "budget_usd_per_agent", "agent_minutes", "ack_timeout_minutes", "hang_minutes"]) ?? {};
  const handover = v.block("handover", fm.handover, ["pct", "max_lines"], false) ?? {};
  const stop = v.block("stop", fm.stop, ["extra"], false) ?? {};
  const engine = v.block("engine", fm.engine, ["provider", "model", "reasoning_effort", "model_provider", "reason"], false) ?? {};
  // A registry key with no BATCH unit (`batch: false`) is refused by name: the launcher has no branch for it.
  const batchProvider = (where, id) => HARNESS_IDS.includes(id) && !HARNESSES[id].batch
    ? err(where, `${id} has no BATCH unit (chain/harnesses.mjs): it runs from headless dispatch only`)
    : v.oneOf(where, id, BATCH_HARNESS_IDS);
  batchProvider('chain.defaultProvider', defaultProvider);
  const provider = engine.provider === undefined ? defaultProvider : engine.provider;
  batchProvider('engine.provider', provider);
  const row = harness(provider); // an invalid provider is already an error; its model is checked as Claude's, as before

  for (const key of ["agent", "supervisor", "unit"]) if (briefs[key] !== undefined) v.repoPath(`briefs.${key}`, briefs[key]);
  const readFirst = v.list("briefs.read_first", briefs.read_first ?? [], false);
  readFirst.forEach((p, i) => v.repoPath(`briefs.read_first[${i}]`, p));

  v.repoPath("cursor.path", cursor.path, ".md");
  if (cursor.max_lines !== undefined) v.int("cursor.max_lines", cursor.max_lines, 5, 200);
  if (fm.handoff_log !== undefined && fm.handoff_log !== null) v.repoPath("handoff_log", fm.handoff_log, ".md");

  for (const key of ["worktree", "branch"]) {
    const value = workspace[key];
    if (typeof value !== "string" || !value.includes("{unit}")) err(`workspace.${key}`, "must be a string containing {unit}");
  }
  if (typeof workspace.worktree === "string") v.repoPath("workspace.worktree", workspace.worktree.replaceAll("{unit}", "1"));
  if (typeof workspace.branch === "string") {
    const branch = workspace.branch.replaceAll("{unit}", "1");
    if (!BRANCH_PREFIX.test(branch)) err("workspace.branch", `must start with one of the project's branch types: ${CHAIN.prefixes.map((p) => `${p}/`).join(", ")}`);
    if (!/^[A-Za-z0-9._/{}-]+$/.test(workspace.branch)) err("workspace.branch", "may hold only letters, digits, '.', '_', '-', '/' and {unit}");
  }

  v.oneOf("authorisation.merge", auth.merge, ["none", "coordinator", "lander"]);
  v.oneOf("authorisation.migrations", auth.migrations, ["none", "additive", "destructive-staging"]);
  v.oneOf("authorisation.mint", auth.mint, ["none", "unattended"]);
  if (auth.production !== "never") err("authorisation.production", "must be \"never\": no batch may touch production");

  v.int("limits.unit_cap", limits.unit_cap, 1, 500);
  v.num("limits.wall_clock_hours", limits.wall_clock_hours, 72);
  v.num("limits.budget_usd_per_agent", limits.budget_usd_per_agent, 1000);
  if (limits.agent_minutes !== undefined) v.num('limits.agent_minutes', limits.agent_minutes, 4320);
  if (limits.ack_timeout_minutes !== undefined) v.int("limits.ack_timeout_minutes", limits.ack_timeout_minutes, 1, 60);
  if (limits.hang_minutes !== undefined) v.int("limits.hang_minutes", limits.hang_minutes, 5, 240);

  if (handover.pct !== undefined) v.int("handover.pct", handover.pct, 0, 95);
  if (handover.max_lines !== undefined) v.int("handover.max_lines", handover.max_lines, 10, 200);

  const extraStops = v.list("stop.extra", stop.extra ?? [], false);
  const stopCodes = new Set();
  extraStops.forEach((s, i) => {
    const where = `stop.extra[${i}]`;
    if (!isObject(s)) return err(where, "must be a mapping with code and when");
    v.keys(where, s, ["code", "when"]);
    if (v.pattern(`${where}.code`, s.code, SLUG, "a lowercase slug")) {
      if (STANDARD_STOP_CODES.includes(s.code)) err(`${where}.code`, `"${s.code}" is a standard stop code; extra codes must be new`);
      if (stopCodes.has(s.code)) err(`${where}.code`, `duplicate code "${s.code}"`);
      stopCodes.add(s.code);
    }
    v.text(`${where}.when`, s.when);
  });

  if (engine.model !== undefined && !(typeof engine.model === "string" && MODEL_ID.test(engine.model))) {
    err("engine.model", "must be a model id such as claude-opus-5-5[1m], or a host slug such as reflection/beam-1.0-501b-a23b");
  }
  if (typeof engine.model === 'string' && !acceptsModel(provider, engine.model, models)) err('engine.model', `must belong to engine.provider ${provider}: match its model_pattern or have a model row in chain/harnesses.mjs`);
  // The open-weight door: a plan selects the model's provider by the id its model row names, never an endpoint or
  // a key (those stay in the machine's Codex config); the launch passes the id on (chain/codex-agent.mjs).
  const model = engine.model ?? (Object.hasOwn(row.default_models_by_provider ?? {}, engine.model_provider)
    ? row.default_models_by_provider[engine.model_provider] : row.default_model), modelRowOf = modelRow(model, models, provider);
  if (engine.model_provider === undefined) {
    // A row-only id (outside the harness's pattern) is served by a custom provider: without the selection the launch
    // goes to the harness's own account with an id it does not serve (the research note's "fails open" flag).
    if (modelRowOf?.harness === provider && modelRowOf.provider !== null && !row.model_pattern.test(model)) err("engine.model_provider", `is required: ${model} enters ${provider} only through its model row, which names provider "${modelRowOf.provider}"`);
  } else {
    if (typeof engine.model_provider !== 'string' || !/^[A-Za-z0-9_-]+$/.test(engine.model_provider)) err('engine.model_provider', 'must be a provider id of letters, digits, "_" and "-"');
    else if (modelRowOf === null || modelRowOf.harness !== provider) err('engine.model_provider', `${model} has no model row for ${provider} in chain/harnesses.mjs, so no provider applies`);
    else if (modelRowOf.provider === null) err('engine.model_provider', `${model} runs on its harness's own account; its model row names no provider`);
    else if (modelRowOf.provider !== engine.model_provider && !(provider === 'antigravity' && modelRowOf.provider === 'google' && engine.model_provider === 'google-sub'))
      err('engine.model_provider', `must be "${modelRowOf.provider}", the provider ${model}'s model row names`);
  }
  if (engine.reasoning_effort !== undefined) {
    const efforts = provider === 'codex' ? nativeEfforts(provider, model) ?? row.effort_values : row.effort_values;
    if (!efforts.length) err('engine.reasoning_effort', `is only supported by ${HARNESS_IDS.filter(id => HARNESSES[id].effort_values.length).join(', ')}`);
    else v.oneOf('engine.reasoning_effort', engine.reasoning_effort, efforts);
  }
  // The routing reason (docs/research/routing-evidence.md, "Routing ledger"): why the planner chose this engine, kept
  // on the snapshot so the ledger's rows carry it (ops/backlog_cli.mjs actualsOf). The enum word, then an optional
  // ": detail" (the headroom reading, the operator's line).
  if (engine.reason !== undefined && !(typeof engine.reason === "string" && ROUTING_REASON.test(engine.reason))) {
    err("engine.reason", `must be one of ${ROUTING_REASONS.join(", ")}, optionally followed by ": <detail>"`);
  }

  const units = v.list("units", fm.units, true);
  if (Array.isArray(fm.units) && units.length === 0) err("units", "must list at least one unit");
  const unitIds = new Set();
  units.forEach((u, i) => {
    const where = `units[${i}]`;
    if (!isObject(u)) return err(where, "must be a mapping");
    v.keys(where, u, ["id", "title", "scope", "acceptance", "checks", "repeat"]);
    if (v.pattern(`${where}.id`, u.id, SLUG, "a lowercase slug")) {
      if (unitIds.has(u.id)) err(`${where}.id`, `duplicate unit id "${u.id}"`);
      unitIds.add(u.id);
    }
    v.text(`${where}.title`, u.title);
    const scope = v.block(`${where}.scope`, u.scope, ["tasks", "pool", "paths"]);
    if (scope) {
      const tasks = v.list(`${where}.scope.tasks`, scope.tasks ?? [], false);
      tasks.forEach((t, j) => v.pattern(`${where}.scope.tasks[${j}]`, t, TASK_ID, "a backlog id such as T-16XNWQF5DKMR or BF-16XNWQF5DKMR"));
      if (scope.pool !== undefined) v.text(`${where}.scope.pool`, scope.pool);
      v.list(`${where}.scope.paths`, scope.paths ?? [], false).forEach((p, j) => {
        v.text(`${where}.scope.paths[${j}]`, p);
        try { surface(p, root); } catch (e) { err(`${where}.scope.paths[${j}]`, e.message); }
      });
      if (tasks.length === 0 && scope.pool === undefined) err(`${where}.scope`, "must name tasks, a pool, or both");
    }
    const acceptance = v.list(`${where}.acceptance`, u.acceptance, true);
    if (Array.isArray(u.acceptance) && acceptance.length === 0) err(`${where}.acceptance`, "must list at least one criterion");
    acceptance.forEach((a, j) => v.text(`${where}.acceptance[${j}]`, a));
    v.list(`${where}.checks`, u.checks ?? [], false).forEach((c, j) => v.text(`${where}.checks[${j}]`, c));
    if (u.repeat !== undefined && typeof u.repeat !== "boolean") err(`${where}.repeat`, "must be true or false");
    if (u.repeat === true && i !== units.length - 1) err(`${where}.repeat`, "only the last unit may repeat");
  });

  const unitBriefIsPlan = briefs.unit === undefined;
  if (unitBriefIsPlan && !/^## \S/m.test(body)) {
    err("body", "without briefs.unit the plan body is the unit brief and needs at least one '## ' section");
  }

  const resolvedBriefs = {
    agent: briefs.agent ?? DEFAULT_BRIEFS.agent,
    supervisor: briefs.supervisor ?? DEFAULT_BRIEFS.supervisor,
    unit: briefs.unit ?? planPath,
    read_first: readFirst,
  };
  for (const key of ["agent", "supervisor"]) {
    if (!resolvedBriefs[key]) err(`briefs.${key}`, "is required: the project's Orbit config names no default (chain.briefs)");
  }
  if (files && errors.length === 0) {
    const named = [["briefs.agent", resolvedBriefs.agent], ["briefs.supervisor", resolvedBriefs.supervisor], ["briefs.unit", briefs.unit]];
    readFirst.forEach((p, i) => named.push([`briefs.read_first[${i}]`, p]));
    for (const [where, p] of named) if (p && !existsSync(path.join(root, p))) err(where, `${p} does not exist under ${root}`);
  }
  if (errors.length) return { ok: false, errors, plan: null };

  return {
    ok: true,
    errors: [],
    plan: {
      plan_version: 1,
      batch: fm.batch,
      title: fm.title,
      briefs: resolvedBriefs,
      unit_brief_is_plan: unitBriefIsPlan,
      cursor: { path: cursor.path, max_lines: cursor.max_lines ?? 40 },
      handoff_log: fm.handoff_log ?? null,
      workspace: { worktree: workspace.worktree, branch: workspace.branch },
      authorisation: { merge: auth.merge, migrations: auth.migrations, mint: auth.mint, production: "never" },
      limits: {
        unit_cap: limits.unit_cap,
        wall_clock_hours: limits.wall_clock_hours,
        budget_usd_per_agent: limits.budget_usd_per_agent,
        ...(row.time_limited || limits.agent_minutes !== undefined ? { agent_minutes: limits.agent_minutes ?? 60 } : {}),
        ack_timeout_minutes: limits.ack_timeout_minutes ?? 10,
        hang_minutes: limits.hang_minutes ?? 45,
      },
      handover: { pct: handover.pct ?? 35, max_lines: handover.max_lines ?? 60 },
      stop: { extra: extraStops.map((s) => ({ code: s.code, when: s.when })) },
      engine: { provider, model,
        ...(engine.reasoning_effort !== undefined ? { reasoning_effort: engine.reasoning_effort } : {}),
        ...(engine.model_provider !== undefined ? { model_provider: engine.model_provider } : {}),
        ...(engine.reason !== undefined ? { reason: engine.reason } : {}) },
      units: units.map((u) => ({
        id: u.id,
        title: u.title,
        scope: { tasks: u.scope.tasks ?? [], pool: u.scope.pool ?? null, paths: u.scope.paths ?? [] },
        acceptance: u.acceptance,
        checks: u.checks ?? [],
        repeat: u.repeat === true,
      })),
    },
  };
}

/**
 * Why a checked plan (checkPlan's normalised `plan`, defaults filled in) is outside the standing
 * grant, one phrase per term it breaks: [] when the plan is inside it.
 */
export function standingGrantProblems(plan) {
  if (!STANDING_GRANT_TERMS) return ["the project has no standing grant (chain.standingGrant)"];
  const at = (key) => key.split(".").reduce((o, k) => o?.[k], plan);
  return [
    ...Object.entries(STANDING_GRANT_TERMS.exactly).filter(([k, want]) => at(k) !== want).map(([k, want]) => `${k} is ${at(k)}, not ${want}`),
    ...standingGrantLimitProblems(plan),
  ];
}

/** Only the standing grant's atMost terms a checked plan breaks: what still applies in yolo. [] with no standing grant. */
export function standingGrantLimitProblems(plan, terms = STANDING_GRANT_TERMS) {
  if (!terms) return [];
  const at = (key) => key.split(".").reduce((o, k) => o?.[k], plan);
  return Object.entries(terms.atMost ?? {}).filter(([k, most]) => !(at(k) <= most)).map(([k, most]) => `${k} ${at(k)} is above ${most}`);
}

/**
 * The plan unit that run unit `n` works on. Unit numbers are 1-based plan positions;
 * a repeating last unit absorbs every number past the list. Null when the plan has no
 * unit n, which is the `plan-complete` stop.
 */
export function unitEntryFor(plan, n) {
  if (!Number.isInteger(n) || n < 1) return null;
  const last = plan.units[plan.units.length - 1];
  if (n <= plan.units.length) return plan.units[n - 1];
  return last.repeat ? last : null;
}

function isObject(x) {
  return x !== null && typeof x === "object" && !Array.isArray(x);
}

function validator(err, root) {
  return {
    keys(where, obj, allowed) {
      for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(`${where}.${k}`, `unknown key (allowed: ${allowed.join(", ")})`);
    },
    block(where, value, allowed, required = true) {
      if (value === undefined || value === null) {
        if (required) err(where, "is required");
        return null;
      }
      if (!isObject(value)) {
        err(where, "must be a mapping");
        return null;
      }
      this.keys(where, value, allowed);
      return value;
    },
    list(where, value, required) {
      if (value === undefined || value === null) {
        if (required) err(where, "is required");
        return [];
      }
      if (!Array.isArray(value)) {
        err(where, "must be a list");
        return [];
      }
      return value;
    },
    text(where, value) {
      if (typeof value !== "string" || value.trim() === "") err(where, "must be a non-empty string");
    },
    pattern(where, value, re, what) {
      if (typeof value !== "string" || !re.test(value)) {
        err(where, `must be ${what}`);
        return false;
      }
      return true;
    },
    oneOf(where, value, allowed) {
      if (!allowed.includes(value)) err(where, `must be one of ${allowed.join(", ")}`);
    },
    int(where, value, min, max) {
      if (!Number.isInteger(value) || value < min || value > max) err(where, `must be an integer from ${min} to ${max}`);
    },
    num(where, value, max) {
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > max) err(where, `must be a number above 0 and at most ${max}`);
    },
    repoPath(where, value, ext) {
      if (typeof value !== "string" || value.trim() === "") return err(where, "must be a repo-relative path");
      if (path.isAbsolute(value) || value.split(/[\\/]/).includes("..")) return err(where, "must be repo-relative, without '..'");
      try { containedPath(root, value); } catch (e) { return err(where, e.message); }
      if (ext && !value.endsWith(ext)) err(where, `must end in ${ext}`);
    },
  };
}

function main(argv) {
  let file = null;
  let root = REPO_ROOT;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") root = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--json") json = true;
    else if (!file && !argv[i].startsWith("--")) file = argv[i];
    else return usage(`unknown argument ${argv[i]}`);
  }
  if (!file) return usage("give the plan file");
  let text;
  try {
    text = readFileSync(path.resolve(root, file), "utf8");
  } catch (e) {
    process.stderr.write(`plan-check: cannot read ${file}: ${e.message}\n`);
    return 2;
  }
  const planPath = path.relative(root, path.resolve(root, file)).split(path.sep).join("/");
  const result = checkPlan(text, { planPath, root });
  if (json) process.stdout.write(`${JSON.stringify(result)}\n`);
  else if (result.ok) {
    const outside = standingGrantProblems(result.plan);
    process.stdout.write(`plan-check: ok: ${result.plan.batch}, ${result.plan.units.length} unit(s)${result.plan.units.at(-1).repeat ? ", last repeats" : ""}\n` +
      `standing grant: ${outside.length ? `outside it (${outside.join("; ")}): the run needs its own grant` : `inside it (${STANDING_GRANT})`}\n`);
  }
  else process.stderr.write(`plan-check: ${file} is not a valid batch plan:\n${result.errors.map((e) => `  - ${e}`).join("\n")}\n`);
  return result.ok ? 0 : 1;
}

function usage(message) {
  process.stderr.write(`plan-check: ${message}\nusage: orbit chain plan-check <plan.md> [--root <repo>] [--json]\n`);
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
