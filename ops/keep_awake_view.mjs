// Pure text over observations. No process inspection or repository writes here.
import { fitRow } from './menu_sections.mjs';
import { wrap } from './markdown_view.mjs';
import { paint } from './style.mjs';
import { MAX_AGE, status } from './keep_awake.mjs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const states = new Set(['Off', 'Starting', 'On', 'Stopping', 'Failed', 'Unknown', 'Unsupported']);
const flat = text => String(text || '').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
export function observation(value, now = Date.now()) {
  if (!states.has(value?.state) || !Number.isFinite(value.observedAt) || now < value.observedAt || now - value.observedAt > MAX_AGE)
    return { state: 'Unknown', detail: 'Observation unavailable or stale; waiting for a local refresh.' };
  const startedAt = value.state === 'On' && Number.isFinite(value.startedAt)
    && value.startedAt > 0 && value.startedAt <= value.observedAt ? value.startedAt : null;
  return { state: value.state, detail: flat(value.detail), startedAt };
}
export function summary(value, now) { return `${observation(value, now).state} · Orbit assertion`; }
const DAY = 86_400_000;
function ageText(age, words = false) {
  const [count, unit, short] = age < 3_600_000 ? [Math.floor(age / 60_000), 'minute', 'm']
    : age < 2 * DAY ? [Math.floor(age / 3_600_000), 'hour', 'h'] : [Math.floor(age / DAY), 'day', 'd'];
  return words ? `${count} ${unit}${count === 1 ? '' : 's'}` : `${count}${short}`;
}
export function row(value, { now = Date.now(), width = 0 } = {}) {
  const { state, startedAt } = observation(value, now);
  const age = startedAt == null ? null : now - startedAt;
  const role = state === 'On' ? (age > DAY ? 'warn' : 'ok') : ['Failed', 'Unknown'].includes(state) ? 'warn' : 'info';
  return fitRow(paint(role, `KEEP AWAKE · ${state}${age == null ? '' : ` · ${ageText(age)}`}`), width);
}
export function pane(value, { now = Date.now(), width = 80 } = {}) {
  const { detail, startedAt } = observation(value, now);
  return [row(value, { now, width }), 'Orbit assertion · this host and OS user', '', detail,
    ...(startedAt == null ? [] : [`On since ${new Date(startedAt).toISOString()} (${ageText(now - startedAt, true)}).`]),
    'On prevents idle system sleep on battery or AC. Screen sleep is allowed.',
    'Continues after Ops and terminal closure until Off or restart. Uses more power.',
    'Off releases only Orbit’s assertion. Other apps may still prevent sleep.',
    'Explicit sleep and closed-lid operation are not covered. No permanent power settings change.', '',
    'Enter opens explicit On / Off / Back choices. Focus changes nothing.',
  ].flatMap(line => wrap(line, Math.max(1, width))).join('\n') + '\n';
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(pane(await status(), { width: Number(process.env.FZF_PREVIEW_COLUMNS || process.env.COLUMNS) || 80 }));
}
