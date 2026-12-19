import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { requestedGuestCapabilities, type GuestIconPack } from '../dist/index.js';
import { guestIconPacksSchema } from '../dist/schemas.js';

test('a strict host can use parsed icon packs in its installed catalog', () => {
  const iconPacks: GuestIconPack[] = guestIconPacksSchema.parse([{
    id: 'pixel', name: 'Pixel', icons: { cat: 'cat.png' }, leadAppearance: { randomColor: false },
  }]);
  const installed = { iconPacks, filesystem: [] };
  assert.deepEqual(requestedGuestCapabilities(installed), []);
  const result = spawnSync('bun', [
    'run', 'tsc', '--ignoreConfig', '--noEmit', '--strict', '--exactOptionalPropertyTypes',
    '--skipLibCheck', '--module', 'preserve', '--target', 'es2022', '--types', 'node', fileURLToPath(import.meta.url),
  ], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
