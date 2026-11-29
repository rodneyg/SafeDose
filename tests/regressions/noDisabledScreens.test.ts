import fs from 'node:fs';
import path from 'node:path';

describe('disabled screens', () => {
  test('does not publish files under app/_tabs_disabled', () => {
    const disabledScreensPath = path.join(process.cwd(), 'app', '_tabs_disabled');

    expect(fs.existsSync(disabledScreensPath)).toBe(false);
  });
});
