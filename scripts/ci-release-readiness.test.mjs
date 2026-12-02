import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

function job(name) {
  const match = workflow.match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [a-z][a-z-]*:|\\Z)`, 'm'));
  assert.ok(match, `${name} job must exist`);
  return match[1];
}

test('web export has an independent bounded CI job', () => {
  const web = job('web-export');
  assert.match(web, /timeout-minutes: 10/);
  assert.match(web, /npm run build:web/);
  assert.match(web, /web-export-smoke\.mjs dist/);
  assert.doesNotMatch(web, /build:native|--platform (?:ios|android)/);
});

test('native bundles are exported once outside the web job', () => {
  const native = job('native-export');
  assert.match(native, /npm run build:native/);
  assert.equal((workflow.match(/npm run build:native/g) ?? []).length, 1);
  assert.equal((workflow.match(/expo export --platform (?:ios|android)/g) ?? []).length, 0);
});

test('the complete Jest suite is split into two blocking shards', () => {
  const fullSuite = job('full-suite');
  assert.match(fullSuite, /fail-fast: false/);
  assert.match(fullSuite, /shard: \['1\/2', '2\/2'\]/);
  assert.match(fullSuite, /npm test -- --runInBand --shard=\$\{\{ matrix\.shard \}\}/);
  assert.doesNotMatch(fullSuite, /forceExit|passWithNoTests/);
});
