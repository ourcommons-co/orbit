// BF-MVXIJKLGUCDF: the Jev reranking leg in a session whose only egress is the proxy named in HTTPS_PROXY (a
// seedling's Claude sandbox). The reranker's own transport runs in a child whose host names never resolve
// (tests/helpers/no-direct-dns.mjs), against a fake Decisions endpoint behind a fake proxy
// (tests/helpers/fake-proxy.mjs). Before the fix the transport was Node's fetch, which ignores the proxy
// variables: every case that expects a score read `network-error`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { JEV_ENDPOINT, JEV_MODEL, JEV_SNAPSHOT } from '../ops/design_map_jev.mjs';
import { PROXY_PASSWORD, PROXY_USER, basic, proxyWorld, runNode } from './helpers/fake-proxy.mjs';

const KEY = 'or-fixture-key-0123456789abcdef';
const ENDPOINT = new URL(JEV_ENDPOINT);
const TARGET = `${ENDPOINT.hostname}:443`;
// Three hits whose fixture Noul rises with the rule number, so a scored search returns them reversed.
const SEARCH = `
  import { createJevReranker } from ${JSON.stringify(pathToFileURL(resolve(import.meta.dirname, '..', 'ops', 'design_map_jev.mjs')).href)};
  const hits = [1, 2, 3].map(n => ({ code: 'T-' + n, title: 'Rule ' + n, directive: 'd', problem: 'p', applies_when: 'a', does_not_apply_when: 'n' }));
  const out = await createJevReranker({ apiKey: process.env.FIXTURE_KEY, maxAttempts: 1 }).rank('plan continuity', hits);
  process.stdout.write(JSON.stringify({ reason: out.reason, codes: out.hits?.map(h => h.code) ?? null }));
`;
const decisions = t => proxyWorld(t, { hosts: [ENDPOINT.hostname], respond: ({ body }) => {
  const noul = Number(/^Rule (\d+)/.exec(JSON.parse(body).state.candidate)[1]) / 4;
  return { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: JEV_SNAPSHOT, answers: { relevant: { type: 'noul', noul } } }) };
} });
async function search(w, proxyEnv) {
  const r = await runNode(SEARCH, w.env({ FIXTURE_KEY: KEY, ...proxyEnv }));
  assert.equal(r.status, 0, r.stderr);
  // Nothing the search prints, in any case, carries the key or the proxy's credential.
  for (const secret of [KEY, PROXY_PASSWORD, basic(PROXY_USER, PROXY_PASSWORD)]) assert.ok(!(r.stdout + r.stderr).includes(secret), 'a secret was printed');
  return JSON.parse(r.stdout);
}

for (const name of ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY']) {
  test(`R1: with ${name} as the only egress, the reranker's own transport reaches the Decisions endpoint through the proxy and scores`, async t => {
    const w = await decisions(t);
    const out = await search(w, { [name]: w.url });
    assert.deepEqual(out, { reason: null, codes: ['T-3', 'T-2', 'T-1'] });
    assert.ok(w.connects.length >= 1);
    for (const c of w.connects) {
      assert.equal(c.target, TARGET);
      assert.equal(c.auth, basic(PROXY_USER, PROXY_PASSWORD));
      assert.ok(!JSON.stringify(c.headers).includes(KEY), 'the proxy saw the key');   // the bearer travels inside the tunnel only
    }
    assert.deepEqual(w.plain, []);
    assert.equal(w.requests.length, 3);
    for (const q of w.requests) {
      assert.deepEqual([q.host, q.method, q.url], [ENDPOINT.host, 'POST', ENDPOINT.pathname]);
      assert.equal(q.headers.authorization, `Bearer ${KEY}`);
      assert.equal(JSON.parse(q.body).model, JEV_MODEL);
    }
  });
}

test('with no proxy variable the search keeps the cross-encoder order: network-error, and nothing reaches the proxy', async t => {
  const w = await decisions(t);
  assert.deepEqual(await search(w, {}), { reason: 'network-error', codes: null });
  assert.deepEqual([w.connects.length, w.requests.length], [0, 0]);
});

for (const [name, value] of [['NO_PROXY', ENDPOINT.hostname], ['no_proxy', `localhost, .${ENDPOINT.hostname.split('.').slice(-2).join('.')}`], ['NO_PROXY', '*']]) {
  test(`${name}=${value} is honoured: the endpoint is asked directly, never through the proxy`, async t => {
    const w = await decisions(t);
    assert.deepEqual(await search(w, { HTTPS_PROXY: w.url, [name]: value }), { reason: 'network-error', codes: null });
    assert.deepEqual([w.connects.length, w.requests.length], [0, 0]);
  });
}

test('a proxy that refuses the tunnel (407, a wrong credential) is a network-error naming no credential', async t => {
  const w = await decisions(t);
  assert.deepEqual(await search(w, { HTTPS_PROXY: w.urlWith('wrong-fixture-password') }), { reason: 'network-error', codes: null });
  assert.equal(w.connects.length, 3);
  assert.equal(w.requests.length, 0);
});

test('a proxy named as localhost, as the sandbox names it, is reached', async t => {
  const w = await decisions(t);
  assert.deepEqual(await search(w, { HTTPS_PROXY: w.urlWith(undefined, 'localhost'), NO_PROXY: 'localhost,127.0.0.1,::1,169.254.0.0/16,10.0.0.0/8' }), { reason: null, codes: ['T-3', 'T-2', 'T-1'] });
});
