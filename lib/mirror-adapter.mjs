#!/usr/bin/env node
// mirror-adapter.mjs: the native boundary to Reflection's Mirror CLI (`mirror`), the harness that runs Beam through
// a hosted provider (NF-MVOJ06M8FWHS). Mirror owns its toolset, conversation and inference; Orbit hands it a brief in
// a worktree and reads back what Mirror records. Nothing here calls a model or runs a tool loop.
//
// Qualified against `mirror 0.1.1` (PyPI `reflection-mirror`, installed with uv) on 2026-10-30, from its `--help`, the
// official README (mirror-cli/README.md, "Noninteractive use", "Providers and models", "Conversations and context")
// and the release's own source (mirror/cli/main.py, noninteractive.py, onboarding.py, cli_store.py, models.py and
// the protocol descriptors in mirror/protocol/agent_pb2). docs/PROVIDERS.md, "Mirror native adapter", holds the
// operator-facing facts; tests/mirror-adapter.test.mjs drives this module against a fixture executable and
// source-shaped records. Every fact below names where it comes from, so an upgrade can recheck it.
//
// The contract this version offers, and what the adapter takes from it:
//   launch      `mirror --no-update --api <reflection|openrouter> --model <id> --approval-mode <auto|approve> exec -`, the brief on
//               stdin (noninteractive.read_prompt: `-` reads stdin to EOF, 8 MiB at most). Mirror picks the
//               conversation id and prints `mirror: session <32 hex>` on stderr, the final answer on stdout, exit 0;
//               `mirror: <reason>` on stderr and exit 1 on a failure; 128+signal when interrupted (noninteractive.run).
//   resume      interactive only: `mirror --conversation-id <id>` in the same directory (main._resolve_conversation
//               checks the directory against the record). `exec` refuses `--conversation-id` and `--continue`
//               (main._parse_args: "exec does not load extensions or resume existing sessions").
//   records     ~/.mirror/cli.db ($MIRROR_CLI_DB), table cli_user_messages: the conversation's id, directory and
//               model (cli_store.Store); ~/.mirror/state.db ($MIRROR_STATE_DB or --database), tables react_session
//               (id, workspace) and react_entry (protobuf AgentMessage payloads with per-request Usage).
//   consent     exec runs only in a directory the operator trusted interactively: ~/.mirror/config.json holds
//               usage_warning_acknowledged and trusted_directories (onboarding.ensure_consent;
//               noninteractive.require_interactive_consent). The adapter reads that; it never writes it.
//   credentials Orbit requires the provider's environment key (REFLECTION_API_KEY or OPENROUTER_API_KEY;
//               models.key_env); exec refuses --api-key. The adapter checks the variable is set, never its value.
import { execFileSync, spawn as spawnChild } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { isMain } from './is-main.mjs';

/** The release these facts were checked against, and how an operator keeps it. */
export const MIRROR_CHECKED = Object.freeze({
  version: '0.1.1',
  date: '2026-10-30',
  package: 'reflection-mirror',
  pin: 'uv tool install reflection-mirror==0.1.1',
  keep: 'MIRROR_SKIP_UPDATE=1',
  sources: Object.freeze([
    'https://github.com/reflection-oss/mirror/blob/main/mirror-cli/README.md',
    'https://developers.reflection.ai/coding-agents-quickstart',
  ]),
});

/**
 * The hosted providers the adapter launches. Reflection's tool-using route was qualified by RS-MVUBTHCDWW48;
 * OpenRouter remains selectable but has no tool-using qualification. Mirror 0.1.1 fixes Reflection's endpoint:
 * models.base_env('reflection') is None; mirror-agent/src/providers/reflection.rs uses REFLECTION_BASE_URL as a
 * constant, not an environment variable, and rejects custom URLs. OpenRouter maps to Chat Completions and honors
 * OPENROUTER_BASE_URL, so the adapter refuses that override. A null base_url_env means the provider has none.
 */
export const HOSTED_PROVIDERS = Object.freeze({
  reflection: Object.freeze({ api: 'reflection', key_env: 'REFLECTION_API_KEY', base_url_env: null, endpoint: 'https://api.reflection.ai/openai/v1' }),
  openrouter: Object.freeze({ api: 'openrouter', key_env: 'OPENROUTER_API_KEY', base_url_env: 'OPENROUTER_BASE_URL', endpoint: 'https://openrouter.ai/api/v1' }),
});

/**
 * Orbit's permission modes for a Mirror launch, as `--approval-mode` values (main._parse_args; README,
 * "Noninteractive use"). `auto` approves every tool call: full account access, no sandbox. `approve` is exec's
 * default, where a tool call that needs approval fails the turn ("exec never grants an approval"), so it is not a
 * read-only sandbox, only a refusal of unapproved actions. The opt-in VM has a writable workspace.
 */
export const PERMISSION_MODES = Object.freeze({
  auto: Object.freeze({ approval_mode: 'auto', unattended: true, note: 'every tool call approved; no sandbox' }),
  approve: Object.freeze({ approval_mode: 'approve', unattended: false, note: 'a tool call needing approval fails the turn' }),
});

/** Mirror's `--reasoning-effort` choices (`mirror --help`); `max` is its default. */
export const REASONING_EFFORTS = Object.freeze(['none', 'low', 'medium', 'high', 'xhigh', 'max']);

/** exec's prompt ceiling (noninteractive._MAX_PROMPT_BYTES). */
export const MAX_BRIEF_BYTES = 8 * 1024 * 1024;

/**
 * What the adapter supports, each with how and on what evidence. A value of false is a capability this version does
 * not offer, or one nobody has qualified: either way the adapter does not advertise it. Consumers read these fields
 * rather than asking "is this mirror?".
 */
export const CAPABILITIES = Object.freeze({
  interactive: Object.freeze({ supported: true, how: 'mirror --no-update --api openrouter --model <id> in a terminal', evidence: 'operator-run welcome screen, 2026-10-29; README "Quick start"' }),
  unattended: Object.freeze({ supported: true, how: 'exec - with the brief on stdin; --approval-mode auto for tool calls', evidence: 'noninteractive.py; README "Noninteractive use"' }),
  resume: Object.freeze({ supported: 'interactive', how: '--conversation-id <id> in the recorded directory; exec refuses resume flags', evidence: 'main._parse_args, main._resolve_conversation' }),
  activity: Object.freeze({ supported: 'session-records', how: 'each step in state.db as it happens: tool calls, reasoning, failures; exec prints none', evidence: 'read from live 0.1.1 sessions, 2026-11-04' }),
  usage: Object.freeze({ supported: 'session-records', how: 'per-request Usage records in state.db; exec prints none', evidence: 'agent_pb2 Usage; session_usage extension' }),
  permissions: Object.freeze({ supported: 'approval-mode', how: 'auto or approve; no Orbit hooks, no read-only sandbox qualified', evidence: '--help; README "Local data and safety"' }),
  session_identity: Object.freeze({ supported: 'native', how: 'Mirror assigns the id and prints `mirror: session <id>` on stderr', evidence: 'noninteractive.run' }),
  budget_cap: Object.freeze({ supported: false, how: '--max-iterations caps loop turns; no dollar or time cap, so Orbit keeps its time cap', evidence: '--help' }),
  cost_usd: Object.freeze({ supported: false, how: 'no cost in any record; tokens only', evidence: 'agent_pb2 Usage' }),
  structured_output: Object.freeze({ supported: false, how: 'no schema flag', evidence: '--help' }),
  ask_operator: Object.freeze({ supported: false, how: 'exec cannot prompt; approvals fail', evidence: 'noninteractive._answer' }),
  isolated_executor: Object.freeze({ supported: 'explicit', how: 'Reflection worker with a pre-provisioned VM selected by UUID and creation time', evidence: 'macOS arm64 Mirror 0.1.1 AgentRPC probe, 2026-11-19' }),
  read_only_sandbox: Object.freeze({ supported: false, how: 'the qualified VM mounts its workspace read-write', evidence: 'README "Sandbox workspaces"' }),
  acp: Object.freeze({ supported: false, how: 'mirror acp exists but is not qualified', evidence: 'README "Use Mirror from an ACP client"' }),
});

