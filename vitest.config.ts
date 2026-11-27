// Vitest is NOT this project's test runner.
//
// Every test in this repository is written for Node's native test runner
// (`node:test` + `node:assert/strict`). Vitest cannot execute those: it registers
// suites through its own global API, so importing a `node:test` file makes it
// discover zero suites and report "No test suite found in file" for each one.
// Two further modules (identity-api.gate.mjs, local-supabase-api.gate.mjs)
// export verification gates and define no tests at all.
//
// Vitest is not a dependency of this project and has never been configured, so
// `npx vitest` fetches it ad hoc and then runs it with its default glob over
// files it fundamentally cannot load. This config exists to turn that confusing
// nine-suite failure into one actionable message.
//
// Run the real suites with:
//   npm test        server + static suites, no infrastructure required
//   npm run test:db database contract suites, needs `npm run local:setup` first
//   npm run test:all both
//
// Note: this file intentionally imports nothing, not even `vitest/config`.
// Vitest is absent from node_modules, so such an import could not resolve.

const message = [
  '',
  'Vitest is not the test runner for this project.',
  '',
  'Every suite here is written for the Node native runner (node:test +',
  "node:assert/strict), which Vitest cannot load -- it reports \"No test suite",
  'found in file\" for each one. Vitest is not a dependency and has never been',
  'configured; `npx vitest` downloads it on demand and runs it against files it',
  'cannot execute.',
  '',
  'Use instead:',
  '  npm test          server + static suites (no infrastructure needed)',
  '  npm run test:db   database contract suites (run local:setup first)',
  '  npm run test:all  everything',
  '',
].join('\n');

// Named to satisfy import/no-anonymous-default-export.
const config = { test: { include: [] as string[] } };

console.error(message);
process.exit(1);

// Unreachable, but keeps `vitest` from silently falling back to its default glob
// if this exit is ever bypassed. Deliberately not importing `vitest/config`.
export default config;