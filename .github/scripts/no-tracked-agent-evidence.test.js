const { execFileSync } = require('node:child_process');
const trackedFiles = execFileSync('git', ['ls-files', '-z'], { encoding: 'buffer' })
  .toString('utf8')
  .split('\0')
  .filter(Boolean);
const trackedEvidence = trackedFiles.filter((file) => file === 'evidence' || file.startsWith('evidence/'));

if (trackedEvidence.length > 0) {
  console.error(`Agent task files must not be tracked under evidence/:\n${trackedEvidence.join('\n')}`);
  process.exit(1);
}

console.log('No files are tracked under evidence/.');
