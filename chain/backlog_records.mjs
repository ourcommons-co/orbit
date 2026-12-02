// backlog_records.mjs: Orbit's default reader of a project's backlog records for the chain pre-flight
// (ready.mjs), used when the project's adapter exports no loadBacklogRecords.
//
// It reads every *.md file under the backlog folder, open and archived, and takes the YAML front matter
// between the leading `---` lines: id, optional title, status, owner, depends_on, kind, spec and acceptance_criteria, and points
// when the file has them. A file without front matter, or without an id, is skipped. The title lets Program status
// explain the tasks it names; the Router's launch ledger reads kind and points (lib/router/launch-ledger.mjs).
import { readdirSync, readFileSync, lstatSync } from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { taskIdsIn } from "../ops/backlog_cli.mjs";

/** The front matter of one task file, or null. */
export function frontMatter(text) {
  const source = String(text).replaceAll('\r\n', '\n');
  if (!source.startsWith('---\n')) return null;
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(source); // safety-allow: regular-expression match, no child process
  if (!m) throw new Error('unterminated backlog front matter');
  const fm = parseYaml(m[1]);
  if (!fm || typeof fm !== 'object' || Array.isArray(fm)) throw new Error('backlog front matter must be a mapping');
  if (fm.depends_on !== undefined && !Array.isArray(fm.depends_on)) throw new Error('depends_on must be a list');
  return fm;
}

/** Every record under dir as [{ id, title?, status, owner, depends_on, kind, spec?, acceptance_criteria }]; [] when the folder is missing. */
export function loadBacklogRecords(dir, { typedWaits = false } = {}) {
  const out = [];
  const walk = (d) => {
    let names;
    try { names = readdirSync(d); } catch (e) { if (e.code === 'ENOENT' && d === dir) return; throw e; }
    for (const n of names) {
      const p = path.join(d, n);
      const st = lstatSync(p);
      if (st.isSymbolicLink()) throw new Error(`backlog symlink is not a task: ${p}`);
      if (st.isDirectory()) walk(p);
      else if (n.endsWith(".md")) {
        const fm = frontMatter(readFileSync(p, "utf8"));
        if (fm?.id) out.push({ id: String(fm.id), ...(typeof fm.title === 'string' && fm.title.trim() ? { title: fm.title } : {}),
          status: fm.status ?? null, owner: fm.owner ?? null, depends_on: Array.isArray(fm.depends_on) ? fm.depends_on.map(String) : [],
          ...(typedWaits && Object.hasOwn(fm, 'waits_for') ? { waits_for: fm.waits_for } : {}),
          ...(fm.tags === undefined ? {} : { tags: Array.isArray(fm.tags) ? fm.tags.filter(t => typeof t === 'string').map(t => t.toLowerCase()) : [] }),
          kind: fm.kind ?? null, ...(fm.blocks === undefined ? {} : { blocks: fm.blocks }),
          ...(fm.critical === undefined ? {} : { critical: fm.critical }), ...(fm.origin === undefined ? {} : { origin: fm.origin }),
          ...(fm.points === undefined ? {} : { points: fm.points }),
          ...(fm.spec === undefined ? {} : { spec: fm.spec }),
          acceptance_criteria: Array.isArray(fm.acceptance_criteria) ? fm.acceptance_criteria : [] });
      }
    }
  };
  walk(dir);
  return out;
}

/** The task ids named in branch and folder names: <type code>-<12 letters or digits> (bf-…, t-…), upper-cased. */
export function extractTaskIds(...names) {
  return [...new Set(names.flatMap((n) => taskIdsIn(n)))];
}
