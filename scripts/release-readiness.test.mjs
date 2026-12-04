import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const packageLock = JSON.parse(await readFile(new URL('../package-lock.json', import.meta.url), 'utf8'));
const ci = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('web export stays offline, uses bounded workers, and has a pinned Expo CLI', () => {
  assert.match(packageJson.scripts['build:web'], /EXPO_OFFLINE=1/);
  assert.match(packageJson.scripts['build:web'], /expo export .* --max-workers 2(?: |$)/);
  assert.equal(packageJson.dependencies['@expo/cli'], '0.22.26');
  assert.equal(packageLock.packages[''].dependencies['@expo/cli'], '0.22.26');
});

test('the complete Jest suite is split into four deterministic shards', () => {
  assert.match(ci, /shard: \['1\/4', '2\/4', '3\/4', '4\/4'\]/);
  assert.match(ci, /npm test -- --ci --runInBand --shard=\$\{\{ matrix\.shard \}\}/);
});
