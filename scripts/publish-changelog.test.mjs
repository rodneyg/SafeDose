import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, chmodSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const publisher = process.env.PUBLISHER_SCRIPT || resolve('scripts/publish-changelog.py');
const changelogScript = process.env.CHANGELOG_SCRIPT || resolve('scripts/changelog.js');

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

test('publisher discards an unterminated HTML comment', () => {
  const f = fixture({ body: '## Changelog\n<!-- hidden internal note\n### Improved\n- This must not publish' });
  try {
    runPublisher(f, '## Changelog\n<!-- hidden internal note\n### Improved\n- This must not publish');
    assert.deepEqual(awaitFiles(f.dir), []);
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

test('backfill command skips internal entries and still drafts product notes', () => {
  for (const sample of [
    { body: '<!-- ignored -->\nNot applicable: internal', files: ['src/app.js'], expected: false },
    { body: '<!-- hidden internal note\n### Improved\n- This must not publish', files: ['src/app.js'], expected: false },
    { body: '### Improved\n- note', files: ['T-12/RESULT.md'], expected: false },
    { body: '### Improved\n- note', files: ['src/app.js'], expected: true },
  ]) {
    const f = fixture(sample);
    mkdirSync(join(f.dir, 'scripts'));
    copyFileSync(changelogScript, join(f.dir, 'scripts', 'changelog.js'));
    const pr = {
      number: 42, merged_at: '2026-11-29T12:00:00Z', title: 'Backfill title',
      body: `## Changelog\n${sample.body}`, base: { ref: 'main' }, head: { ref: 'feature' },
    };
    writeFileSync(join(f.dir, 'pulls.json'), JSON.stringify([[pr]]));
    writeFileSync(f.gh, `#!/bin/sh\ncase "$*" in\n  'repo view'*) echo rodneyg/SafeDose ;;\n  *'pulls?state=closed'*) cat "$PR_LIST" ;;\n  *'pulls/42/files'*) printf '%s\\n' ${sample.files.map(x => `'${x}'`).join(' ')} ;;\n  *) exit 2 ;;\nesac\n`);
    chmodSync(f.gh, 0o755);
    try {
      const env = { ...process.env, PATH: `${join(f.dir, 'bin')}:${process.env.PATH}`, PR_LIST: join(f.dir, 'pulls.json') };
      delete env.GITHUB_EVENT_PATH;
      const result = spawnSync(process.execPath, [join(f.dir, 'scripts', 'changelog.js'), 'add'], {
        cwd: f.dir, encoding: 'utf8', env,
      });
      assert.equal(result.status, 0, result.stderr);
      const entry = join(f.dir, 'changelog', '2026-11-29-pr-42.md');
      assert.equal(existsSync(entry), sample.expected, JSON.stringify(sample));
    } finally { rmSync(f.dir, { recursive: true, force: true }); }
  }
});

function awaitFiles(dir) {
  return require('node:fs').readdirSync(join(dir, 'changelog'));
}
