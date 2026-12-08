import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { textCols } from '../ops/markdown_view.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VIEW = join(ROOT, 'ops/ops_view.sh');
const plain = s => s.replace(/\x1b\[[0-9;]*m/g, '');
function fixture(t) {
  const c = mkdtempSync(join(tmpdir(), 'ops-sections-'));
  t.after(() => rmSync(c, { recursive: true, force: true }));
  const run = (args, env = {}) => {
    const r = spawnExited('sh', [VIEW, ...args], { cwd: c, encoding: 'utf8', env: hermeticEnv({ ORBIT_BASE: 'release', ORBIT_MAIN: join(c, 'checkout'), HOME: c,
      OPS_LIST_COLUMNS: '', OPS_LIST_LINES: '', ...env,
    }) });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const rows = (env = {}) => run(['rows', '3', '0', 'on', '2', '', '', '', '', '', c], env);
  return { c, run, rows };
}
const work = ['__pm__', '__backlog__', '__brainstorm__', '__einstein__', '__aristotle__', '__bugbash__', '__drain__', '__unblock__'];
const maintain = ['__pull__', '__worktrees__', '__mq__', '__refresh__', '__diagrams__', '__stranded__', '__update__', '__rollback__'];
const config = ['__tokens__', '__load__', '__keep_awake__', '__terminal__', '__yolo__'];
const ids = s => s.trimEnd().split('\n').map(l => l.split('\t')[0]);

test('grouped rows preserve every action, conditionals and opaque attention rows without writing fixtures', t => {
  const { c, rows } = fixture(t);
  writeFileSync(join(c, 'update.row'), '7 0 100 2026.11.04-2');
  writeFileSync(join(c, 'yolo.row'), 'off');
  const want = ['__sep_home__', '__home__', '__sep_work__', ...work, '__sep_maintain__', ...maintain, '__sep_config__', ...config];
  assert.deepEqual(ids(rows()), want);
  writeFileSync(join(c, 'for_you.rows'), '');
  assert.deepEqual(ids(rows()), want);
  const opaque = '__attention_fixture__\t\x1b[33m✋  waiting $(touch nope)+abort\x1b[0m\n';
  writeFileSync(join(c, 'for_you.rows'), opaque);
  const digest = () => readdirSync(c).sort().map(f => [f, readFileSync(join(c, f), 'utf8')]);
  const before = digest();
  const out = rows();
  assert.deepEqual(ids(out), [...want.slice(0, 2), '__sep_for_you__', '__attention_fixture__', ...want.slice(2)]);
  assert.ok(out.includes(opaque), 'attention formatting is owned by its producer');
  assert.deepEqual(digest(), before, 'the view writes nothing');
});

test('section keys move without accepting and skip unavailable first rows', t => {
  const { c, rows, run } = fixture(t);
  writeFileSync(join(c, 'unavailable'), '__pm__\tpm\n__backlog__\tbacklog\n');
  writeFileSync(join(c, 'show-unavailable'), '');
  const out = rows();
  assert.match(plain(out), /BACKLOG.*unavailable: backlog/);
  writeFileSync(join(c, 'menu.on'), out);
  assert.equal(run(['pick', c, '1']), 'pos(2)\n');
  assert.equal(run(['pick', c, '2']), 'pos(6)\n');
  for (const [key, id] of [['3', '__pull__'], ['4', '__tokens__']]) {
    assert.equal(run(['pick', c, key]), `pos(${ids(out).indexOf(id) + 1})\n`);
  }
  assert.equal(run(['pick', c, '0']), '');
});

test('40/60/80-column rows fit and align icons; the header is centred and loader has no filler', t => {
  const { c, rows, run } = fixture(t);
  for (const width of [40, 60, 80]) {
    const out = rows({ OPS_LIST_COLUMNS: String(width), NO_COLOR: '1' });
    assert.doesNotMatch(out, /\x1b|··/);
    for (const row of out.trimEnd().split('\n')) assert.ok(textCols(row.split('\t')[1]) <= width, row);
    for (const [id, label] of [['__pull__', 'PULL'], ['__load__', 'LOAD'], ['__einstein__', 'EINSTEIN'], ['__aristotle__', 'ARISTOTLE'], ['__bugbash__', 'BUGBASH'], ['__brainstorm__', 'SEEDLING']]) {
      const line = out.split('\n').find(l => l.startsWith(id + '\t')).split('\t')[1];
      assert.equal(textCols(line.slice(0, line.indexOf(label))), 6, line);
    }
    const header = plain(run(['header'], { OPS_LIST_COLUMNS: String(width) })).trimEnd().split('\n');
    const asset = readFileSync(join(ROOT, 'assets/wordmark.txt'), 'utf8').trimEnd().split('\n');
    assert.equal(header[0].indexOf(asset[0]), Math.floor((width - textCols(asset[0])) / 2));
  }
  assert.match(plain(rows()), /PULL release · 3 behind origin\/release · ~\/checkout/);
  assert.doesNotMatch(run(['pane', c, '__backlog__']), /it fills in by itself/);
});

test('dividers use role colours and one whole spacer only when all rows fit', t => {
  const { c, rows } = fixture(t);
  writeFileSync(join(c, 'for_you.rows'), '__attention_fixture__\twaiting\n');
  const out = rows({ OPS_LIST_COLUMNS: '60', OPS_LIST_LINES: '50' });
  assert.equal(ids(out).filter(id => id.startsWith('__spacer_')).length, 4);
  assert.match(out, /\x1b\[1;38;2;247;118;142mFOR YOU/);
  assert.match(out, /\x1b\[1;38;2;122;162;247mWORK/);
  assert.match(out, /\x1b\[38;2;59;66;97m─/);
  assert.match(out, /\x1b\[1;38;2;125;207;255m2/);
  assert.ok(!ids(rows({ OPS_LIST_LINES: '10' })).some(id => id.startsWith('__spacer_')));
});

test('footer preserves active help while trimming optional hints, omits inactive help', t => {
  const { run } = fixture(t);
  assert.equal(run(['keys', '100']).trim(), 'enter run,1-4 section,a activity,esc terminal');
  assert.equal(run(['keys', '100', '1']).trim(), 'enter run,1-4 section,? keys & glossary,a activity,esc terminal');
  for (const width of [40, 60, 80]) {
    const keys = run(['keys', String(width), '1']).trim();
    assert.ok(keys.includes('?'));
    assert.ok(textCols('↑↓ move · ' + keys.replaceAll(',', ' · ')) <= width);
  }
  assert.equal(run(['keys', '35', '1']).trim(), 'enter run,?');
});

test('navigation uses the displayed snapshot, skips boundary/consecutive separators and guards activation', t => {
  const { c, run } = fixture(t);
  const snapshot = join(c, 'displayed');
  writeFileSync(snapshot, ['__sep_work__\tWORK', '__spacer_work__\t ', '__backlog__\tBACKLOG',
    '__sep_maintain__\tMAINTAIN', '__sep_config__\tCONFIG', '__tokens__\tTOKENS', '__sep_end__\tend'].join('\n'));
  writeFileSync(join(c, 'menu.on'), '__wrong__\tunpublished snapshot\n');
  const nav = (mode, id, pos, action = '') => run(['navigate', c, mode, id, String(pos), snapshot], { FZF_ACTION: action });
  assert.equal(nav('focus', '__sep_work__', 1), 'pos(3)\n');
  assert.equal(nav('focus', '__sep_config__', 5, 'up'), 'pos(3)\n');
  assert.equal(nav('focus', '__sep_maintain__', 4, 'down'), 'pos(6)\n');
  assert.equal(nav('focus', '__sep_end__', 7, 'last'), 'pos(6)\n');
  assert.equal(nav('focus', '__removed__', 4, 'reload'), 'pos(6)\n');
  assert.equal(nav('focus', '__removed__', 99, 'reload'), 'pos(3)\n');
  for (const id of ['__sep_work__', '__spacer_work__', '__removed__', ')+execute(touch nope)']) {
    assert.equal(nav('accept', id, 1), '');
  }
  assert.equal(nav('accept', '__backlog__', 3), 'accept\n');
  writeFileSync(join(c, 'unavailable'), '__backlog__\tbacklog\n');
  assert.equal(nav('accept', '__backlog__', 3), '');
  assert.equal(nav('focus', '__backlog__', 3), '', 'unavailable rows remain inspectable');
});

test('focus (the cursor path, sh and awk) gives the same positions as navigation over the displayed snapshot', t => {
  const { c, run } = fixture(t);
  const snapshot = join(c, 'displayed');
  writeFileSync(snapshot, ['__sep_work__\tWORK', '__spacer_work__\t ', '__backlog__\tBACKLOG',
    '__sep_maintain__\tMAINTAIN', '__sep_config__\tCONFIG', '__tokens__\tTOKENS', '__sep_end__\tend'].join('\n'));
  writeFileSync(join(c, 'menu.on'), '__wrong__\tunpublished snapshot\n');
  const focus = (id, pos, action = '') => run(['focus', c, id, String(pos), snapshot], { FZF_ACTION: action });
  assert.equal(focus('__sep_work__', 1), 'pos(3)\n');
  assert.equal(focus('__sep_config__', 5, 'up'), 'pos(3)\n');
  assert.equal(focus('__sep_maintain__', 4, 'down'), 'pos(6)\n');
  assert.equal(focus('__sep_end__', 7, 'last'), 'pos(6)\n');
  assert.equal(focus('__spacer_work__', 2, 'page-up'), 'pos(3)\n', 'nothing above: the other way');
  assert.equal(focus('__backlog__', 3), '', 'an action row: nothing');
  writeFileSync(join(c, 'unavailable'), '__backlog__\tbacklog\n');
  assert.equal(focus('__backlog__', 3), '', 'unavailable rows remain inspectable');
  assert.doesNotMatch(readFileSync(VIEW, 'utf8').match(/^focus\(\) \{[\s\S]*?^\}/m)[0], /node/, 'the handler starts no node');
});

// The focus binding is the cursor path (docs/OPS-MENU.md, interaction budgets): ops_view.sh focus, sh and awk over the
// displayed snapshot, never node; tests/ops-latency.test.mjs times it and pins that its handler starts no node.
test('zsh wiring protects every activation route and uses current displayed rows', () => {
  const source = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  assert.match(source, /--track --id-nth=1/);
  assert.match(source, /enter,double-click:transform/);
  assert.match(source, /focus:transform\(\$view focus \$\{\(q\)c\} \{1\} \\"\\\$FZF_POS\\" \{\*f\}\)/, 'the focus binding is ops_view.sh focus (sh and awk, no node: ops-latency)');
  assert.doesNotMatch(source, /focus:transform\(\$view navigate/, 'never the node transform per cursor move');
  assert.match(source, /load:transform\(\$view restore/);
  assert.match(source, /for n in \{1\.\.4\}/);
  assert.match(source, /\{\*f\}/);
  assert.match(source, /__sep_\*\|__spacer_\*\) return 0/);
  assert.doesNotMatch(source, /main checkout:|for n in \{1\.\.9\}|0:transform:.* pick/);
});

test('tick recovery stores IDs as data, load resolves its own snapshot, and consumes stale recovery', t => {
  const { c, run } = fixture(t), old = join(c, 'displayed');
  writeFileSync(old, '__sep_for_you__\tFOR YOU\n__a__\tA\n__b__\tB\n__sep_work__\tWORK\n__backlog__\tBACKLOG\n__tokens__\tTOKENS\n');
  writeFileSync(join(c, 'menu.on'), '__sep_work__\tWORK\n__backlog__\tBACKLOG\n__tokens__\tTOKENS\n');
  writeFileSync(join(c, 'menu.gen'), '2');
  writeFileSync(join(c, 'menu.seen'), '1');
  assert.equal(run(['tick', c, '__b__', old]), `reload-sync(cat '${c}/menu.on')\n`);
  assert.equal(readFileSync(join(c, 'menu.restore'), 'utf8'), '__backlog__\n');
  const loaded = join(c, 'loaded');
  writeFileSync(loaded, '__sep_for_you__\tFOR YOU\n__c__\tC\n__sep_work__\tWORK\n__backlog__\tBACKLOG\n__tokens__\tTOKENS\n');
  assert.equal(run(['restore', c, '__tokens__', '5', loaded]), 'pos(4)\n');
  assert.ok(!existsSync(join(c, 'menu.restore')));
  writeFileSync(join(c, 'menu.restore'), '__gone__');
  assert.equal(run(['restore', c, '__c__', '2', loaded]), 'pos(4)\n', 'lost target falls back to WORK');
  writeFileSync(join(c, 'menu.restore'), '__stale__');
  run(['prepare_reload', c, '__backlog__', old]);
  assert.ok(!existsSync(join(c, 'menu.restore')), 'retained identity clears any stale recovery');
});