/** A refusal the adapter makes before or after Mirror runs; `code` names the boundary, `message` says why. */
export class MirrorAdapterError extends Error {
  constructor(code, message) { super(message); this.name = 'MirrorAdapterError'; this.code = code; }
}

const refuse = (code, message) => { throw new MirrorAdapterError(code, message); };

const SESSION_LINE = /^mirror: session ([0-9a-f]{32})\s*$/m;
const SESSION_ID = /^[A-Za-z0-9._-]+$/;   // cli_store.Store._validate_id
/** The ids Mirror assigns (uuid4().hex: 32 hex digits), as a consumer records them. */
export const CONVERSATION_ID = /^[0-9a-f]{32}$/;

/** Where Mirror keeps its user files: HOME from the launch environment (config.default_path and the stores). */
export function mirrorHome(env) {
  if (!env?.HOME) refuse('configuration', 'the launch environment has no HOME; Mirror reads ~/.mirror');
  return path.join(env.HOME, '.mirror');
}

/** The CLI store (cli_store.default_database_path): $MIRROR_CLI_DB, else ~/.mirror/cli.db. */
export const cliDatabase = env => env?.MIRROR_CLI_DB || path.join(mirrorHome(env), 'cli.db');

/** The agent store (main._agent_database_path): --database, else $MIRROR_STATE_DB, else ~/.mirror/state.db. */
export const agentDatabase = (env, database = null) => database || env?.MIRROR_STATE_DB || path.join(mirrorHome(env), 'state.db');

/** The executable: an explicit path, else `mirror` on the launch environment's PATH. Null when neither exists. */
export function findExecutable(env, executable = null) {
  const runnable = file => { try { return statSync(file).isFile() && (accessSync(file, constants.X_OK), true); } catch { return false; } };
  if (executable) return runnable(executable) ? executable : null;
  for (const dir of (env?.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    const file = path.join(dir, 'mirror');
    if (runnable(file)) return file;
  }
  return null;
}

/**
 * Whether the operator accepted Mirror's notices for `worktree` (onboarding.ensure_consent): the usage notice once,
 * and the resolved directory in trusted_directories. Reports, never grants: exec in an untrusted directory exits
 * with "open Mirror interactively in this directory" (noninteractive.require_interactive_consent).
 */
export function consentStatus(env, worktree) {
  const file = path.join(mirrorHome(env), 'config.json');
  let settings;
  try { settings = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}; } catch (e) { return { usage: false, directory: false, error: `${file}: ${e.message}` }; }
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return { usage: false, directory: false, error: `${file}: not a JSON object` };
  const trusted = Array.isArray(settings.trusted_directories) ? settings.trusted_directories.filter(d => typeof d === 'string') : [];
  let resolved = null;
  try { resolved = realpathSync(worktree); } catch { /* reported by preflight */ }
  return { usage: settings.usage_warning_acknowledged === true, directory: resolved !== null && trusted.includes(resolved), file };
}

// The pinned Python client supplies the same noninteractive turn, transcript and cancellation as exec.
// Its public worker interface accepts a sandbox configuration. Keep the bootstrap outside the VM and
// require the bundled worker, helper and interpreter from the selected Mirror installation.
// Fingerprint of the qualified macOS arm64 wheel's installed payload and its uv console script
// (excluding its installation-specific shebang). Include the CLI, protocols, worker and guest helper.
const MIRROR_PAYLOAD_CHECK = String.raw`import hashlib, importlib.metadata, pathlib, sys
dist = importlib.metadata.distribution("reflection-mirror")
root = pathlib.Path(dist.locate_file("mirror")).resolve()
entry = pathlib.Path(sys.executable).parent / "mirror"
script = entry.read_bytes().split(b"\n", 1)
if len(script) != 2 or script[0] != b"#!" + str(pathlib.Path(sys.executable)).encode() or hashlib.sha256(script[1]).hexdigest() != "449404e2be0bd9465891419e9549f8ad946b6b4618f2374572090a567c4d38d5":
    sys.exit("Mirror console script differs from the qualified installation")
manifest = hashlib.sha256()
for file in sorted(root.rglob("*")):
    if not file.is_file() or "__pycache__" in file.parts or file.suffix == ".pyc":
        continue
    manifest.update(file.relative_to(root).as_posix().encode() + b"\0" + hashlib.sha256(file.read_bytes()).digest())
if manifest.hexdigest() != "cfe894ee157a3a51dade77fd57b7bd805f35cd2e9a41c0073a2b3d521a6d0bf5":
    sys.exit("Mirror CLI, worker or isolation payload differs from the qualified wheel")
`;

