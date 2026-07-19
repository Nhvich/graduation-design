import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('style.css does not keep the legacy global route action block that conflicts with the new sidebar cards', () => {
  const stylePath = resolve(process.cwd(), 'frontend/src/style.css');
  const css = readFileSync(stylePath, 'utf8');

  assert.equal(
    /\.route-actions\s*\{[\s\S]*?position:\s*absolute;/.test(css),
    false
  );
});
