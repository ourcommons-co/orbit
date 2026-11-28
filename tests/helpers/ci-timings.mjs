// Paired with TAP in CI: retain ordinary failures plus per-file wall durations for shard balancing.
import { relative } from 'node:path';

export default async function* timings(source) {
  for await (const { type, data } of source) {
    if (type === 'test:summary' && data.file) {
      yield `CI_TIMING ${JSON.stringify({ file: relative(process.cwd(), data.file), duration_ms: data.duration_ms, success: data.success })}\n`;
    }
  }
}
