import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the conda recipe and package.json share a version', () => {
  const { version } = JSON.parse(read('package.json'));
  assert.equal(read('conda/recipe.yaml').match(/^  version: "([^"]+)"$/m)?.[1], version);
});