export function probeMirrorBuild(build, env) {
  const command = findExecutable(env);
  if (!command || !/^mirror \d+\.\d+\.\d+$/.test(build)) throw new Error('unrecognized Mirror build');
  const entry = realpathSync(command), python = path.join(path.dirname(entry), 'python');
  if (path.basename(entry) !== 'mirror') throw new Error('expected a Mirror console script');
  const reported = execFileSync(python, ['-I', '-c', MIRROR_PAYLOAD_CHECK + '\nprint(dist.version)'], {
    cwd: env.HOME, env: { HOME: env.HOME, PATH: '/usr/bin:/bin' }, encoding: 'utf8', timeout: 10000,
    stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  if (build !== 'mirror ' + reported) throw new Error('Mirror CLI and installed wheel versions differ');
  return { build, isolation: 'qualified CLI, worker and guest helper payload matched' };
}

const CHECK_ISOLATED_BUILD = `import hashlib, importlib.metadata, pathlib, sys
if importlib.metadata.version("reflection-mirror") != "0.1.1":
${MIRROR_PAYLOAD_CHECK.trim().split('\n').map(line => '    ' + line).join('\n')}
from mirror.cli import sandboxes
from mirror.cli.sandbox import setup
bundle = pathlib.Path(sandboxes.__file__).resolve().parents[1] / "bin"
# Only this macOS arm64 wheel was qualified. Check the files that implement the boundary.
worker_binary = bundle / "mirror-agent"
guest_binary = bundle / "linux" / "mirror-sandboxd"
for binary, digest in [(worker_binary, "4845ed5366dedbb1d5660815d886ca2dda00ef04dc61dcb4c476aa6b88ca9858"),
                       (guest_binary, "665f4ca8d5f813db45300410b02a6d52a448d9f04b34e23d3d4e5855b604cea7")]:
    if hashlib.sha256(binary.read_bytes()).hexdigest() != digest:
        sys.exit("mirror: isolated executor requires the qualified macOS arm64 wheel")
runtime, library = setup.runtime_artifacts()
setup.verified_bytes(setup.runtime_directory() / "msb", runtime)
setup.verified_bytes(setup.runtime_directory() / "libkrunfw.dylib", library)
print(guest_binary)
`;
const ISOLATED_CLIENT = `import json, os, pathlib, subprocess, sys, uuid
python, check, serialized, *gate = sys.argv[1:]
# A plan can outlive its installation. Verify again before importing the client or starting the worker.
try:
    helper = subprocess.check_output([python, "-I", "-c", check], cwd=os.environ["HOME"],
        env={"HOME": os.environ["HOME"], "PATH": "/usr/bin:/bin"}, stderr=subprocess.DEVNULL, text=True, timeout=10).strip()
except (OSError, subprocess.SubprocessError):
    sys.exit("mirror: isolated executor build verification failed")
from mirror.cli import noninteractive
config = json.loads(serialized)
effort = config.pop("reasoning_effort")
config["conversation_id"] = uuid.uuid4().hex
config["sandbox"]["sandboxd"] = helper
worker = [*gate, str(pathlib.Path(helper).parents[1] / "mirror-agent")]
sys.exit(noninteractive.run(worker, config, "-", reasoning_effort=effort))
`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const executorError = message => refuse('isolated_executor', message);
const vmName = id => 'mirror-ws-' + id.replaceAll('-', '');

function savedExecutor(id, cwd, env) {
  const home = realpathSync(env.HOME);
  if (path.dirname(cwd) !== path.join(home, '.mirror', 'sandboxes')) executorError('expected a private Mirror sandbox workspace');
  const db = openDatabase(path.join(home, '.mirror', 'cli.db'));
  try {
    const rows = db?.prepare('SELECT sandbox FROM cli_worktree_overlays WHERE path = ? AND closed_at IS NULL AND sandbox IS NOT NULL').all(cwd) ?? [];
    const matches = rows.map(row => JSON.parse(row.sandbox)).filter(s => s?.id === id);
    if (matches.length !== 1) executorError('no unique open sandbox with that identity in this workspace');
    const { image, cpus, memory_mib, egress } = matches[0];
    if (typeof image !== 'string' || !/@sha256:[0-9a-f]{64}$/.test(image) || !Array.isArray(egress) || egress.length ||
        !Number.isInteger(cpus) || cpus < 1 || cpus > 255 || !Number.isInteger(memory_mib) || memory_mib < 256) {
      executorError('the saved sandbox requires a digest-pinned image, valid VM size and empty egress');
    }
    return { id, image, cpus, memory_mib, egress };
  } finally { db?.close(); }
}

// Inspect without provider credentials. Both the saved and live policies must identify this VM.
// The worker additionally checks its mounts and network policy before connecting to sandboxd.
function inspectExecutor(sandbox, cwd, env, helper) {
  const { HOME, MIRROR_MSB, MSB_HOME, MSB_CONFIG_PATH, MSB_LIBKRUNFW_PATH } = env;
  let vm;
  try {
    vm = JSON.parse(execFileSync(MIRROR_MSB, ['sandbox', 'inspect', vmName(sandbox.id), '--format', 'json'], {
      cwd: HOME, env: { HOME: MSB_HOME, PATH: '/usr/bin:/bin', MSB_HOME, MSB_CONFIG_PATH, MSB_LIBKRUNFW_PATH },
      stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000,
    }));
  } catch { executorError('could not inspect the pre-provisioned VM'); }
  if (vm?.name !== vmName(sandbox.id) || vm.status !== 'Running' || typeof vm.created_at !== 'string' || !vm.created_at) {
    executorError('the selected VM is missing or stopped');
  }
  for (const config of [vm.config, vm.active_config]) {
    if (config?.labels?.['mirror.request'] !== sandbox.id || config?.image?.Oci?.reference !== sandbox.image) {
      executorError('VM identity or image does not match the saved sandbox');
    }
    const network = config.network;
    const empty = list => Array.isArray(list) && list.length === 0;
    if (network?.strict !== true || network.policy?.default_ingress !== 'deny' || network.policy?.default_egress !== 'deny' ||
        !empty(network.policy.rules) || !empty(network.ports) || !empty(network.secrets?.secrets)) {
      executorError('VM network policy does not deny all ingress and egress');
    }
    if (!Array.isArray(config.env) || config.env.some(entry => ['REFLECTION_API_KEY', 'OPENROUTER_API_KEY'].includes(entry.key))) {
      executorError('VM environment contains a provider credential or could not be verified');
    }
    const mounts = config.mounts;
    if (!Array.isArray(mounts) || mounts.length !== 2) executorError('expected exactly two VM mounts');
    const workspaceMount = mounts.find(m => m.guest === cwd);
    const helperMount = mounts.find(m => m.guest === '/usr/local/bin/mirror-sandboxd');
    if (workspaceMount?.type !== 'Bind' || workspaceMount.host !== cwd || workspaceMount.options?.readonly !== false ||
        helperMount?.type !== 'Bind' || helperMount.host !== helper || helperMount.options?.readonly !== true) {
      executorError('VM mounts do not match the workspace and read-only guest helper');
    }
  }
  return vm.created_at;
}

function verifyIsolatedSelection({ id, cwd, command, env, provider, database }) {
  if (provider !== 'reflection') executorError('the isolated executor is qualified for the Reflection host');
  if (database || env.MIRROR_CLI_DB || env.MIRROR_STATE_DB) executorError('use a dedicated Mirror HOME for isolated runs and its default databases');
  const [uuid, generation, ...extra] = typeof id === 'string' ? id.split('@') : [];
  if (!UUID.test(uuid) || !generation || extra.length) executorError('select a pre-provisioned VM as <UUID>@<created_at>');
  const home = realpathSync(env.HOME);
  const sandbox = savedExecutor(uuid, cwd, env);
  const platform = process.platform;
  const arch = process.arch === 'arm64' ? 'aarch64' : process.arch === 'x64' ? 'x86_64' : '';
  const runtime = path.join(home, '.mirror', 'sandbox-assets', `microsandbox-0.7.7-${platform}-${arch}`);
  const state = path.join(home, '.mirror', 'msb');
  const hostEnv = { HOME: home, PATH: '/usr/bin:/bin', MIRROR_SKIP_UPDATE: '1', PYTHONSAFEPATH: '1', PYTHONNOUSERSITE: '1',
    MIRROR_MSB: path.join(runtime, 'msb'), MSB_HOME: state, MSB_CONFIG_PATH: path.join(state, 'config.json'),
    MSB_LIBKRUNFW_PATH: path.join(runtime, platform === 'darwin' ? 'libkrunfw.dylib' : 'libkrunfw.so') };
  if (realpathSync(hostEnv.MIRROR_MSB) !== hostEnv.MIRROR_MSB || realpathSync(state) !== state) {
    executorError('expected the runtime and its state in the private Mirror home');
  }
  const python = path.join(path.dirname(realpathSync(command)), 'python');
  if (!findExecutable({}, python) || [python, realpathSync(python), realpathSync(command), fileURLToPath(import.meta.url), process.execPath]
      .some(file => file.startsWith(cwd + path.sep))) executorError('select a trusted Mirror virtual environment outside the VM mount');
  let helper;
  try {
    helper = execFileSync(python, ['-I', '-c', CHECK_ISOLATED_BUILD], {
      cwd: home, env: hostEnv, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', timeout: 10000,
    }).trim();
    if (!path.isAbsolute(helper) || helper.startsWith(cwd + path.sep)) executorError('invalid guest helper');
  } catch { executorError('expected the pinned Mirror 0.1.1 macOS arm64 worker, guest helper and Microsandbox 0.7.7'); }
  const created = inspectExecutor(sandbox, cwd, hostEnv, helper);
  if (created !== generation) executorError('the selected VM incarnation is stale');
  return { python, hostEnv, sandbox, created };
}

function isolatedLaunch({ id, cwd, command, env, record, brief, reasoningEffort, maxIterations, database }) {
  const { python, hostEnv, sandbox, created } = verifyIsolatedSelection({ id, cwd, command, env, provider: record.provider, database });
  const config = { api: 'reflection', model: record.model, approval_mode: record.permission_mode, reasoning_effort: reasoningEffort ?? 'max',
    database: path.join(hostEnv.HOME, '.mirror', 'state.db'), create_session: true, allow_workspace_mismatch: false,
    tools: ['read', 'bash', 'write', 'edit', 'grep', 'glob', 'ls'], sandbox, ...(maxIterations ? { max_iterations: maxIterations } : {}) };
  const args = ['-I', '-c', ISOLATED_CLIENT, python, CHECK_ISOLATED_BUILD, JSON.stringify(config), process.execPath, fileURLToPath(import.meta.url), 'isolated-worker', created];
  return { command: python, args, cwd, env: { ...hostEnv, REFLECTION_API_KEY: env.REFLECTION_API_KEY }, stdin: brief,
    record: { ...record, isolated_executor: { id: sandbox.id, created_at: created } } };
}

// Mirror appends the actual worker startup JSON to its worker command. Its client cannot enqueue the
// brief until it gets the RPC address. Release that address only after rechecking the live incarnation.
async function isolatedWorker([created, worker, serialized], env) {
  const config = JSON.parse(serialized);
  const sandbox = config.sandbox;
  const cwd = realpathSync('.');
  const verify = () => {
    const saved = savedExecutor(sandbox.id, cwd, env);
    if (saved.image !== sandbox.image || saved.cpus !== sandbox.cpus || saved.memory_mib !== sandbox.memory_mib ||
        inspectExecutor(sandbox, cwd, env, sandbox.sandboxd) !== created) {
      executorError('the selected VM was replaced before worker attachment');
    }
  };
  verify();
  const child = spawnChild(worker, [serialized], { cwd, env, stdio: ['inherit', 'pipe', 'inherit'] });
  const exit = new Promise(resolve => {
    child.once('error', () => resolve(1));
    child.once('exit', code => resolve(code ?? 1));
  });
  try {
    for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
      if (line.startsWith('MIRROR_RPC_ADDRESS=')) {
        verify();
        process.stderr.write(`orbit: verified isolated executor ${sandbox.id}@${created}\n`);
      }
      process.stdout.write(line + '\n');
    }
    return await exit;
  } finally {
    if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
  }
}

/**
 * What stands between a selection and a launch, as a list of problems (empty means ready). Each has the code the
 * launch would refuse with. Credentials are checked by presence of the variable's name, never read.
 */
export function preflight({ env, worktree, provider = 'openrouter', executable = null, ...options } = {}) {
  const problems = [];
  const push = (code, message) => problems.push({ code, message });
  if (!env?.HOME) push('configuration', 'the launch environment has no HOME; Mirror reads ~/.mirror');
  const hosted = Object.hasOwn(HOSTED_PROVIDERS, provider) ? HOSTED_PROVIDERS[provider] : null;
  if (!hosted) push('provider', `unsupported provider ${JSON.stringify(provider)}: supported hosted routes are ${Object.keys(HOSTED_PROVIDERS).join(', ')}`);
  if (!findExecutable(env, executable)) push('executable', executable ? `${executable}: not an executable file` : 'mirror is not on the launch PATH: install the pinned release (' + MIRROR_CHECKED.pin + ')');
  if (hosted) {
    if (!String(env?.[hosted.key_env] ?? '').trim()) push('credentials', `${hosted.key_env} is not set in the launch environment`);
    if (hosted.base_url_env && env?.[hosted.base_url_env]) push('base_url', `${hosted.base_url_env} is set: it would redirect the hosted route away from ${hosted.endpoint}`);
  }
  let resolved = null;
  try { resolved = realpathSync(worktree); if (!statSync(resolved).isDirectory()) resolved = null; } catch { /* below */ }
  if (!resolved) push('worktree', `${worktree}: not a directory`);
  else if (env?.HOME) {
    const consent = consentStatus(env, resolved);
    if (consent.error) push('consent', consent.error);
    else if (!consent.usage) push('consent', 'Mirror\'s usage notice is not acknowledged: open mirror interactively once');
    else if (!consent.directory) push('consent', `${resolved} is not a trusted directory: open mirror interactively there once`);
  }
  if (Object.hasOwn(options, 'isolatedExecutor') && !problems.length) {
    try {
      verifyIsolatedSelection({ id: options.isolatedExecutor, cwd: resolved, command: findExecutable(env, executable), env, provider, database: options.database });
    } catch (error) { push('isolated_executor', error instanceof MirrorAdapterError ? error.message : 'could not verify the isolated executor'); }
  }
  return problems;
}

/**
 * The exact launch for a selection, without starting it: command, argv, cwd, environment and the brief that goes on
 * stdin, plus the launch record a consumer keeps for resume (Mirror's own records hold no provider). Refuses, with a
 * code, a brief or worktree that is not usable, an unqualified provider or permission mode, a model that is not an
 * explicit id, an absent executable, absent credentials or consent, and a base-URL override.
 */
export function launchPlan({ brief, worktree, provider, model, permissionMode, env, executable = null, reasoningEffort = null, maxIterations = null, database = null, ...options } = {}) {
  if (typeof brief !== 'string' || !brief.trim()) refuse('brief', 'the brief is empty');
  if (Buffer.byteLength(brief, 'utf8') > MAX_BRIEF_BYTES) refuse('brief', `the brief exceeds Mirror's 8 MiB prompt ceiling`);
  if (typeof model !== 'string' || !model.trim() || model.startsWith('-')) refuse('model', `the model must be an explicit id, got ${JSON.stringify(model)}`);
  if (!Object.hasOwn(PERMISSION_MODES, permissionMode ?? '')) refuse('permission_mode', `unsupported permission mode ${JSON.stringify(permissionMode)}: auto or approve`);
  if (reasoningEffort !== null && !REASONING_EFFORTS.includes(reasoningEffort)) refuse('reasoning_effort', `unsupported reasoning effort ${JSON.stringify(reasoningEffort)}: ${REASONING_EFFORTS.join(', ')}`);
  if (maxIterations !== null && !(Number.isInteger(maxIterations) && maxIterations > 0)) refuse('max_iterations', `max iterations must be a positive integer, got ${JSON.stringify(maxIterations)}`);
  const problems = preflight({ env, worktree, provider, executable });
  if (problems.length) refuse(problems[0].code, problems.map(p => p.message).join('; '));
  const hosted = HOSTED_PROVIDERS[provider];
  const command = findExecutable(env, executable);
  const cwd = realpathSync(worktree);
  const args = ['--no-update', '--api', hosted.api, '--model', model, '--approval-mode', PERMISSION_MODES[permissionMode].approval_mode];
  if (reasoningEffort !== null) args.push('--reasoning-effort', reasoningEffort);
  if (maxIterations !== null) args.push('--max-iterations', String(maxIterations));
  if (database) args.push('--database', database);
  args.push('exec', '-');
  // The child's environment: the caller's allow-list, kept on the pinned release (MIRROR_SKIP_UPDATE), without a
  // MIRROR_WORKSPACE that exec would compare with its directory (main._parse_args).
  const childEnv = { ...env, MIRROR_SKIP_UPDATE: '1' };
  delete childEnv.MIRROR_WORKSPACE;
  const record = { harness: 'mirror', version: MIRROR_CHECKED.version, provider, api: hosted.api, endpoint: hosted.endpoint, model, permission_mode: permissionMode, worktree: cwd };
  if (Object.hasOwn(options, 'isolatedExecutor')) {
    try { return isolatedLaunch({ id: options.isolatedExecutor, cwd, command, env, record, brief, reasoningEffort, maxIterations, database }); }
    catch (error) { if (error instanceof MirrorAdapterError) throw error; executorError('could not verify the isolated executor'); }
  }
  return { command, args, cwd, env: childEnv, stdin: brief, record };
}

const FAILURE_KINDS = [
  ['credentials', /rejected the API key|No API key found|Check [A-Z_]+_API_KEY|Check your Codex login|denied access/],
  ['isolated_executor', /isolated executor/],
  ['approval', /tool approval required/],
  ['consent', /open Mirror (?:interactively|in a terminal)|accept (?:the usage and folder|this) notice|canceled; no agent was started/],
  ['startup', /could not start agent|no executable agent bundled|agent connection failed|CLI and agent databases|unset MIRROR_WORKSPACE/],
  ['limits', /ended without a final answer|check run limits|prompt exceeds|prompt must not be empty/],
  ['provider', /rate limiting|server error|could not find model|model requests failed|turn failed|agent rejected the request/],
];

/**
 * What one exec run came to, from what it printed and how it exited (noninteractive.run and _answer). `session` is
 * Mirror's conversation id or null when it never printed one; `answer` is the final answer only when exec said so
 * (exit 0 with text on stdout). `state` is `answered`, `failed`, `interrupted` or `unknown`: an exit code alone
 * never makes a run answered, and an answered run is a completed turn, not a finished task; Orbit's consumer judges
 * the task by its own evidence. `usage` is always null here: exec prints none (readSessionUsage reads the records).
 */
export function readExecOutcome({ stdout = '', stderr = '', code = null, signal = null, cancelled = false } = {}) {
  const out = String(stdout), err = String(stderr);
  const session = out.match(SESSION_LINE)?.[1] ?? err.match(SESSION_LINE)?.[1] ?? null;
  const notices = err.split('\n').map(l => l.trimEnd()).filter(l => l.startsWith('mirror: ') && !SESSION_LINE.test(l) && !l.startsWith('mirror: waiting for input'));
  const last = notices.at(-1)?.slice('mirror: '.length) ?? null;
  const base = { session, answer: null, failure: null, exit: { code, signal }, usage: null, cost_usd: null };
  if (cancelled || signal || code === 130 || code === 143 || last === 'interrupted') {
    return { ...base, state: 'interrupted', failure: { kind: 'interrupted', message: cancelled ? 'cancelled by Orbit' : (last ?? `ended by ${signal ?? `exit ${code}`}`) } };
  }
  if (code === 0) return out.trim() ? { ...base, state: 'answered', answer: out.endsWith('\n') ? out.slice(0, -1) : out } : { ...base, state: 'unknown', failure: { kind: 'unknown', message: 'exit 0 without an answer' } };
  const kind = last === null ? 'unknown' : (FAILURE_KINDS.find(([, re]) => re.test(last))?.[0] ?? 'other');
  return { ...base, state: code === null ? 'unknown' : 'failed', failure: { kind, message: last ?? `exit ${code} without a reason` } };
}

/**
 * Start Mirror on a plan, detached in a process group of its own, and read it back. Returns a handle: `pid`, the
 * plan, `session` (resolves to the id once Mirror prints it, or null at exit), `done` (resolves to the outcome; it
 * never rejects: a spawn error is a failed outcome) and `cancel()`, which ends the group within a bound. With `log`,
 * the run's stdout, stderr and exit are written there as mirror-stdout.log, mirror-stderr.log and mirror-exit.json.
 */
export function launch(plan, { spawn = spawnChild, log = null } = {}) {
  if (log) mkdirSync(log, { recursive: true });
  let stdout = '', stderr = '', settled = false, cancelled = false, killTimer = null, resolveSession, resolveDone;
  const session = new Promise(r => { resolveSession = r; });
  const done = new Promise(r => { resolveDone = r; });
  const child = spawn(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const finish = outcome => {
    if (settled) return;
    settled = true;
    clearTimeout(killTimer);
    if (child.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* the group is gone */ } }
    if (log) {
      writeFileSync(path.join(log, 'mirror-stdout.log'), stdout);
      writeFileSync(path.join(log, 'mirror-stderr.log'), stderr);
      writeFileSync(path.join(log, 'mirror-exit.json'), `${JSON.stringify({ ...outcome.exit, state: outcome.state, session: outcome.session, cancelled }, null, 2)}\n`);
    }
    resolveSession(outcome.session);
    resolveDone(outcome);
  };
  child.on('error', e => finish({ ...readExecOutcome({ stdout, stderr, cancelled }), state: 'failed', failure: { kind: 'startup', message: e.message } }));
  child.stdout?.on('data', d => { stdout += d; });
  child.stderr?.on('data', d => {
    stderr += d;
    const id = stderr.match(SESSION_LINE)?.[1];
    if (id) resolveSession(id);
  });
  child.on('close', (code, signal) => finish(readExecOutcome({ stdout, stderr, code, signal, cancelled })));
  if (child.stdin) {
    child.stdin.on('error', () => { /* the child ended before reading its prompt; close reports it */ });
    child.stdin.end(plan.stdin);
  }
  const cancel = ({ graceMs = 2000 } = {}) => {
    if (settled) return done;
    cancelled = true;
    if (child.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch { /* exited */ }
      killTimer ??= setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* exited */ } }, graceMs);
    }
    return done;
  };
  return { pid: child.pid ?? null, plan, session, done, cancel };
}

