/**
 * Dockerfile & .dockerignore metadata check (#24).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('AC-DOCKER-IMAGE-05: Lean image', () => {
  const df = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
  const di = readFileSync(join(ROOT, '.dockerignore'), 'utf8');
  assert.match(df, /AS build/);
  assert.match(df, /USER node/);
  assert.match(df, /HEALTHCHECK/);
  assert.equal(df.includes('COPY --from=build /app/tests'), false);
  assert.equal(df.includes('COPY --from=build /app/src/ui'), false);
  assert.match(di, /^tests$/m);
  assert.match(di, /^node_modules$/m);
});
