const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const REPO = path.resolve(__dirname, '../../..');
const WORK_PARENT = path.join(REPO, '.verify');

// Copy the verifier and the onboarding router into a scratch root so one run can
// use a router that wrongly skips onboarding for a fresh user.
function runOnboardingFlow(mutate) {
  fs.mkdirSync(WORK_PARENT, { recursive: true });
  const root = fs.mkdtempSync(path.join(WORK_PARENT, 'onboarding-flow-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
    fs.cpSync(path.join(REPO, 'scripts/verify'), path.join(root, 'scripts/verify'), { recursive: true });
    fs.mkdirSync(path.join(root, 'lib'), { recursive: true });
    let router = fs.readFileSync(path.join(REPO, 'lib/onboardingState.ts'), 'utf8');
    if (mutate) {
      const changed = router.replace("if (onboardingComplete !== 'true') return ONBOARDING_ROUTE;", '');
      expect(changed).not.toBe(router);
      router = changed;
    }
    fs.writeFileSync(path.join(root, 'lib/onboardingState.ts'), router);
    const result = cp.spawnSync(process.execPath, [path.join(root, 'scripts/verify/index.js'), 'run', 'onboarding'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, VERIFY_UPDATE_BASELINES: '' },
    });
    return { status: result.status, out: JSON.parse(result.stdout) };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('onboarding flow passes when a fresh user is routed to onboarding', () => {
  const { status, out } = runOnboardingFlow(false);
  expect(status).toBe(0);
  expect(out.ok).toBe(true);
});

test('onboarding flow fails when the launch router skips onboarding for a fresh user', () => {
  const { status, out } = runOnboardingFlow(true);
  expect(status).toBe(1);
  expect(out.ok).toBe(false);
});
