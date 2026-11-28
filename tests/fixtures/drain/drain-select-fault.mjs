// The real loop (ops/drain.mjs) with a selector that fails: the test that a fault in the projected plans is the field's
// `error` and changes no launch (docs/DRAIN.md, "The projected plans").
import { main } from '../../../ops/drain.mjs';

const selectPlans = () => { throw new Error('the selector failed on purpose'); };

main(process.argv.slice(2), process.env, { selectPlans }).then((code) => { process.exitCode = code; });
