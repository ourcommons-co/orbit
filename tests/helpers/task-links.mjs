// CI-only compatibility for frozen task files; Markdown renderers do not apply these fallbacks.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { taskPath, TASK_FILE } from '../../ops/backlog_cli.mjs';

const slug = s => s.toLowerCase().replace(/[`*_~]/g, '').replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');

/** Resolve a local link as written first, then try historical task locations. */
export function resolveTaskLink(file, href, root) {
  const source = resolve(root, file);
  const [path, anchor] = href.split('#');
  const target = path ? resolve(dirname(source), path) : source;
  if (existsSync(target)) return { target, anchor };
  const currentTask = candidate => {
    const rel = relative(join(root, 'backlog'), candidate).split(sep).join('/');
    const task = /^(?:archive\/)?([^/]+\.md)$/.exec(rel);
    return task && TASK_FILE.test(task[1]) ? taskPath(task[1].slice(0, -3), root) : null;
  };
  const current = currentTask(target);
  if (current) return { target: current, anchor };
  const sourceRel = relative(join(root, 'backlog', 'archive'), source);
  if (TASK_FILE.test(sourceRel) && path && !isAbsolute(path)) {
    const legacy = resolve(root, 'backlog', path);
    if (existsSync(legacy)) return { target: legacy, anchor };
    const legacyTask = currentTask(legacy);
    if (legacyTask) return { target: legacyTask, anchor };
  }
  return { target, anchor };
}

/** Report broken local inline Markdown targets/anchors with their source and original link text. */
export function localMarkdownErrors(file, root) {
  const text = readFileSync(resolve(root, file), 'utf8')
    .replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
  const errors = [];
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const href = match[1];
    if (/^(?:https?:|mailto:)/.test(href)) continue;
    const { target, anchor } = resolveTaskLink(file, href, root);
    const context = `${relative(root, resolve(root, file))}: ${match[0]}`;
    if (!existsSync(target)) errors.push(`${context}: broken local link ${href}`);
    else if (statSync(target).isDirectory()) {
      if (anchor) errors.push(`${context}: directory link cannot carry anchor ${href}`);
    } else if (anchor) {
      const headings = [...readFileSync(target, 'utf8').matchAll(/^#+ (.+)$/gm)].map(h => slug(h[1]));
      if (!headings.includes(anchor)) errors.push(`${context}: missing heading anchor ${href}`);
    }
  }
  return errors;
}