// Mirror's stores are SQLite files; Node's own binding reads them without a dependency. It is loaded on first use so
// a Node without it (before 22.13) still launches and reads exec's output, and reports the records as unreadable.
// The load is synchronous (createRequire on the builtin), so a closure that runs inside a synchronous command (the
// backlog CLI's `done`, ops/task_actuals.mjs) reads the records too; the async readers below wrap the same calls.
let sqlite = null;
function openDatabase(file) {
  if (!existsSync(file)) return null;
  if (!sqlite) { try { sqlite = createRequire(import.meta.url)('node:sqlite'); } catch (e) { refuse('records', `node:sqlite is unavailable (${e.message}); Mirror's records cannot be read`); } }
  try { return new sqlite.DatabaseSync(file, { readOnly: true }); } catch (e) { refuse('records', `${file}: ${e.message}`); }
}

const query = (db, file, sql, params) => { try { return db.prepare(sql).all(...params); } catch (e) { refuse('records', `${file}: ${e.message}`); } };

/**
 * The conversation Mirror recorded for `session` in its CLI store (cli_store.Store._infos: the first message's text
 * is the title, the latest message's directory and model are the conversation's). Null when the store or the
 * conversation does not exist; a store that cannot be read is refused with code `records`.
 */
export async function readSessionRecord(selection) { return readSessionRecordSync(selection); }

