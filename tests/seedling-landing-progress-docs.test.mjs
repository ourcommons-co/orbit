import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { operatorHelp } from '../lib/operator-help.mjs';

test('Seedling help and menu explain the handoff, verified result, recovery and reopen command', () => {
  const menu = readFileSync(new URL('../docs/OPS-MENU.md', import.meta.url), 'utf8');
  for (const text of [menu, operatorHelp('wt')]) {
    for (const pattern of [/safe to close/i, /officially in the backlog/i, /awaits review/i, /--progress/, /NOT LANDED/]) {
      assert.match(text, pattern);
    }
  }
  assert.match(menu, /node "\$ORBIT_HOME\/ops\/seedling_land\.mjs" --main "\$ORBIT_MAIN" --progress/);
  for (const path of ['tests/seedling-landing-progress.test.mjs', 'tests/seedling-landing-progress-docs.test.mjs']) {
    assert.ok(menu.includes(path));
  }
  const fragment = readFileSync(new URL('../changelog.d/en-mw1gtuir0vho.md', import.meta.url), 'utf8');
  assert.match(fragment, /verified merge.*Close the tab.*background/s);
});
