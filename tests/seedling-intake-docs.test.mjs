import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { checkIntent, readIntent } from '../lib/seedling-intake.mjs';

const root = join(import.meta.dirname, '..');
const read = path => readFileSync(join(root, path), 'utf8');

test('documented coverage and opt-out match the rendered record and checker', () => {
  const guide = read('docs/OPS-MENU.md').split('**The adaptive brief**')[1].split('**Socrates.**')[0];
  const adapter = read('docs/ADAPTER.md').split('## Seedling briefs')[1].split("## A project's CI workflow")[0];
  const fragment = read('changelog.d/en-mw1gtt08voev.md');
  for (const doc of [guide, adapter]) {
    for (const concept of [/freestyle capture/i, /intent clarification/, /research route/, /proportionate investigation/,
      /qualification \/ mint/, /host handoff/, /seedling-intake/, /not.*(?:semantic quality|model.*compliance)/s,
      /not an enforced mint gate|neither is an enforced mint gate/, /read-only/, /not-run\/unavailable|unavailable\/not-run/,
      /impact.*urgency/s, /failing-before\/passing-after/, /launch contract/]) assert.match(doc.replace(/\s+/g, ' '), concept);
  }
  assert.match(adapter, /return a complete custom string from `brainstormBrief`/);
  assert.match(adapter, /omitting the export keeps Orbit's default/);
  assert.match(fragment, /next `orbit update`/);
  assert.match(fragment, /opt out.*adapter `brainstormBrief\(ctx\)`/);
  assert.match(guide, /Explicit selection.*friction/s);
  assert.match(guide, /Automatic recognition.*misclassify/s);
  for (const agent of ['claude', 'codex']) {
    const brief = renderBrief({ agent, topic: 'Fixture', sha: 'abc', note: '/fixture/idea.md', main: '/fixture/project', ops: '/fixture/orbit/ops' });
    const record = readIntent(brief);
    assert.equal(checkIntent(record).researchReady, true, 'documented unknown targets are covered for research');
    assert.equal(checkIntent(record).mayMint, false, 'the starter record does not silently qualify');
    record.problem = { state: 'known', value: 'Visible issue', source: 'conversation' };
    record.verdict = { status: 'ready', reason: 'Proposed' };
    assert.equal(checkIntent(record).mayMint, false, 'a ready label does not resolve missing intent');
    assert.match(brief, /eight sections and Project\/Provider\/Session\/Launch\/Backlog worktree metadata/);
    assert.match(brief, /read-only aid, not an enforced mint gate/);
    assert.match(brief, /adapter may replace this brief/);
  }
});