/** readSessionRecord, synchronously: for a caller inside a synchronous command. */
export function readSessionRecordSync({ session, env } = {}) {
  if (typeof session !== 'string' || !SESSION_ID.test(session)) refuse('session', `not a Mirror conversation id: ${JSON.stringify(session)}`);
  const file = cliDatabase(env);
  const db = openDatabase(file);
  if (!db) return null;
  try {
    const rows = query(db, file, 'SELECT entry_id, sequence, timestamp, content, cwd, git_key, model FROM cli_user_messages WHERE conversation_id = ? ORDER BY timestamp, sequence', [session]);
    if (!rows.length) return null;
    const first = rows[0], latest = rows.at(-1);
    const text = String(first.content ?? '').split(/\s+/).filter(Boolean).join(' ');
    return { session, cwd: String(latest.cwd ?? ''), model: String(latest.model ?? ''), git_key: latest.git_key ?? null, title: text.length <= 80 ? text : `${text.slice(0, 79)}…`,
      created_at: String(first.timestamp ?? ''), updated_at: String(latest.timestamp ?? ''), messages: rows.length };
  } finally { db.close(); }
}

// Protocol-buffer wire decoding, enough for AgentMessage (mirror/protocol/agent_pb2, release 0.1.1): varints, fixed
// widths and length-delimited fields; groups and a truncated field are malformed. Field numbers come from the
// release's descriptors (tests pin them against hand-built records).
function readVarint(bytes, at) {
  let value = 0n, shift = 0n, i = at;
  for (;;) {
    if (i >= bytes.length) throw new Error('truncated varint');
    const b = bytes[i++];
    value |= BigInt(b & 0x7f) << shift;
    if (!(b & 0x80)) return [value, i];
    shift += 7n;
    if (shift > 63n) throw new Error('varint too long');
  }
}

