// CLI-only preload for semantic token-provider fixtures. Real subprocess I/O and
// Date still run; command deadlines stay frozen. Timeout tests do not load this.
// Pass with --import, not NODE_OPTIONS, so fixture commands do not inherit it.
import { mock } from 'node:test';
mock.timers.enable({ apis: ['setTimeout'] });
