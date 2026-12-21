import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseClock, formatClock, formatClock12, formatDuration, parseDayPattern, patternLabel, sectionWhen,
} from '../public/src/time.js';

test('parseClock reads 24-hour and 12-hour times', () => {
  assert.equal(parseClock('09:30'), 570);
  assert.equal(parseClock('9:05'), 545);
  assert.equal(parseClock('13:00'), 780);
  assert.equal(parseClock('9 am'), 540);
  assert.equal(parseClock('2:15pm'), 855);
  assert.equal(parseClock('12:00am'), 0);
  assert.equal(parseClock('12:30 pm'), 750);
  assert.equal(parseClock(615), 615);
});

test('parseClock rejects nonsense', () => {
  assert.equal(parseClock(''), null);
  assert.equal(parseClock('banana'), null);
  assert.equal(parseClock('25:00'), null);
  assert.equal(parseClock('10:75'), null);
  assert.equal(parseClock('13:00 pm'), null);
  assert.equal(parseClock(null), null);
});

test('formatClock pads hours and minutes', () => {
  assert.equal(formatClock(570), '09:30');
  assert.equal(formatClock(480), '08:00');
  assert.equal(formatClock(1065), '17:45');
  assert.equal(formatClock12(570), '9:30 AM');
  assert.equal(formatClock12(780), '1:00 PM');
  assert.equal(formatClock12(0), '12:00 AM');
  assert.equal(formatClock12(720), '12:00 PM');
});

test('formatDuration reads like a human', () => {
  assert.equal(formatDuration(45), '45m');
  assert.equal(formatDuration(60), '1h');
  assert.equal(formatDuration(75), '1h 15m');
  assert.equal(formatDuration(150), '2h 30m');
  assert.equal(formatDuration(5), '5m');
});

test('parseDayPattern accepts common college codes', () => {
  assert.deepEqual(parseDayPattern('MW'), [0, 2]);
  assert.deepEqual(parseDayPattern('TR'), [1, 3]);
  assert.deepEqual(parseDayPattern('TuTh'), [1, 3]);
  assert.deepEqual(parseDayPattern('MWF'), [0, 2, 4]);
  assert.deepEqual(parseDayPattern('M/W/F'), [0, 2, 4]);
  assert.deepEqual(parseDayPattern('W F'), [2, 4]);
  assert.deepEqual(parseDayPattern('TTh'), [1, 3]);
  assert.deepEqual(parseDayPattern('XYZ'), []);
  assert.deepEqual(parseDayPattern('WM'), [0, 2]);
  assert.deepEqual(parseDayPattern([3, 1, 1]), [1, 3]);
});

test('patternLabel and sectionWhen', () => {
  assert.equal(patternLabel([2, 0]), 'MW');
  assert.equal(patternLabel([1, 3]), 'TR');
  assert.equal(patternLabel([4]), 'F');
  assert.equal(sectionWhen({ days: [0, 2], start: 540, end: 615 }), 'MW 09:00–10:15');
});