/** The fields of one message as {number, wire, value}: value is a BigInt (varint), a Uint8Array (length-delimited) or bytes. */
export function protoFields(bytes) {
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    const [tag, next] = readVarint(bytes, i);
    const number = Number(tag >> 3n), wire = Number(tag & 7n);
    i = next;
    if (number === 0) throw new Error('field number 0');
    if (wire === 0) { const [value, n] = readVarint(bytes, i); out.push({ number, wire, value }); i = n; }
    else if (wire === 1 || wire === 5) { const width = wire === 1 ? 8 : 4; if (i + width > bytes.length) throw new Error('truncated fixed field'); out.push({ number, wire, value: bytes.subarray(i, i + width) }); i += width; }
    else if (wire === 2) { const [len, n] = readVarint(bytes, i); const end = n + Number(len); if (end > bytes.length) throw new Error('truncated length-delimited field'); out.push({ number, wire, value: bytes.subarray(n, end) }); i = end; }
    else throw new Error(`unsupported wire type ${wire}`);
  }
  return out;
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
const text = f => f?.wire === 2 ? utf8.decode(f.value) : null;
const message = f => f?.wire === 2 ? protoFields(f.value) : null;
const count = f => f?.wire === 0 ? Number(f.value) : 0;
const field = (fields, number) => fields.findLast(f => f.number === number);

// Usage {1 prompt_tokens, 2 completion_tokens, 3 cached_tokens, 4 cache_write_tokens}: every count a varint.
const decodeUsage = fields => fields && { prompt_tokens: count(field(fields, 1)), completion_tokens: count(field(fields, 2)), cached_tokens: count(field(fields, 3)), cache_write_tokens: count(field(fields, 4)) };
// InferenceConfig {1 model, 2 api, 4 reasoning_effort}, pinned Mirror 0.1.1 protocol descriptors.
const decodeInference = fields => fields && { model: text(field(fields, 1)) ?? '', api: text(field(fields, 2)) ?? '',
  ...(text(field(fields, 4)) ? { reasoning_effort: text(field(fields, 4)) } : {}) };

/**
 * One AgentMessage payload from react_entry (agent_pb2.AgentMessage {2 id, 4 chat, 8 inference, 11 context_window,
 * 14 turn_id}; ChatRecord {3 assistant, 5 usage, 7 success}; ContextWindowRecord {3 compaction}; Compaction
 * {1 model, 2 inference, 5 usage}). Returns what the usage reader needs; throws on a malformed payload.
 */
export function decodeAgentMessage(bytes) {
  const fields = protoFields(bytes);
  const id = text(field(fields, 2));
  if (!id) throw new Error('no entry id');
  const chat = message(field(fields, 4)), window = message(field(fields, 11));
  const payload = chat ? 'chat' : window ? 'context_window' : fields.some(f => [6, 9, 10, 13, 15].includes(f.number)) ? 'other' : 'unknown';
  const out = { id, payload, turn_id: text(field(fields, 14)), inference: decodeInference(message(field(fields, 8))), assistant: false, success: false, usage: null, compaction: null };
  if (chat) {
    out.assistant = field(chat, 3) !== undefined;
    out.success = count(field(chat, 7)) !== 0;
    out.usage = decodeUsage(message(field(chat, 5)));
  }
  const compaction = window && message(field(window, 3));
  if (compaction) out.compaction = { model: text(field(compaction, 1)) ?? '', inference: decodeInference(message(field(compaction, 2))), usage: decodeUsage(message(field(compaction, 5))) };
  return out;
}

// The protocols whose prompt_tokens include cached_tokens (session_usage._input_tokens): Orbit's four buckets are
// disjoint, so input is the prompt less its cache reads. Anthropic counts cache reads apart; the adapter knows no
// hosted Anthropic route, so such a record leaves the total unknown rather than mis-bucketed.
const PROMPT_INCLUDES_CACHE = new Set(['reflection', 'gemini', 'openai-chat-completions', 'openai-chat-completions-non-streaming', 'openrouter', 'openai-responses', 'openai-codex-responses']);

/**
 * The usage a session's records add up to, as the TUI's /usage reports it (session_usage.report): one Usage per
 * assistant record or compaction, counted once per entry id. `entries` are {entry_id, payload} rows. Tokens stay
 * null when no record carries usage or one cannot be normalised; malformed and unknown payloads are counted, not
 * guessed. Cost is never known.
 */
