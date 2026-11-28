// Import this FIRST in any test that loads a chain module (chain/run.mjs, chain/program*.mjs) or launches an Ops
// menu with an inherited environment (including Python PTY children). A test can run inside
// a chain or program session, which exports its own CHAIN_* variables (CHAIN_RUN_ID, CHAIN_SESSION_ID,
// CHAIN_PROGRAM_SESSION_ID, CHAIN_PROGRAM_LEASE, ...); chain modules read them as defaults, so a test would act as
// that session, against its lease. Ops would also read the caller's live CHAIN_RUNS_DIR instead of fixture runs.
// Every inherited CHAIN_* variable is dropped before anything else loads. Fixtures can then set their own values.
for (const k of Object.keys(process.env)) if (k.startsWith('CHAIN_')) delete process.env[k];

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const activationHome = mkdtempSync(join(tmpdir(), 'orbit-chain-home-'));
process.env.HOME = activationHome;
delete process.env.ORBIT_ACTIVATION_TOKEN;
process.on('exit', () => rmSync(activationHome, { recursive: true, force: true }));
