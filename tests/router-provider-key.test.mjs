import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { antigravityPushToken, providerEnv, providerKey, providerService } from '../lib/router/provider-key.mjs';

test('only the opted-in project and requested provider use the macOS account', t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-provider-key-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, '.config/orbit'), { recursive: true });
  const main = join(home, 'project'), env = { HOME: home }, calls = [];
  const options = { env, main, platform: 'darwin', run(command, args, opts) {
    calls.push({ command, args, opts });
    return { status: 0, stdout: 'fixture-key\n' };
  } };
  assert.equal(providerKey('reflection', options), null);
  writeFileSync(join(home, '.config/orbit/router-keychains.json'), JSON.stringify({ [main]: 'test-account' }));
  assert.equal(providerKey('reflection', { ...options, main: home }), null);
  assert.equal(providerKey('reflection', { ...options, platform: 'linux' }), null);
  assert.equal(providerKey('openai', options), null);
  assert.equal(providerKey('reflection', { ...options, env: { ...env, REFLECTION_API_KEY: 'explicit' } }), 'explicit');
  // DeepSeek is retired (BF-MX3WI4TYVTEF): a DEEPSEEK_API_KEY left in the environment or the Keychain is never read.
  assert.equal(providerService('deepseek'), null);
  assert.equal(providerKey('deepseek', { ...options, env: { ...env, DEEPSEEK_API_KEY: 'left-over' } }), null);
  assert.equal(providerKey('deepseek', options), null);
  assert.equal(calls.length, 0);
  assert.equal(providerKey('reflection', { ...options, presenceOnly: true }), true);
  assert.deepEqual(calls[0].args, ['find-generic-password', '-a', 'test-account', '-s', 'REFLECTION_API_KEY']);
  assert.equal(calls[0].opts.stdio[1], 'ignore');
  assert.deepEqual(providerEnv('typesafe', env, options), { ...env, TYPESAFE_API_KEY: 'fixture-key' });
  assert.equal(calls[1].command, '/usr/bin/security');
  assert.equal(calls[1].args.at(-1), '-w');
  assert.deepEqual(env, { HOME: home });
  assert.equal(providerKey('reflection', { ...options, run: () => ({ status: 1 }) }), null);
  assert.deepEqual(providerEnv('deepseek', env, options), env, 'no DeepSeek key is fetched for a child');
  assert.equal(calls.length, 2, 'the Keychain was asked for Reflection and TypeSafe only');
});

// NF-MWWRKC0OCHUR: a project adopts Gemini by exporting GEMINI_API_KEY or by mapping its main checkout to a Keychain
// account. A Keychain value is read only for the provider asked for, so only an Antigravity launch receives it.
test('google provider key resolves GEMINI_API_KEY per project', t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-provider-key-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, '.config/orbit'), { recursive: true });
  const main = join(home, 'project'), env = { HOME: home }, calls = [];
  const options = { env, main, platform: 'darwin', run(command, args, opts) {
    calls.push({ command, args, opts });
    return { status: 0, stdout: 'keychain-gemini\n' };
  } };
  assert.equal(providerService('google'), 'GEMINI_API_KEY');
  assert.equal(providerService('openai'), null, 'a provider with no key service has none');
  // The environment wins, and never asks the Keychain; a blank value is no key.
  assert.equal(providerKey('google', { ...options, env: { ...env, GEMINI_API_KEY: 'exported' } }), 'exported');
  assert.equal(providerKey('google', { ...options, env: { ...env, GEMINI_API_KEY: '  ' } }), null);
  // GOOGLE_API_KEY is not the key Antigravity reads, so it is not one here either.
  assert.equal(providerKey('google', { ...options, env: { ...env, GOOGLE_API_KEY: 'other' } }), null);
  // An unmapped project has no Keychain account to ask.
  assert.equal(providerKey('google', options), null);
  assert.equal(calls.length, 0);
  writeFileSync(join(home, '.config/orbit/router-keychains.json'), JSON.stringify({ [main]: 'project-account' }));
  assert.equal(providerKey('google', { ...options, main: join(home, 'another-project') }), null, 'another project is not opted in');
  assert.equal(providerKey('google', { ...options, platform: 'linux' }), null, 'the Keychain is macOS only');
  assert.equal(calls.length, 0);
  assert.equal(providerKey('google', { ...options, presenceOnly: true }), true);
  assert.deepEqual(calls[0].args, ['find-generic-password', '-a', 'project-account', '-s', 'GEMINI_API_KEY']);
  assert.equal(calls[0].opts.stdio[1], 'ignore', 'a presence check never reads the value');
  assert.equal(providerKey('google', options), 'keychain-gemini');
  // Only the launch for google receives the value: another provider's launch environment gains no Gemini key.
  assert.deepEqual(providerEnv('google', env, options), { ...env, GEMINI_API_KEY: 'keychain-gemini' });
  const forReflection = providerEnv('reflection', env, { ...options, run: (c, args) => ({ status: 0, stdout: `${args[4]}-value\n` }) });
  assert.deepEqual(forReflection, { ...env, REFLECTION_API_KEY: 'REFLECTION_API_KEY-value' });
  assert.equal(Object.hasOwn(forReflection, 'GEMINI_API_KEY'), false);
  assert.deepEqual(env, { HOME: home }, 'the caller environment is never mutated');
  assert.equal(providerKey('google', { ...options, run: () => ({ status: 1 }) }), null, 'a missing Keychain item is no key');
});

test('the Antigravity push token comes from the dedicated service for the mapped checkout', t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-push-key-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, '.config/orbit'), { recursive: true });
  const main = join(home, 'checkout');
  writeFileSync(join(home, '.config/orbit/router-keychains.json'), JSON.stringify({ [main]: 'fixture-project' }));
  const options = { env: { HOME: home, GH_TOKEN: 'ambient' }, platform: 'darwin', main, run(command, args) {
    assert.equal(command, '/usr/bin/security');
    assert.deepEqual(args, ['find-generic-password', '-a', 'fixture-project', '-s', 'ORBIT_ANTIGRAVITY_GITHUB_TOKEN', '-w']);
    return { status: 0, stdout: 'github_pat_project\n' };
  } };
  assert.equal(antigravityPushToken(options), 'github_pat_project');
  assert.equal(antigravityPushToken({ ...options, main: join(home, 'other') }), null);
});
