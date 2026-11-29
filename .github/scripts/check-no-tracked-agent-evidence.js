const { execFileSync } = require('node:child_process');
const { test } = require('node:test');

test('no agent task artifacts are tracked under evidence or root task folders', () => {
const trackedFiles = execFileSync('git', ['ls-files', '-z'], { encoding: 'buffer' })
  .toString('utf8')
  .split('\0')
  .filter(Boolean);
const trackedEvidence = trackedFiles.filter((file) => file === 'evidence' || file.startsWith('evidence/'));
const trackedRootTasks = trackedFiles.filter((file) => /^T-\d+\//.test(file));

if (trackedEvidence.length > 0 || trackedRootTasks.length > 0) {
  console.error(`Agent task files must not be tracked under evidence/ or root T-<digits>/ folders:\n${[...trackedEvidence, ...trackedRootTasks].join('\n')}`);
  process.exit(1);
}

console.log('No files are tracked under evidence/ or root T-<digits>/ folders.');
});
