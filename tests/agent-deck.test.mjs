import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync, existsSync, readFileSync, symlinkSync, statSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { deckScript, compileDeck, ORBIT_HOME } from '../lib/adopt.mjs';
import { spawnExited } from './helpers/child-status.mjs';

/** A scratch Orbit checkout holding the deck script (and the mark, given its bytes), and an osacompile stub that
 * writes the generic applet icon into the bundle, as the real one does. */
function deckFixture(t, icon = null) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-deck-icon-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const orbit = join(dir, 'orbit');
  mkdirSync(join(orbit, 'ops'), { recursive: true });
  copyFileSync(join(ORBIT_HOME, 'ops/agent-deck.applescript'), join(orbit, 'ops/agent-deck.applescript'));
  if (icon !== null) { mkdirSync(join(orbit, 'assets')); writeFileSync(join(orbit, 'assets/mark.icns'), icon); }
  const osacompile = join(dir, 'osacompile');
  writeFileSync(osacompile, '#!/bin/sh\nmkdir -p "$2/Contents/Resources" && printf generic > "$2/Contents/Resources/applet.icns"\n', { mode: 0o755 });
  const app = join(dir, 'Agent Deck.app');
  return { orbit, app, applet: join(app, 'Contents/Resources/applet.icns'), stamp: join(app, 'Contents/Resources/orbit-deck.sha256'),
    opts: { home: dir, orbit, env: { ORBIT_OSACOMPILE: osacompile, ORBIT_DECK_APP: app } } };
}
const project = { main: '/repo/a', worktrees: '/repo/a-wt' };

test('compileDeck gives Agent Deck Orbit\'s mark, and a changed mark recompiles the deck', t => {
  const f = deckFixture(t, 'mark-v1');
  assert.equal(compileDeck(project, f.opts), 'set');
  assert.equal(readFileSync(f.applet, 'utf8'), 'mark-v1', 'the mark replaces the generic applet icon');
  assert.equal(compileDeck(project, f.opts), 'ok', 'an unchanged script and mark report ok');
  writeFileSync(join(f.orbit, 'assets/mark.icns'), 'mark-v2');
  assert.equal(compileDeck(project, { ...f.opts, check: true }), 'would', 'the mark is part of the content hash');
  assert.equal(readFileSync(f.applet, 'utf8'), 'mark-v1', '--check writes nothing');
  assert.equal(compileDeck(project, f.opts), 'set');
  assert.equal(readFileSync(f.applet, 'utf8'), 'mark-v2');
});

test('the mark wins over osacompile\'s asset catalog, and a signed applet is re-signed after the bundle changes', t => {
  const f = deckFixture(t, 'mark-v1');
  // As the real osacompile does: an asset catalog named by CFBundleIconName (which macOS prefers over
  // CFBundleIconFile) and an ad-hoc signature sealing the Resources folder.
  writeFileSync(f.opts.env.ORBIT_OSACOMPILE, `#!/bin/sh
r="$2/Contents/Resources"; mkdir -p "$r" "$2/Contents/_CodeSignature"
printf generic > "$r/applet.icns"; printf catalog > "$r/Assets.car"
printf '<plist version="1.0">\\n<dict>\\n\\t<key>CFBundleIconFile</key>\\n\\t<string>applet</string>\\n\\t<key>CFBundleIconName</key>\\n\\t<string>applet</string>\\n\\t<key>CFBundleName</key>\\n\\t<string>Agent Deck</string>\\n</dict>\\n</plist>\\n' > "$2/Contents/Info.plist"
`);
  const signed = join(f.app, '..', 'signed');
  const codesign = join(f.app, '..', 'codesign');
  writeFileSync(codesign, `#!/bin/sh\n[ -f "${f.stamp}" ] && printf '%s\\n' "$*" > "${signed}"\n`, { mode: 0o755 });
  const env = { ...f.opts.env, ORBIT_CODESIGN: codesign };
  assert.equal(compileDeck(project, { ...f.opts, env }), 'set');
  assert.equal(readFileSync(f.applet, 'utf8'), 'mark-v1');
  assert.equal(existsSync(join(f.app, 'Contents/Resources/Assets.car')), false, 'the catalog would hide the mark');
  const plist = readFileSync(join(f.app, 'Contents/Info.plist'), 'utf8');
  assert.doesNotMatch(plist, /CFBundleIconName/);
  assert.match(plist, /<key>CFBundleIconFile<\/key>\n\t<string>applet<\/string>\n\t<key>CFBundleName<\/key>/);
  assert.equal(readFileSync(signed, 'utf8').trim(), `--force --sign - ${f.app}`, 're-signed once the icon and stamp are in');

  const failing = deckFixture(t, 'mark-v1');
  writeFileSync(failing.opts.env.ORBIT_OSACOMPILE, '#!/bin/sh\nmkdir -p "$2/Contents/Resources" "$2/Contents/_CodeSignature"\n');
  writeFileSync(codesign, '#!/bin/sh\necho "bad bundle" >&2; exit 1\n', { mode: 0o755 });
  assert.throws(() => compileDeck(project, { ...failing.opts, env: { ...failing.opts.env, ORBIT_CODESIGN: codesign } }), /codesign failed: bad bundle/);
  assert.equal(existsSync(failing.stamp), false, 'a deck whose signing failed is compiled again next time');
});

