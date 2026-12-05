// A stand-in for `codex debug prompt-input`, the seedling's policy check (ops/brainstorm.mjs codexEffectivePolicy).
// Its text follows what codex-cli 0.166.0 prints: tests/brainstorm-codex-walls.test.mjs checks the parser against the
// real CLI where one is installed.

export const SANDBOX_TEXT = {
  'workspace-write': 'The sandbox permits reading files, and editing files in `cwd` and `writable_roots`. Editing files in other directories requires approval.',
  'read-only': 'The sandbox only permits reading files.',
  'danger-full-access': 'No filesystem sandboxing - all commands are permitted.',
};

/** The permissions block Codex renders for a policy. */
export function permissionsBlock({ sandbox = 'workspace-write', approval = 'never', network = true, roots = [], denied = [] } = {}) {
  const rootLine = roots.length === 1 ? ` The writable root is \`${roots[0]}\`.`
    : roots.length ? ` The writable roots are ${roots.map((r) => `\`${r}\``).join(', ')}.` : null;
  return [
    '<permissions instructions>',
    `Filesystem sandboxing defines which files can be read or written. \`sandbox_mode\` is \`${sandbox}\`: ${SANDBOX_TEXT[sandbox] ?? ''} Network access is ${network ? 'enabled' : 'restricted'}.`,
    ...(approval === 'never' ? ['Approval policy is currently never. Do not provide the `sandbox_permissions` for any reason, commands will be rejected.'] : []),
    ...(rootLine ? [rootLine] : []),
    ...(denied.length ? ['## Denied filesystem reads', 'The active permission profile denies reading these paths/globs.',
      ...denied.map((d) => `- ${d.includes('*') ? 'glob' : 'path'} \`${d}\``)] : []),
    '</permissions instructions>',
  ].join('\n');
}

/** The JSON `codex debug prompt-input` prints, carrying that block in a developer message. */
export const promptInput = (block) => JSON.stringify([
  { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'You are Codex.' }, { type: 'input_text', text: block }] },
  { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>\n</environment_context>' }] },
]);

/**
 * Source lines for a fake codex: it answers `debug prompt-input` with the profile its own -c words name, as the real
 * CLI does when nothing replaces that profile (its writable roots, denied reads and network switch), after the items given (a tool list, say). A fake that models something
 * else answers before these lines run.
 */
export const policyStub = (items = []) => `if (process.argv.includes('prompt-input')) {
  const word = process.argv.find((a) => /^permissions\\.[^.]+\\.filesystem=/.test(a)) ?? '';
  const pairs = [...word.matchAll(/("(?:[^"\\\\]|\\\\.)*")="(write|deny)"/g)].map((m) => [JSON.parse(m[1]), m[2]]);
  const pick = (mode) => pairs.filter(([, m]) => m === mode).map(([p]) => p).sort();
  const block = ${permissionsBlock.toString()};
  const SANDBOX_TEXT = ${JSON.stringify(SANDBOX_TEXT)};
  // network: on only where the words switch it on (a profile extending :read-only has it off)
  const network = process.argv.some((a) => /^permissions\.[^.]+\.network\.enabled=true$/.test(a));
  const text = block({ network, roots: pick('write'), denied: pick('deny') });
  process.stdout.write(JSON.stringify([...${JSON.stringify(items)}, { type: 'message', role: 'developer', content: [{ type: 'input_text', text }] }]));
  process.exit(0);
}
`;
export const POLICY_STUB = policyStub();
