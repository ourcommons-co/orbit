// Import before production modules in ANSI fixture tests: style.mjs reads colour preferences at module load.
// Node isolates each test file in its own process; shell children inherit this fixture's color mode.
// Tests of production defaults must clear these preferences in a fresh child environment.
delete process.env.NO_COLOR;
process.env.FORCE_COLOR = '1';