test('without assets/mark.icns the deck compiles as today, with the generic icon and the script-only hash', t => {
  const f = deckFixture(t);
  assert.equal(compileDeck(project, f.opts), 'set');
  assert.equal(readFileSync(f.applet, 'utf8'), 'generic');
  assert.equal(readFileSync(f.stamp, 'utf8').trim(), createHash('sha256').update(deckScript(project, f.orbit)).digest('hex'));
  assert.equal(compileDeck(project, f.opts), 'ok');
});

test('deck identity is project-specific, stable, and independent of mutable titles', () => {
  const a = deckScript({ main: '/repo/a', worktrees: '/repo/a-wt' });
  const b = deckScript({ main: '/repo/b', worktrees: '/repo/b-wt' });
  assert.notEqual(a.match(/set stateFile to .*/)[0], b.match(/set stateFile to .*/)[0]);
  assert.equal(a, deckScript({ main: '/repo/a', worktrees: '/repo/a-wt' }));
  assert.match(a, /my recoverDeck\(ghosttyHost, mainDir, wtDir, stateDir, stateFile\)/);
  assert.doesNotMatch(a, /close window|if wasRunning/);
});

test('deck launcher explicitly marks the three persistent views and passes a terminal handoff', () => {
  const source = deckScript(project);
  assert.match(source, /\{"ops", "claude", "worktrees"\}/);
  assert.match(source, /\{"ops", "claude agents", "wt map"\}/);
  assert.match(source, /"AGENT_DECK_ROLE=" & roleName/);
  assert.match(source, /"AGENT_DECK_STATE_FILE=" & stateFile/);
  assert.match(source, /"AGENT_DECK_TOKEN=" & launchToken/);
  assert.match(source, /"move_tab:" & tabOffset/);
  assert.doesNotMatch(source, /close tab|close window/);
});

test('rendered deck compiles without launching Ghostty and check writes nothing', { skip: process.platform !== 'darwin' }, t => {
  if (!['/Applications/Ghostty.app', join(homedir(), 'Applications/Ghostty.app')].some(existsSync))
    return t.skip('compilation requires the Ghostty scripting dictionary; no app is installed on this runner');
  const dir = mkdtempSync(join(tmpdir(), 'orbit-deck-compile-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const project = { main: '/repo/a "quoted"', worktrees: '/repo/a-wt' };
  const file = join(dir, 'deck.applescript'); writeFileSync(file, deckScript(project));
  const r = spawnExited('osacompile', ['-o', join(dir, 'deck.scpt'), file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(compileDeck(project, { check: true, home: dir }), 'would');
});


test('R18: deck state replaces a symlink atomically without modifying its target', { skip: process.platform !== 'darwin' }, t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-deck-state-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = join(dir, 'target'), file = join(dir, 'state');
  writeFileSync(target, 'keep'); symlinkSync(target, file);
  const handler = deckScript({ main: '/repo/a', worktrees: '/repo/wt' }).match(/on saveTabId[\s\S]*?end saveTabId/)[0];
  const r = spawnExited('osascript', ['-e', `${handler}\nsaveTabId(${JSON.stringify(dir)}, ${JSON.stringify(file)}, "tab-safe")`], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(target, 'utf8'), 'keep');
  assert.equal(readFileSync(file, 'utf8'), 'tab-safe');
  assert.equal(statSync(file).mode & 0o777, 0o600);
});
