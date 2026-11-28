// skill-refusals.mjs: the Skill calls the delegation guard refused in one headless Claude run, read from the event stream
// its run folder keeps (events.jsonl). The drain report shows them (docs/DRAIN.md, "The report"): a refused skill fails
// nothing by itself, so nothing else would say a lane worked without it.
import { readFileSync } from 'node:fs';

// The guard's own words, or the failure Claude blocks the call on when the guard gives none (a crash, a timeout).
const MARKS = ['router: ', 'PreToolUse:Skill hook error: '];

/** `[{ skill, reason, count }]`, in the order first refused: one row per skill and reason. Torn lines are skipped. */
export function skillRefusals(text) {
  const asked = new Map(), rows = new Map();
  for (const line of String(text).split('\n')) {
    if (!line.includes('"Skill"') && !MARKS.some((m) => line.includes(m))) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    for (const block of Array.isArray(event?.message?.content) ? event.message.content : []) {
      if (block?.type === 'tool_use' && block.name === 'Skill') asked.set(block.id, String(block.input?.skill ?? '(none)').trim().replace(/^\//, ''));
      if (block?.type !== 'tool_result' || !block.is_error || !asked.has(block.tool_use_id)) continue;
      const said = typeof block.content === 'string' ? block.content : [block.content].flat().map((c) => c?.text ?? '').join('');
      const mark = MARKS.find((m) => said.includes(m));
      if (!mark) continue;
      const skill = asked.get(block.tool_use_id), reason = said.slice(said.indexOf(mark) + mark.length).replace(`Skill ${skill}: `, '').replace(/\s+/g, ' ').trim();
      const row = rows.get(`${skill}\n${reason}`) ?? { skill, reason, count: 0 };
      rows.set(`${skill}\n${reason}`, { ...row, count: row.count + 1 });
    }
  }
  return [...rows.values()];
}

/** A run folder's refusals: `{ refused_skills }`, `{ refused_skills_error }` when its event log cannot be read, or {}. */
export function refusedSkills(file) {
  try {
    const rows = skillRefusals(readFileSync(file, 'utf8'));
    return rows.length ? { refused_skills: rows } : {};
  } catch (e) { return e.code === 'ENOENT' ? {} : { refused_skills_error: `${file}: ${e.code ?? e.message}` }; }
}

export const refusalText = (r) => `${r.skill}${r.count > 1 ? ` (${r.count} times)` : ''}: ${r.reason}`;
