import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeState, decodeState, stateFromHash } from '../public/src/share.js';
import { sanitizeState } from '../public/src/model.js';
import { SAMPLE_COURSES, SAMPLE_TERM, SAMPLE_WEIGHTS } from '../public/src/sample.js';

const state = {
  term: SAMPLE_TERM,
  courses: SAMPLE_COURSES,
  weights: SAMPLE_WEIGHTS,
  rules: { notBefore: '10:00', freeDays: [4], pins: { econ101: 'econ101-l02' } },
  selectedKey: 'cs201-l03|math211-l04|stat200-l03|econ101-l03|phil130-l02',
};

test('encode -> decode keeps the whole term', () => {
  const encoded = encodeState(state);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
  assert.ok(!encoded.includes('='));
  const back = decodeState(encoded);
  assert.equal(back.term.name, 'Spring 2027');
  assert.equal(back.courses.length, 5);
  assert.equal(back.courses[0].sections.length, 5);
  assert.deepEqual(back.rules.freeDays, [4]);
  assert.deepEqual(back.rules.pins, { econ101: 'econ101-l02' });
  assert.equal(back.rules.notBefore, '10:00');
  assert.equal(back.selectedKey, state.selectedKey);
  assert.deepEqual(back.weights, SAMPLE_WEIGHTS);
});

test('hash parsing and bad input', () => {
  const encoded = encodeState(state);
  assert.equal(stateFromHash(`#s=${encoded}`).courses.length, 5);
  assert.equal(stateFromHash('#other=1'), null);
  assert.equal(stateFromHash(null), null);
  assert.equal(decodeState('%%%'), null);
  assert.equal(decodeState(''), null);
  assert.equal(stateFromHash('#s=' + btoa('{"courses": "nope"}')), null);
});

test('sanitizeState repairs or drops what it cannot trust', () => {
  assert.equal(sanitizeState(null), null);
  assert.equal(sanitizeState({ courses: [] }), null);
  const dirty = {
    term: { name: 'T'.repeat(80), startDate: 'soon', weeks: 999 },
    courses: [
      { id: 'a', code: 'A 100', title: 'A', credits: 3, color: 17, sections: [
        { id: 'a1', code: '01', days: [0, 9], start: '9:00', end: '10:00', instructor: 5 },
        { id: 'bad', code: '02', days: [0], start: 'noon', end: 'later' },
      ] },
      { id: 'broken', code: 'B 100', title: 'B', sections: [] },
    ],
    weights: { days: 5, gaps: 'x' },
    rules: { notBefore: '08:00', freeDays: [4, 12], pins: { a: 'nope', ghost: 'x' } },
  };
  const clean = sanitizeState(dirty);
  assert.equal(clean.courses.length, 1);
  assert.equal(clean.courses[0].sections.length, 1);
  assert.equal(clean.courses[0].sections[0].start, '09:00');
  assert.equal(clean.term.name.length, 40);
  assert.equal(clean.term.startDate, '2027-01-11');
  assert.equal(clean.term.weeks, 30);
  assert.deepEqual(clean.rules.freeDays, [4]);
  assert.deepEqual(clean.rules.pins, {});
  assert.equal(clean.weights.days, 5);
  assert.equal(clean.weights.backups, 2);
});
