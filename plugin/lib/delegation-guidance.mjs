// delegation-guidance.mjs: the one delegation text every model Orbit runs is given (T-MW30UA9DTRKH), and the child-route
// vocabulary the harness registry's rows use (chain/harnesses.mjs `guidance`, `child_route`, `routed_child_route`).
// The text is harness-neutral: only its closing sentence, the child route, differs, and that comes from the
// session's row, so no harness is told to use a tool it lacks. It promises no cheaper model, which holds only under a
// routed launch. Delivery per row: `session-hook` (Claude: plugin/hooks/operations-list.mjs, inside BYTE_BUDGET of
// plugin/lib/operations.mjs), `agents-block` (Codex: the managed block in ~/.codex/AGENTS.md, lib/codex-agents.mjs),
// `brief` (Mirror and Antigravity: the dispatch brief, ops/dispatch_headless.mjs and ops/mirror_dispatch.mjs). Whether
// a session follows it is measured from use (T-MW30UAPFFGWB), not proven by the text being there. This module lives in
// the plugin and imports nothing, since the plugin's hooks run from a copy without the rest of the checkout.
// Spec: tests/delegation-guidance.test.mjs.

/** The text: every rule the operator settled (2026-11-05), about 60 words. */
export const DELEGATION_GUIDANCE = "Delegating: stay inline by default. With many turns left, hand big output to a child for a short conclusion. Name what it must return, with evidence; keep the writing yourself. One child at a time unless independent. Heavy runs go through `orbit load run`. Check claims you will act on. Script exact repeats.";

/** The child route of a session that has none it may use. */
export const STAY_INLINE = "none: stay inline";
/** Claude Code's own subagents; in a routed launch without a child grant the Router's guard sets their model. */
export const AGENT_TOOL = "native: the Agent tool";
/** A Codex session's own sub-agents, which a Codex build or model may not offer, and every routed launch removes. */
export const CODEX_SUBAGENTS = "native: Codex sub-agents, where your tools offer them";
/** A registered Router parent: its delegation section, in its brief or session, gives the steps (lib/router/children.mjs). */
export const ROUTER_PARENT = "managed: `orbit router child`";

/** The deliveries a harness row may name, each with the entry point that carries it. */
export const DELIVERIES = Object.freeze({
  "session-hook": "plugin/hooks/operations-list.mjs",
  "agents-block": "lib/codex-agents.mjs",
  brief: "ops/dispatch_headless.mjs, ops/mirror_dispatch.mjs",
});

/** `ORBIT_DELEGATION_GUIDANCE=off` opts a machine out at every delivery: the hook, the Codex block (at the next update), briefs. */
export const OPT_OUT = "ORBIT_DELEGATION_GUIDANCE";
export const guidanceOff = (env = process.env) => String(env?.[OPT_OUT] ?? "").trim().toLowerCase() === "off";

/** Whether `value` is a child route: 'none: stay inline', or a 'native:' or 'managed:' route with its name. */
export const isChildRoute = (value) => value === STAY_INLINE || (typeof value === "string" && /^(native|managed): \S/.test(value));

/** What a harness row lacks for the guidance: a known delivery and both child routes. Empty when it has them. */
export function guidanceProblems(row) {
  const problems = [];
  if (!Object.hasOwn(DELIVERIES, row?.guidance ?? "")) problems.push(`guidance must be one of ${Object.keys(DELIVERIES).join(", ")}, not ${JSON.stringify(row?.guidance)}`);
  for (const key of ["child_route", "routed_child_route"]) {
    if (!isChildRoute(row?.[key])) problems.push(`${key} must be '${STAY_INLINE}' or a 'native:' or 'managed:' route, not ${JSON.stringify(row?.[key])}`);
  }
  return problems;
}

/** The text with its closing child-route sentence. */
export function renderDelegationGuidance(route) {
  if (!isChildRoute(route)) throw new Error(`not a child route: ${JSON.stringify(route)}`);
  const sentence = route === STAY_INLINE ? "No child route exists here: stay inline." : `Child route here: ${route.replace(/^\w+: /, "")}.`;
  return `${DELEGATION_GUIDANCE} ${sentence}`;
}

/** The route a session on `row` has: a registered parent's managed steps, else the row's routed or ordinary route. */
export const childRoute = (row, { routed = false, parent = false } = {}) => parent ? ROUTER_PARENT : routed ? row.routed_child_route : row.child_route;

/**
 * The guidance a dispatch brief carries for a launch on `row`, or null when the session's own delivery already says
 * it: a `brief` row always gets it; an `agents-block` row only when the launch's route differs from the block's (a
 * routed Codex worker runs under its own CODEX_HOME, so the brief is all it reads); a `session-hook` row never, since
 * its hook reads the launch's environment. None at all when `env` opts out.
 */
export function briefGuidance(row, { routed = false, parent = false, env = process.env } = {}) {
  if (row.guidance === "session-hook" || guidanceOff(env)) return null;
  const route = childRoute(row, { routed, parent });
  if (row.guidance !== "brief" && route === row.child_route) return null;
  return renderDelegationGuidance(route);
}

/** `brief` with its launch's guidance appended after a blank line, or unchanged when there is none. */
export function withGuidance(brief, row, options = {}) {
  const text = briefGuidance(row, options);
  return text ? `${brief.trimEnd()}\n\n${text}\n` : brief;
}
