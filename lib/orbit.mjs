#!/usr/bin/env node
import { writeAtomic, withLock } from "../plugin/lib/state.mjs";
// orbit.mjs: the file edits install.sh needs JSON or TOML for. Each command looks first, prints
// one status word (ok, would, set, manual:<why>) and writes only when something differs, so a
// second install.sh run changes nothing. --check never writes.
//
//   node lib/orbit.mjs settings <template.json> <settings.json> [--check]
//       Merge the template's keys into Claude's settings.json; every other key is left alone.
//   node lib/orbit.mjs missing-plugins <installed_plugins.json> <settings template.json>
//       Print, one per line, the plugins the template enables that are not installed.
//   node lib/orbit.mjs has-mcp <.claude.json> <name>
//       Print yes when a user-scope MCP server of that name is registered, else no.
//   node lib/orbit.mjs has-marketplace <known_marketplaces.json> <name> <directory>
//       Print yes when Claude knows a marketplace of that name served from that directory, else no.
//   node lib/orbit.mjs codex-notify <config.toml> <notifier path> [--check]
//       Make Codex's top-level notify line run the notifier, chaining any program it ran before.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Write through a temp file and rename, so an interrupted run never leaves half a file. A symlinked
 * file (dotfiles repos) is written at its target, and the file keeps its mode: Claude's settings and
 * Codex's config are 0600, and a new file starts 0600 too.
 */


/** target with every key of template set to the template's value, objects merged key by key. */
export function mergeInto(target, template) {
  const out = { ...target };
  for (const [k, v] of Object.entries(template)) {
    out[k] = isObject(v) && isObject(out[k]) ? mergeInto(out[k], v) : v;
  }
  return out;
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function settings(templateFile, settingsFile, check) {
  return check ? settingsUnlocked(templateFile, settingsFile, check) : withLock(`${settingsFile}.orbit-lock`, () => settingsUnlocked(templateFile, settingsFile, check));
}

function settingsUnlocked(templateFile, settingsFile, check) {
  const template = readJson(templateFile);
  const current = readJson(settingsFile, {});
  const merged = mergeInto(current, template);
  // A merge can reorder keys, so compare with keys sorted rather than as text.
  if (sameJson(sortKeys(merged), sortKeys(current))) return "ok";
  if (check) return "would";
  writeAtomic(settingsFile, `${JSON.stringify(merged, null, 2)}\n`);
  return "set";
}

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (!isObject(v)) return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
}

export function missingPlugins(installedFile, templateFile) {
  const installed = readJson(installedFile, {}).plugins ?? {};
  const enabled = Object.entries(readJson(templateFile).enabledPlugins ?? {}).filter(([, on]) => on).map(([id]) => id);
  return enabled.filter((id) => !installed[id]);
}

export function hasMcp(claudeJson, name) {
  return Boolean(readJson(claudeJson, {}).mcpServers?.[name]);
}

export function hasMarketplace(knownFile, name, dir) {
  const src = readJson(knownFile, {})[name]?.source;
  return Boolean(src && src.source === "directory" && resolve(src.path ?? "") === resolve(dir));
}

// One-line notify at column 0 with nothing after it, the only shape this edits. [ \t] rather than
// \s, which would also match the newline and the blank line after it.
const NOTIFY_RE = /^notify[ \t]*=[ \t]*(\[.*\])[ \t]*$/m;
const ANY_NOTIFY_RE = /^[ \t]*notify[ \t]*=/m;
const tomlString = (s) => JSON.stringify(s); // TOML basic strings share JSON's escapes for paths

/** The new config text, or null when the notify line already runs the notifier. Throws on a line it cannot read. */
export function codexNotify(text, notifier) {
  const m = NOTIFY_RE.exec(text); // safety-allow: regular-expression match, no child process
  // Top-level keys must come before the first [table].
  const firstTable = text.search(/^[ \t]*\[/m);
  const top = firstTable === -1 ? text : text.slice(0, firstTable);
  // Any other notify shape (a multi-line list, a trailing comment, an indented key): adding a second
  // notify would make the file invalid TOML (a duplicate key), so leave it to a person.
  if (ANY_NOTIFY_RE.test(top) && !(m && m.index < top.length)) {
    throw new Error("the notify line is not a one-line list: edit it by hand");
  }
  if (m && (firstTable === -1 || m.index < firstTable)) {
    let argv;
    try {
      argv = JSON.parse(m[1]);
    } catch {
      throw new Error("the notify line is not a plain list of strings: edit it by hand");
    }
    if (!Array.isArray(argv) || argv.some((a) => typeof a !== "string")) throw new Error("the notify line is not a list of strings: edit it by hand");
    if (argv[0] === notifier) return null;
    const next = argv.length ? [notifier, "--chain", ...argv] : [notifier];
    return text.replace(NOTIFY_RE, `notify = [${next.map(tomlString).join(", ")}]`);
  }
  // No top-level notify (a table's own notify key is not Codex's): add one above everything.
  return `notify = [${tomlString(notifier)}]\n${text}`;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const check = rest.includes("--check");
  const args = rest.filter((a) => a !== "--check");
  switch (cmd) {
    case "settings":
      return settings(args[0], args[1], check);
    case "missing-plugins":
      return missingPlugins(args[0], args[1]).join("\n");
    case "has-mcp":
      return hasMcp(args[0], args[1]) ? "yes" : "no";
    case "has-marketplace":
      return hasMarketplace(args[0], args[1], args[2]) ? "yes" : "no";
    case "codex-notify": {
      const [file, notifier] = args;
      let next;
      try {
        next = codexNotify(readFileSync(file, "utf8"), notifier);
      } catch (err) {
        return `manual:${err.message}`;
      }
      if (next === null) return "ok";
      if (check) return "would";
      writeAtomic(file, next);
      return "set";
    }
    default:
      throw new Error(`unknown command ${cmd ?? "(none)"}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const out = main(process.argv.slice(2));
    if (out) process.stdout.write(`${out}\n`);
  } catch (err) {
    process.stderr.write(`orbit.mjs: ${err.message}\n`);
    process.exit(1);
  }
}
