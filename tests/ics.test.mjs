import test from 'node:test';
import assert from 'node:assert/strict';
import { buildICS, icsEscape, foldLine, icsFileName } from '../public/src/ics.js';

const sec = (over = {}) => ({
  id: 'cs201-l01', courseId: 'cs201', courseCode: 'CS 201', title: 'Data Structures', code: 'L01',
  days: [0, 2], startMin: 540, endMin: 615, instructor: 'Prof. A. Reyes', room: 'Science 204', ...over,
});
const term = { name: 'Spring 2027', startDate: '2027-01-11', weeks: 15 };

test('one weekly VEVENT per meeting day, repeating for the term', () => {
  const ics = buildICS([sec()], term, { now: '20261221T000000Z' });
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((ics.match(/END:VEVENT/g) || []).length, 2);
  assert.ok(ics.includes('DTSTART:20270111T090000'), 'Monday section starts on the term Monday');
  assert.ok(ics.includes('DTEND:20270111T101500'));
  assert.ok(ics.includes('DTSTART:20270113T090000'), 'Wednesday section lands two days later');
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;COUNT=15'));
  assert.ok(ics.includes('SUMMARY:CS 201 Data Structures · L01'));
  assert.ok(ics.includes('LOCATION:Science 204'));
  assert.ok(ics.includes('DTSTAMP:20261221T000000Z'));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('X-WR-CALNAME:Weekfit — Spring 2027'));
});

test('weekday offsets and custom week counts', () => {
  const ics = buildICS([sec({ days: [1, 3, 4] })], { ...term, weeks: 16 });
  assert.ok(ics.includes('DTSTART:20270112T090000')); // Tuesday
  assert.ok(ics.includes('DTSTART:20270114T090000')); // Thursday
  assert.ok(ics.includes('DTSTART:20270115T090000')); // Friday
  assert.equal((ics.match(/COUNT=16/g) || []).length, 3);
});

test('text values are escaped and lines folded to 75 octets', () => {
  assert.equal(icsEscape('A, B; C\\D\nE'), 'A\\, B\\; C\\\\D\\nE');
  const longTitle = 'An Extremely Long Course Title That Keeps Going, With Commas; and, Semicolons, Until It Is Definitely Longer Than Seventy Five Octets For Sure';
  const ics = buildICS([sec({ title: longTitle, room: 'Room 1, Building A; Floor 3' })], term);
  const rawLines = ics.split('\r\n');
  for (const line of rawLines) assert.ok(new TextEncoder().encode(line).length <= 75, `too long: ${line}`);
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('SUMMARY:CS 201 ' + icsEscape(longTitle) + ' · L01'));
  assert.ok(unfolded.includes('LOCATION:Room 1\\, Building A\\; Floor 3'));
  assert.equal(foldLine('short line'), 'short line');
});

test('file name is derived from the term', () => {
  assert.equal(icsFileName({ name: 'Spring 2027' }), 'weekfit-spring-2027.ics');
  assert.equal(icsFileName({}), 'weekfit-timetable.ics');
  assert.equal(icsFileName({ name: '  !! ' }), 'weekfit-timetable.ics');
});

test('courses are sorted by weekday then start time', () => {
  const ics = buildICS([
    sec({ id: 'late', courseId: 'z', courseCode: 'Z 100', title: 'Zed', days: [0], startMin: 900, endMin: 960 }),
    sec({ id: 'early', courseId: 'a', courseCode: 'A 100', title: 'Ay', days: [0], startMin: 540, endMin: 600 }),
  ], term);
  assert.ok(ics.indexOf('SUMMARY:A 100 Ay · L01') < ics.indexOf('SUMMARY:Z 100 Zed · L01'));
});
