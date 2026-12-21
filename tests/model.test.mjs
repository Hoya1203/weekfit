import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSectionsText, buildCourse, uniqueId, PALETTE } from '../public/src/model.js';
import { SAMPLE_COURSES } from '../public/src/sample.js';

test('parseSectionsText reads a normal pasted list', () => {
  const { sections, errors } = parseSectionsText(
    ['L01  MW 10:00-11:15  Dr. Reyes  Science 204',
      'L02 TR 13:00–14:15 · Prof. Khan',
      '001 Tue/Thu 9:00am-10:15am  A. Rivera  Room 12',
      'S2 F 14:00-16:45',
      '# comment line is ignored',
      ''].join('\n'),
    'hist210',
  );
  assert.equal(errors.length, 0);
  assert.equal(sections.length, 4);
  assert.deepEqual(sections[0], { id: 'hist210-l01', code: 'L01', days: [0, 2], start: '10:00', end: '11:15', instructor: 'Dr. Reyes', room: 'Science 204' });
  assert.equal(sections[1].days.join(','), '1,3');
  assert.equal(sections[1].instructor, 'Prof. Khan');
  assert.equal(sections[1].room, '');
  assert.equal(sections[2].code, '001');
  assert.equal(sections[2].start, '09:00');
  assert.equal(sections[2].end, '10:15');
  assert.equal(sections[2].instructor, 'A. Rivera');
  assert.equal(sections[2].room, 'Room 12');
  assert.deepEqual(sections[3].days, [4]);
  assert.equal(new Set(sections.map((s) => s.id)).size, 4);
});

test('parseSectionsText explains bad lines without guessing', () => {
  const { sections, errors } = parseSectionsText('L01 MW 10:00-11:15\nL02 MW lunchtime\nL03 MW 14:00-13:00\nL04 10:00-11:00', 'x1');
  assert.equal(sections.length, 1);
  assert.equal(errors.length, 3);
  assert.deepEqual(errors.map((e) => e.line), [2, 3, 4]);
  assert.match(errors[0].message, /time range/i);
  assert.match(errors[1].message, /end must be after start/i);
  assert.match(errors[2].message, /meeting days/i);
});

test('buildCourse validates and assigns unique ids and colours', () => {
  assert.match(buildCourse({ code: '', title: 'X' }).error, /code/i);
  assert.match(buildCourse({ code: 'CS 1', title: '' }).error, /title/i);
  assert.match(buildCourse({ code: 'CS 1', title: 'X', sectionsText: 'oops' }).error, /Line 1/);
  assert.match(buildCourse({ code: 'CS 1', title: 'X', sectionsText: '' }).error, /at least one section/i);
  const built = buildCourse({ code: 'hist 210', title: 'Modern History', credits: '3', sectionsText: 'L01 MW 10:00-11:15', existing: SAMPLE_COURSES });
  assert.equal(built.course.id, 'hist-210');
  assert.equal(built.course.code, 'HIST 210');
  assert.equal(built.course.credits, 3);
  assert.equal(built.course.color, SAMPLE_COURSES.length % PALETTE.length);
  assert.equal(built.course.sections[0].id, 'hist-210-l01');
  const again = buildCourse({ code: 'HIST 210', title: 'Modern History', sectionsText: 'L01 MW 10:00-11:15', existing: [...SAMPLE_COURSES, built.course] });
  assert.equal(again.course.id, 'hist-210-2');
  assert.equal(again.course.sections[0].id, 'hist-210-2-l01');
});

test('uniqueId helper', () => {
  assert.equal(uniqueId('a', new Set()), 'a');
  assert.equal(uniqueId('a', new Set(['a', 'a-2'])), 'a-3');
});
