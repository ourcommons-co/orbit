// Passive skill observations from a headless run's events.jsonl.
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { jsonLines } from '../../chain/codex.mjs';
import { segments } from '../../plugin/lib/rule-guard.mjs';

const MARKS = ['router: ', 'PreToolUse:Skill hook error: '];

function fileSkill(file) {
  if (typeof file !== 'string' || basename(file) !== 'SKILL.md') return null;
  const name = basename(dirname(file));
  return name && name !== '.' && name !== '..' ? name : null;
}

// Codex exec reports the shell command and exit code. Recognize direct reads with literal operands.
// Restrict shell operators so a successful fallback, redirected write or quoted mention cannot count.
function commandReads(command) {
  if (typeof command !== 'string' || !command.includes('SKILL.md')) return [];
  const outer = segments(command);
  if (outer.length === 1) {
    const [shell, flag, body, ...extra] = outer[0];
    if (['sh', 'bash', 'zsh'].includes(basename(shell)) && ['-c', '-lc'].includes(flag) && !extra.length) command = body ?? '';
  }
  command = command.replace(/\$(?:\{(?:HOME|ORBIT_HOME)\}|HOME|ORBIT_HOME)(?=\/)/g, '~');
  if (/[;|&<>$`()*?\n]/.test(command)) return [];
  const [words] = segments(command);
  if (!words) return [];
  const [program, ...args] = words;
  switch (basename(program)) {
    case 'cat': break;
    case 'head': case 'tail':
      if (args[0] === '-n' && /^\d+$/.test(args[1])) args.splice(0, 2);
      break;
    case 'sed':
      if (args[0] !== '-n' || !/^\d+(?:,\d+)?p$/.test(args[1])) return [];
      args.splice(0, 2);
      break;
    default: return [];
  }
  if (args[0] === '--') args.shift();
  else if (args.some(arg => arg.startsWith('-'))) return [];
  return args.map(fileSkill).filter(Boolean);
}

function toolSkills(name, input) {
  if (name === 'Skill' && typeof input?.skill === 'string') return [input.skill.trim().replace(/^\//, '')].filter(Boolean);
  if (['Read', 'view_file', 'read_file'].includes(name)) {
    return [fileSkill(input?.file_path ?? input?.AbsolutePath ?? input?.Path ?? input?.TargetFile ?? input?.path)].filter(Boolean);
  }
  return name === 'Bash' ? commandReads(input?.command) : [];
}

function count(map, key, fields) {
  const row = map.get(key);
  if (row) row.count++;
  else map.set(key, { ...fields, count: 1 });
}

/** Count only completed reads and calls. Result text is used only for Claude's guard refusal reason. */
export function skillEvidence(text) {
  const asked = new Map(), refusals = new Map(), loads = new Map();
  const loaded = skills => { for (const skill of skills) count(loads, skill, { skill }); };
  for (const event of jsonLines(text)) {
    for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
      if (event.type === 'assistant' && block?.type === 'tool_use' && block.id) {
        const skills = toolSkills(block.name, block.input);
        if (skills.length || block.name === 'Skill') asked.set(block.id, { name: block.name, skills });
      }
      if (event.type !== 'user' || block?.type !== 'tool_result') continue;
      const call = asked.get(block.tool_use_id);
      if (!call) continue;
      asked.delete(block.tool_use_id);
      if (!block.is_error) loaded(call.skills);
      else if (call.name === 'Skill') {
        const said = typeof block.content === 'string' ? block.content : [block.content].flat().map(c => c?.text ?? '').join('');
        const mark = MARKS.find(m => said.includes(m));
        if (!mark) continue;
        const skill = call.skills[0] ?? '(none)';
        const reason = said.slice(said.indexOf(mark) + mark.length).replace(`Skill ${skill}: `, '').replace(/\s+/g, ' ').trim();
        count(refusals, `${skill}\n${reason}`, { skill, reason });
      }
    }
    const item = event.item;
    if (event.type === 'item.completed' && item?.type === 'command_execution' && item.exit_code === 0 && item.status !== 'failed') {
      loaded(commandReads(item.command));
    }
    const managed = event.params?.item;
    if (event.method === 'item/completed' && managed?.type === 'commandExecution' && managed.status === 'completed' && managed.exitCode === 0) {
      loaded(commandReads(managed.command));
    }
    const step = event.step_update;
    if (event.event === 'step_update' && step?.step_type === 'tool' && step.state === 'DONE' && !step.tool_info?.error) {
      const { name, parameters, output } = step.tool_info ?? {};
      if (name === 'run_command') {
        if (typeof output === 'string' && /^Command exited with code 0\.$/m.test(output.split('Command output:')[0])) loaded(commandReads(parameters?.CommandLine));
      } else loaded(toolSkills(name, parameters));
    }
  }
  return { skill_loads: [...loads.values()], ...(refusals.size ? { refused_skills: [...refusals.values()] } : {}) };
}

export const skillRefusals = text => skillEvidence(text).refused_skills ?? [];

/** Old and unfinished runs may have only the event stream. A missing stream supplies no evidence. */
export function refusedSkills(file) {
  try { return skillEvidence(readFileSync(file, 'utf8')); }
  catch (e) { return e.code === 'ENOENT' ? {} : { refused_skills_error: `${file}: ${e.code ?? e.message}` }; }
}

export const refusalText = (r) => `${r.skill}${r.count > 1 ? ` (${r.count} times)` : ''}: ${r.reason}`;
