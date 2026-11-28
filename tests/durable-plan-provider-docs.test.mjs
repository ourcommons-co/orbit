import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { operatorHelp } from '../lib/operator-help.mjs';
import { codexFixture } from './helpers/durable-plan-codex-fixture.mjs';
const doc = readFileSync('docs/DURABLE-PLAN.md', 'utf8').split('## Codex adapter')[1];

test('provider guide pins actual version/help, native opt-in, supported trust and separate goal authority', () => {
  for (const text of ['codex-cli 0.166.0', 'tools.update_plan', 'enabled = true', 'features', 'hooks = true', 'codex --help',
    'codex exec --help', '--ignore-user-config', 'config/read', 'hooks/list', '/goal', 'budget', 'continuation',
    'never creates, resumes', 'Mirror', 'unqualified', 'native plan approval', 'not dispatch permission',
    'https://learn.chatgpt.com/docs/hooks', 'rust-v0.166.0']) assert.ok(doc.includes(text), text);
  assert.match(operatorHelp('plan'), /codex-capability.*never installs or trusts/);
});

test('provider guide pins stable mapping, routing revalidation, lifecycle and exact bounded qualification counts', () => {
  for (const text of ['[orbit-step:<canonical-id>]', 'never title matching', 'tombstones', 'needs_revision', 'needs_revalidation',
    'qualification', 'capabilities', 'authority', 'availability', '4096 UTF-8 bytes', '18,422', '9,088', 'output 62',
    '30-second', '60-second', 'not a new interactive reliability rate', 'assertion', 'fallback only']) assert.ok(doc.includes(text), text);
});

test('documented capability command runs as a real child without installing configuration', t => {
  const f = codexFixture(t);
  const p = f.cli(['codex-capability', '--json'], undefined, f.worktree, f.env);
  assert.equal(p.status, 0, p.stderr);
  const data = JSON.parse(p.stdout);
  assert.equal(data.capability.version, 'codex-cli 0.166.0');
  assert.deepEqual(Object.keys(data.proposed_project_hooks.hooks).sort(), ['PostToolUse', 'SessionStart', 'UserPromptSubmit']);
  assert.match(readFileSync('CHANGELOG.md', 'utf8').split('## [Unreleased]')[1].split('\n## ')[0], /codex-capability/);
});
