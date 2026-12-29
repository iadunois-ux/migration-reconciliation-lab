import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAttempt } from '../js/scoring.js';

const key = [
  { lineId: 'L02', type: 'wrong_attribute' },
  { lineId: 'L05', type: 'wrong_mapping' },
  { lineId: 'L07', type: 'missing_record' },
];
const perfect = { L02: 'wrong_attribute', L05: 'wrong_mapping', L07: 'missing_record' };
const statuses = (r) => r.results.map((x) => x.status);

test('perfect attempt scores 6 of 6', () => {
  const r = scoreAttempt(perfect, key);
  assert.equal(r.points, 6);
  assert.equal(r.max, 6);
  assert.equal(r.percent, 100);
  assert.deepEqual(r.falseFlags, []);
});

test('no flags scores zero with every error missed', () => {
  const r = scoreAttempt({}, key);
  assert.equal(r.points, 0);
  assert.deepEqual(statuses(r), ['missed', 'missed', 'missed']);
});

test('right line with wrong type earns one point', () => {
  const r = scoreAttempt({ L02: 'wrong_mapping' }, key);
  assert.equal(r.points, 1);
  assert.equal(r.results[0].status, 'wrong_type');
  assert.equal(r.results[0].chosen, 'wrong_mapping');
});

test('a false flag costs one point and is listed', () => {
  const r = scoreAttempt({ ...perfect, L01: 'duplicate_record' }, key);
  assert.equal(r.points, 5);
  assert.deepEqual(r.falseFlags, [{ lineId: 'L01', chosen: 'duplicate_record' }]);
});

test('flagging every line does not earn full marks', () => {
  const all = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`L0${n}`, 'wrong_mapping']));
  const r = scoreAttempt(all, key);
  assert.equal(r.points, 0); // 3 found + 1 right type - 6 false flags, floored
});

test('score never goes below zero', () => {
  const r = scoreAttempt({ L01: 'wrong_mapping', L03: 'wrong_mapping' }, key);
  assert.equal(r.points, 0);
  assert.equal(r.percent, 0);
});

test('duplicate record errors are scored', () => {
  const r = scoreAttempt({ A1: 'duplicate_record' }, [{ lineId: 'A1', type: 'duplicate_record' }]);
  assert.equal(r.points, 2);
});

test('percent is rounded', () => {
  assert.equal(scoreAttempt({ L02: 'wrong_attribute' }, key).percent, 33);
});
