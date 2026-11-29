import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { shouldPublish } = require('./changelog.js');
const publisher = process.env.PUBLISHER_SCRIPT || resolve('scripts/publish-changelog.py');

function fixture({ body, files = ['src/app.js'], title = 'A product improvement' }) {
  const dir = mkdtempSync(join(process.cwd(), '.test-changelog-'));
  mkdirSync(join(dir, 'changelog'));
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'event.json'), JSON.stringify({
    repository: { full_name: 'rodneyg/SafeDose' },
    pull_request: { number: 42, title, merged_at: '2026-11-29T12:00:00Z', body },
  }));
  const gh = join(dir, 'bin', 'gh');
  writeFileSync(gh, `#!/bin/sh\nif [ "$1" = "repo" ]; then echo rodneyg/SafeDose; else printf '%s\\n' ${files.map(x => `'${x}'`).join(' ')}; fi\n`);
  chmodSync(gh, 0o755);
  return { dir, gh };
}

function runPublisher(f, body) {
  writeFileSync(join(f.dir, 'event.json'), JSON.stringify({
    repository: { full_name: 'rodneyg/SafeDose' },
    pull_request: { number: 42, title: 'A product improvement', merged_at: '2026-11-29T12:00:00Z', body },
  }));
  const result = spawnSync('python3', [publisher], {
    cwd: f.dir, encoding: 'utf8',
    env: { ...process.env, PATH: `${join(f.dir, 'bin')}:${process.env.PATH}`, GITHUB_EVENT_PATH: join(f.dir, 'event.json') },
  });
  assert.equal(result.status, 0, result.stderr);
  return result;
}

test('publisher ignores Not applicable after removing HTML comments', () => {
  const f = fixture({ body: '## Changelog\n<!-- comment -->\nNot applicable: internal maintenance' });
  try {
    runPublisher(f, '## Changelog\n<!-- comment -->\nNot applicable: internal maintenance');
    assert.deepEqual((awaitFiles(f.dir)), []);
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test('publisher ignores pull requests that change only task artifacts', () => {
  const f = fixture({ body: '## Changelog\n### Improved\n- A product improvement', files: ['T-1234/NOTES.md', 'evidence/result.txt'] });
  try {
    runPublisher(f, '## Changelog\n### Improved\n- A product improvement');
    assert.deepEqual(awaitFiles(f.dir), []);
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test('publisher publishes only the notes in their declared groups', () => {
  const body = '## Changelog\n<!-- ignored -->\n### New\n- Quick start\n### Fixed\n- Corrected dose display';
  const f = fixture({ body });
  try {
    runPublisher(f, body);
    const entry = readFileSync(join(f.dir, 'changelog', '2026-11-29-pr-42.md'), 'utf8');
    assert.match(entry, /## New\n- Quick start/);
    assert.match(entry, /## Fixed\n- Corrected dose display/);
    assert.doesNotMatch(entry, /- A product improvement/);
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test('backfill uses the same changelog and artifact exclusions', () => {
  for (const sample of [
    { body: '<!-- ignored -->\nNot applicable: internal', files: ['src/app.js'], expected: false },
    { body: '### Improved\n- note', files: ['T-12/RESULT.md'], expected: false },
    { body: '### Improved\n- note', files: ['src/app.js'], expected: true },
  ]) {
    const f = fixture(sample);
    try {
      process.env.PATH = `${join(f.dir, 'bin')}:${process.env.PATH}`;
      assert.equal(shouldPublish({ number: 42, body: `## Changelog\n${sample.body}` }, f.dir), sample.expected);
    } finally { rmSync(f.dir, { recursive: true, force: true }); }
  }
});

function awaitFiles(dir) {
  return require('node:fs').readdirSync(join(dir, 'changelog'));
}
