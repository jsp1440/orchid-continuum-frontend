import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

it('executes the native Featured Genus release-binding acceptance cases', () => {
  const result = spawnSync(
    process.execPath,
    [
      '--test',
      '--test-reporter=tap',
      fileURLToPath(new URL('./featured-genus-release-binding.node-test.mjs', import.meta.url)),
    ],
    { encoding: 'utf8', timeout: 60000 },
  );

  expect(result.error, result.stderr).toBeUndefined();
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  expect(result.stdout).toMatch(/^# tests 9$/m);
  expect(result.stdout).toMatch(/^# pass 9$/m);
  expect(result.stdout).toMatch(/^# fail 0$/m);
  expect(result.stdout).toMatch(/^# skipped 0$/m);
}, 65000);
