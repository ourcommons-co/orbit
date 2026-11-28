// What the drain's pre-launch protocol asks of a task file, for the fixtures that write one (helpers/drain-fixture.mjs,
// agent-stub.mjs): a kind, and a criterion with a check for each of its required tags, in place of `new`'s empty list.
import { readFileSync, writeFileSync } from 'node:fs';

const CRITERIA = `kind: docs
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: The fixture's docs are accurate.
    check: { command: 'true', expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: The fixture's suite passes.
    check: { command: 'true', expected_exit: 0 }
`;

export const makeReady = (file) => writeFileSync(file, readFileSync(file, 'utf8').replace('acceptance_criteria: []\n', CRITERIA));
