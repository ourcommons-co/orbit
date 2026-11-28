// A fake osascript standing in for Ghostty at the process boundary of the Aristotle bar tests. It keeps the
// live terminal ids in ARISTOTLE_GHOSTTY_STATE (JSON {terminals: [...], next: n}), logs every call it answers
// to ARISTOTLE_GHOSTTY_LOG, and answers the three scripts the bar sends: existence, a split under a tab that
// runs a command, and a new tab that runs a command. Anything else is refused, as an unknown script would be.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
const argv = process.argv.slice(2);
const lines = [], args = [];
for (let i = 0; i < argv.length; i++) { if (argv[i] === '-e') lines.push(argv[++i]); else args.push(argv[i]); }
const script = lines.join('\n');
const stateFile = process.env.ARISTOTLE_GHOSTTY_STATE, log = process.env.ARISTOTLE_GHOSTTY_LOG;
const state = stateFile && existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { terminals: [], next: 1 }; // safety-allow: the stand-in's own state, written by its earlier run, which exited
const save = () => writeFileSync(stateFile, JSON.stringify(state));
const record = entry => { if (log) appendFileSync(log, JSON.stringify(entry) + '\n'); };
if (script.includes('exists (terminal id')) { record({ kind: 'exists', id: args[0] }); console.log(state.terminals.includes(args[0]) ? 'true' : 'false'); process.exit(0); }
if (script.includes('new_split:down')) {
  if (!state.terminals.includes(args[0])) { console.error('execution error: parent terminal not found'); process.exit(1); }
  const id = `split-${state.next++}`; state.terminals.push(id); save();
  record({ kind: 'split', parent: args[0], id, command: args[1] });
  console.log(id); process.exit(0);
}
if (script.includes('new tab in front window')) {
  const id = `tab-${state.next++}`; state.terminals.push(id); save();
  record({ kind: 'tab', id, cwd: args[0], title: args[1], command: args[2] });
  console.log(id); process.exit(0);
}
record({ kind: 'unknown', script, args });
console.error('execution error: unknown script'); process.exit(1);
