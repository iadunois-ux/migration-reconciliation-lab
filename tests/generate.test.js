import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateScenario } from '../js/generate.js';
import { validateScenario } from '../js/ledger.js';

test('2,000 random ledgers per level are all sound', () => {
  for (const level of [1, 2, 3]) {
    for (let seed = 0; seed < 2000; seed += 1) {
      const s = generateScenario(seed, level);
      assert.deepEqual(validateScenario(s), [], `level ${level} seed ${seed}`);
      assert.ok(s.legacy.every((l) => l.amount > 0));
    }
  }
});

test('the same seed gives the same ledger', () => {
  assert.deepEqual(generateScenario(42, 3), generateScenario(42, 3));
  assert.notDeepEqual(generateScenario(42, 3).legacy, generateScenario(43, 3).legacy);
});

test('random ledgers use the same account titles as the scenario files', () => {
  const dir = new URL('../scenarios/', import.meta.url);
  const read = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  const written = Object.assign({}, ...read('index.json').scenarios.map((s) => read(s.file).accounts));
  for (let seed = 0; seed < 50; seed += 1) {
    for (const [number, account] of Object.entries(generateScenario(seed, 3).accounts)) {
      if (written[number]) assert.deepEqual(account, written[number], number);
    }
  }
});
