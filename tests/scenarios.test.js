import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { totals, expandLines, diffLedgers, validateScenario } from '../js/ledger.js';

const dir = new URL('../scenarios/', import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
const listed = read('index.json').scenarios.map((s) => s.file);

test('every scenario file is listed in index.json', () => {
  const onDisk = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json');
  assert.deepEqual([...listed].sort(), onDisk.sort());
});

for (const file of listed) {
  test(`${file}: arithmetic and answer key are consistent`, () => {
    assert.deepEqual(validateScenario(read(file)), []);
  });
}

test('scenario 1 totals match the specification', () => {
  const s = read('scenario-01.json');
  assert.deepEqual(totals(expandLines(s, 'legacy')), { dr: 800000, cr: 800000, difference: 0 });
  assert.deepEqual(totals(expandLines(s, 'erp')), { dr: 800000, cr: 787500, difference: 12500 });
});

test('scenario 1 has exactly the three planted errors', () => {
  const s = read('scenario-01.json');
  assert.deepEqual(diffLedgers(expandLines(s, 'legacy'), expandLines(s, 'erp')), [
    { lineId: 'L02', type: 'wrong_attribute' },
    { lineId: 'L05', type: 'wrong_mapping' },
    { lineId: 'L07', type: 'missing_record' },
  ]);
});

// The checker itself must catch the mistakes a scenario author could make.
test('validator rejects a changed amount', () => {
  const s = read('scenario-01.json');
  s.erp[0].amount += 1;
  assert.ok(validateScenario(s).length > 0);
});

test('validator rejects an incomplete answer key', () => {
  const s = read('scenario-01.json');
  s.errors.pop();
  assert.match(validateScenario(s).join(), /Answer key/);
});

test('diff detects a duplicated record', () => {
  const line = { id: 'A1', account: '101000', drcr: 'Dr', amount: 5 };
  assert.deepEqual(diffLedgers([line], [line, { ...line }]), [{ lineId: 'A1', type: 'duplicate_record' }]);
});

test('totals do not drift on cents', () => {
  const lines = [0.1, 0.2].map((amount) => ({ drcr: 'Dr', amount }));
  assert.equal(totals(lines).dr, 0.3);
});