export function aggregateUsage(entries) {
  const seen = new Set(), models = new Set(), apis = new Set();
  let tokens = null, requests = 0, compactions = 0, malformed = 0, unknown = 0, duplicates = 0, unnormalised = 0, assistants = 0;
  const add = (usage, api) => {
    if (!PROMPT_INCLUDES_CACHE.has(api) || usage.cached_tokens > usage.prompt_tokens) { unnormalised++; return; }
    tokens ??= { input: 0, cache_creation: 0, cache_read: 0, output: 0 };
    tokens.input += usage.prompt_tokens - usage.cached_tokens;
    tokens.cache_creation += usage.cache_write_tokens;
    tokens.cache_read += usage.cached_tokens;
    tokens.output += usage.completion_tokens;
  };
  for (const entry of entries ?? []) {
    let record;
    try { record = decodeAgentMessage(entry.payload instanceof Uint8Array ? entry.payload : new Uint8Array(entry.payload ?? [])); } catch { malformed++; continue; }
    const id = entry.entry_id ?? record.id;
    if (seen.has(id)) { duplicates++; continue; }
    seen.add(id);
    if (record.payload === 'unknown') { unknown++; continue; }
    if (record.assistant) {
      assistants++;
      if (record.usage) { requests++; models.add(record.inference?.model || 'unknown'); apis.add(record.inference?.api || ''); add(record.usage, record.inference?.api ?? ''); }
    }
    if (record.compaction?.usage) {
      compactions++;
      const api = record.compaction.inference?.api ?? '';
      models.add(record.compaction.model || record.compaction.inference?.model || 'unknown'); apis.add(api); add(record.compaction.usage, api);
    }
  }
  return { tokens: unnormalised ? null : tokens, requests, assistants, compactions, duplicates, malformed, unknown, unnormalised, models: [...models], apis: [...apis].filter(Boolean), cost_usd: null };
}

/**
 * The usage Mirror recorded for `session` in its agent store (react_session for the workspace, react_entry for the
 * records). Null when the store or the session is absent; a store that cannot be read is refused with code `records`.
 */
export async function readSessionUsage(selection) { return readSessionUsageSync(selection); }

// Mirror 0.1.1 descriptors: ChatRecord.tool=4, AssistantMessage.tool_calls=2,
// AgentMessage.tool_approval=13 (outcome APPROVED=2), task_result=9.
// Approval alone is treated conservatively as execution, even without a result.
export function aggregateIsolation(entries) {
  let tool_requests=0, tool_executions=0, malformed=0;
  for (const entry of entries ?? []) {
    try {
      const fields=protoFields(entry.payload), chat=message(field(fields,4));
      const assistant=chat && message(field(chat,3));
      tool_requests += assistant?.filter(f=>f.number===2).length ?? 0;
      const approval=message(field(fields,13));
      if ((chat && field(chat,4)) || field(fields,9) || (approval && count(field(approval,3))===2)) tool_executions++;
    } catch { malformed++; }
  }
  const usage=aggregateUsage(entries);
  return {inspected:entries?.length>0 && malformed===0 && usage.malformed===0 && usage.unknown===0,
    tool_requests,tool_executions,malformed,requests:usage.requests,assistants:usage.assistants,compactions:usage.compactions};
}

export function readSessionIsolationSync({session,env,database=null}={}) {
  if (typeof session!=='string'||!SESSION_ID.test(session)) refuse('session','invalid Mirror session');
  const file=agentDatabase(env,database),db=openDatabase(file);
  if (!db) return null;
  try {
    const entries=query(db,file,'SELECT entry_id, payload FROM react_entry WHERE session_id = ? ORDER BY sequence',[session]);
    return aggregateIsolation(entries);
  } finally { db.close(); }
}

/** readSessionUsage, synchronously: for a caller inside a synchronous command. */
export function readSessionUsageSync({ session, env, database = null } = {}) {
  if (typeof session !== 'string' || !SESSION_ID.test(session)) refuse('session', `not a Mirror conversation id: ${JSON.stringify(session)}`);
  const file = agentDatabase(env, database);
  const db = openDatabase(file);
  if (!db) return null;
  try {
    const [row] = query(db, file, 'SELECT workspace FROM react_session WHERE id = ?', [session]);
    if (!row) return null;
    const entries = query(db, file, 'SELECT entry_id, payload FROM react_entry WHERE session_id = ? ORDER BY sequence', [session]);
    return { session, workspace: String(row.workspace ?? ''), entries: entries.length, ...aggregateUsage(entries) };
  } finally { db.close(); }
}

/**
 * The exact interactive resume of a session, or a refusal: the id must be recorded in Mirror's CLI store for this
 * worktree and model, and the launch record Orbit kept must name the same provider and model (Mirror records no
 * provider). Unattended resume is refused: exec does not resume in this release.
 */
export async function resumePlan({ session, worktree, provider, model, record, env, executable = null, mode = 'interactive', ...options } = {}) {
  if (Object.hasOwn(options, 'isolatedExecutor') || (record && Object.hasOwn(record, 'isolated_executor'))) {
    executorError('an isolated launch cannot resume through the unrestricted interactive session');
  }
  if (mode !== 'interactive') refuse('resume', `Mirror ${MIRROR_CHECKED.version} resumes only interactively: exec refuses --conversation-id`);
  if (typeof session !== 'string' || !SESSION_ID.test(session)) refuse('session', `not a Mirror conversation id: ${JSON.stringify(session)}`);
  const hosted = HOSTED_PROVIDERS[provider];
  if (!hosted) refuse('provider', `unsupported provider ${JSON.stringify(provider)}: the qualified hosted route is openrouter`);
  if (typeof model !== 'string' || !model.trim() || model.startsWith('-')) refuse('model', `the model must be an explicit id, got ${JSON.stringify(model)}`);
  if (!record || typeof record !== 'object') refuse('record', 'no launch record: Mirror records no provider, so Orbit\'s own record of the launch is required');
  if (record.provider !== provider) refuse('provider', `the session was launched on ${JSON.stringify(record.provider)}, not ${provider}`);
  if (record.model !== model) refuse('model', `the session was launched with model ${JSON.stringify(record.model)}, not ${model}`);
  let cwd = null;
  try { cwd = realpathSync(worktree); } catch { refuse('worktree', `${worktree}: not a directory`); }
  const recorded = await readSessionRecord({ session, env });
  if (!recorded) refuse('session', `conversation ${session} is not in Mirror's CLI store`);
  if (recorded.cwd !== cwd) refuse('worktree', `conversation ${session} was started in ${recorded.cwd}, not ${cwd}`);
  if (recorded.model !== model) refuse('model', `conversation ${session} is recorded with model ${JSON.stringify(recorded.model)}, not ${model}`);
  if (record.worktree && record.worktree !== cwd) refuse('worktree', `the launch record names ${record.worktree}, not ${cwd}`);
  const command = findExecutable(env, executable);
  if (!command) refuse('executable', 'mirror is not on the launch PATH');
  const childEnv = { ...env, MIRROR_SKIP_UPDATE: '1' };
  delete childEnv.MIRROR_WORKSPACE;
  return { command, args: ['--no-update', '--api', hosted.api, '--model', model, '--conversation-id', session], cwd, env: childEnv, interactive: true };
}

// The command line: node lib/mirror-adapter.mjs <capabilities|preflight|plan|launch|session|usage|resume> [options].
// Every subcommand prints JSON; a refusal prints {error: {code, message}} and exits 2. `launch` runs Mirror and waits.
function parseFlags(argv) {
  const flags = Object.create(null), rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { rest.push(a); continue; }
    const equals = a.indexOf('=');
    const key = a.slice(2, equals < 0 ? undefined : equals);
    if (Object.hasOwn(flags, key)) refuse('usage', `duplicate option --${key}`);
    if (equals >= 0) flags[key] = a.slice(equals + 1);
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) flags[key] = argv[++i];
    else flags[key] = true;
  }
  return { flags, rest };
}

/**
 * What one AgentMessage payload did, for a live view of a turn. The shapes are those mirror 0.1.1 writes, read from
 * its agent store: {3 Timestamp {1 seconds, 2 nanos}, 4 chat, 6 notice {1 kind, 2 message}, 11 context_window,
 * 12 tool metadata {2 exit code}}. ChatRecord's 3 assistant holds {2 tool call {3 function {1 name, 2 JSON arguments}},
 * 3 reasoning} and its 4 result holds {2 output, 3 tool name}; a result with no 7 success failed before it ran.
 * Returns {at, usage, events}: events in order, each {kind, at, ...}. Throws on a malformed payload.
 */
export function decodeActivity(bytes) {
  const fields = protoFields(bytes);
  const stamp = message(field(fields, 3));
  const at = stamp ? count(field(stamp, 1)) * 1000 + Math.floor(count(field(stamp, 2)) / 1e6) : null;
  const events = [], event = (kind, extra = {}) => events.push({ kind, at, ...extra });
  const chat = message(field(fields, 4));
  const assistant = chat && message(field(chat, 3));
  if (assistant) {
    const thought = text(field(assistant, 3));
    if (thought) event('thought', { text: thought });
    for (const call of assistant.filter(f => f.number === 2)) {
      const fn = message(field(protoFields(call.value), 3));
      if (fn) event('tool', { name: text(field(fn, 1)) ?? 'tool', args: text(field(fn, 2)) });
    }
  }
  const result = chat && message(field(chat, 4));
  if (result) {
    const metadata = message(field(fields, 12));
    const exit = metadata ? count(field(metadata, 2)) : 0;
    if (exit !== 0 || count(field(chat, 7)) === 0) event('failed', { name: text(field(result, 3)) ?? 'tool', exit, text: text(field(result, 2)) ?? '' });
  }
  const notice = message(field(fields, 6));
  if (notice && text(field(notice, 1)) === 'error') event('error', { text: text(field(notice, 2)) ?? 'error' });
  const window = message(field(fields, 11));
  if (window && field(window, 3)) event('compaction');
  return { at, usage: chat ? decodeUsage(message(field(chat, 5))) : null, events, inference: decodeInference(message(field(fields, 8))) };
}

/**
 * A session's entries after sequence `after`, decoded: {entries, last, malformed}, where `last` is the sequence to
 * pass next. A malformed entry is counted and passed over. Null while the store does not exist; a store that cannot be
 * read is refused with code `records`. Opens and closes the store on each call, so no lock outlives the read.
 */
export function readSessionActivitySync({ session, after = 0, env, database = null } = {}) {
  if (typeof session !== 'string' || !SESSION_ID.test(session)) refuse('session', `not a Mirror conversation id: ${JSON.stringify(session)}`);
  const file = agentDatabase(env, database);
  const db = openDatabase(file);
  if (!db) return null;
  try {
    const rows = query(db, file, 'SELECT sequence, payload FROM react_entry WHERE session_id = ? AND sequence > ? ORDER BY sequence', [session, after]);
    const entries = [];
    let last = after, malformed = 0;
    for (const row of rows) {
      last = Number(row.sequence);
      try { entries.push(decodeActivity(row.payload instanceof Uint8Array ? row.payload : new Uint8Array(row.payload ?? []))); } catch { malformed++; }
    }
    return { entries, last, malformed };
  } finally { db.close(); }
}

export async function main(argv = process.argv.slice(2), { env = process.env, out = process.stdout, spawn = spawnChild } = {}) {
  if (argv[0] === 'isolated-worker') {
    try { return await isolatedWorker(argv.slice(1), env); }
    catch { out.write('MIRROR_RPC_ERROR=isolated executor verification failed\n'); return 1; }
  }
  const print = value => out.write(`${JSON.stringify(value, null, 2)}\n`);
  try {
    const { flags, rest } = parseFlags(argv);
    if (['preflight', 'plan', 'launch'].includes(rest[0]) && rest.length !== 1) refuse('usage', 'unexpected positional argument');
    const supported = ['worktree', 'provider', 'model', 'permission-mode', 'executable', 'reasoning-effort', 'max-iterations', 'database', 'brief', 'log', 'record', 'mode', 'isolated-executor'];
    for (const key of Object.keys(flags)) if (!supported.includes(key)) refuse('usage', `unknown option --${key}`);
    if (Object.hasOwn(flags, 'isolated-executor') && !['preflight', 'plan', 'launch'].includes(rest[0])) {
      executorError('executor selection applies only to a headless launch');
    }
    const selection = () => ({ worktree: flags.worktree ?? process.cwd(), provider: flags.provider ?? 'openrouter', model: flags.model, permissionMode: flags['permission-mode'] ?? 'auto', env, executable: flags.executable ?? null,
      ...(Object.hasOwn(flags, 'isolated-executor') ? { isolatedExecutor: flags['isolated-executor'] } : {}),
      reasoningEffort: flags['reasoning-effort'] ?? null, maxIterations: flags['max-iterations'] ? Number(flags['max-iterations']) : null, database: flags.database ?? null });
    const brief = () => { if (!flags.brief) refuse('brief', '--brief <file> is required'); return readFileSync(flags.brief, 'utf8'); };
    switch (rest[0]) {
      case 'capabilities': print({ checked: MIRROR_CHECKED, capabilities: CAPABILITIES, providers: HOSTED_PROVIDERS, permission_modes: PERMISSION_MODES }); return 0;
      case 'preflight': { const problems = preflight(selection()); print({ ready: !problems.length, problems }); return problems.length ? 1 : 0; }
      case 'plan': { const { env: _env, stdin, ...plan } = launchPlan({ ...selection(), brief: brief() }); print({ ...plan, stdin_bytes: Buffer.byteLength(stdin, 'utf8') }); return 0; }
      case 'launch': {
        const plan = launchPlan({ ...selection(), brief: brief() });
        const handle = launch(plan, { spawn, log: flags.log ?? null });
        const outcome = await handle.done;
        print({ pid: handle.pid, record: plan.record, ...outcome });
        return outcome.state === 'answered' ? 0 : 1;
      }
      case 'session': { const record = await readSessionRecord({ session: rest[1], env }); print(record); return record ? 0 : 1; }
      case 'usage': { const usage = await readSessionUsage({ session: rest[1], env, database: flags.database ?? null }); print(usage); return usage ? 0 : 1; }
      case 'resume': {
        const record = flags.record ? JSON.parse(readFileSync(flags.record, 'utf8')) : null;
        const { env: _env, ...plan } = await resumePlan({ session: rest[1], worktree: flags.worktree ?? process.cwd(), provider: flags.provider ?? 'openrouter', model: flags.model, record, env, executable: flags.executable ?? null, mode: flags.mode ?? 'interactive' });
        print(plan); return 0;
      }
      default: refuse('usage', 'usage: mirror-adapter.mjs capabilities | preflight | plan | launch | session <id> | usage <id> | resume <id>');
    }
  } catch (e) {
    if (!(e instanceof MirrorAdapterError)) throw e;
    print({ error: { code: e.code, message: e.message } });
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main();
