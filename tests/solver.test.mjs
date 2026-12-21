import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_COURSES } from '../public/src/sample.js';
import {
  solve, clashes, isConflictFree, normalizeSection, allowedSections, rawCombinations, explainInfeasible, MAX_PLANS,
} from '../public/src/solver.js';

const courses = SAMPLE_COURSES.map((c) => ({ ...c, sections: c.sections.map(normalizeSection) }));

test('normalizeSection turns strings into minutes', () => {
  const s = normalizeSection({ id: 'x', days: [2, 0, 2], start: '10:00', end: '11:15' });
  assert.deepEqual(s.days, [0, 2]);
  assert.equal(s.startMin, 600);
  assert.equal(s.endMin, 675);
  assert.equal(clashes(s, { days: [2], startMin: 675, endMin: 700 }), false, 'touching edges do not clash');
  assert.equal(clashes(s, { days: [2], startMin: 674, endMin: 700 }), true);
  assert.equal(clashes(s, { days: [1], startMin: 600, endMin: 675 }), false, 'different days do not clash');
});

test('sample term: 1,500 raw combinations collapse to 454 conflict-free plans', () => {
  assert.equal(rawCombinations(courses), 1500);
  const res = solve(courses, {});
  assert.equal(res.validCount, 454);
  assert.equal(res.truncated, false);
  assert.equal(res.emptyCourses.length, 0);
  assert.ok(res.nodes < 5000);
});

test('every enumerated plan is conflict-free and picks one section per course', () => {
  const res = solve(courses, {});
  for (const plan of res.plans) {
    assert.equal(plan.sections.length, courses.length);
    assert.equal(isConflictFree(plan.sections), true);
    for (const c of courses) assert.ok(c.sections.some((s) => s.id === plan.picks[c.id]));
  }
  // no duplicate plans
  assert.equal(new Set(res.plans.map((p) => p.sections.map((s) => s.id).join('|'))).size, res.plans.length);
});

test('hard rules shrink the space: free Friday, not-before, pins', () => {
  assert.equal(solve(courses, { freeDays: [4] }).validCount, 231);
  assert.equal(solve(courses, { notBefore: '09:00' }).validCount, 245);
  assert.equal(solve(courses, { notBefore: '10:00' }).validCount, 89);
  assert.equal(solve(courses, { notBefore: '11:00' }).validCount, 24);
  assert.equal(solve(courses, { pins: { econ101: 'econ101-l01' } }).validCount, 102);
});

test('rules are actually respected in every returned plan', () => {
  const rules = { freeDays: [4], notBefore: '09:00', pins: { cs201: 'cs201-l03' } };
  const res = solve(courses, rules);
  assert.ok(res.validCount > 0);
  for (const plan of res.plans) {
    assert.equal(plan.picks.cs201, 'cs201-l03');
    for (const s of plan.sections) {
      assert.ok(s.startMin >= 540);
      assert.equal(s.days.includes(4), false);
    }
  }
});

test('a pinned section banned by a free-day rule empties its course', () => {
  const res = solve(courses, { freeDays: [4], pins: { econ101: 'econ101-l01' } });
  assert.equal(res.validCount, 0);
  assert.deepEqual(res.emptyCourses, ['econ101']);
});

test('infeasible rules come with real, ranked fixes', () => {
  const rules = { freeDays: [4], pins: { econ101: 'econ101-l01' } };
  const { relaxations, drops } = explainInfeasible(courses, rules);
  const labels = relaxations.map((r) => r.label);
  assert.ok(labels.includes('Allow Fri classes'));
  assert.ok(labels.includes('Unlock ECON 101 L01'));
  for (const r of relaxations) {
    assert.ok(r.count > 0);
    assert.ok(solve(courses, { ...rules, ...r.patch }).validCount > 0, `patch for ${r.label} really unlocks plans`);
  }
  assert.ok(drops.some((d) => d.courseId === 'econ101'));
  for (const d of drops) assert.ok(solve(d.patch.courses, { ...rules, pins: d.patch.pins }).validCount > 0);
});

test('always-clashing pair is reported as a hard conflict', () => {
  const made = [
    { id: 'a', code: 'A 100', title: 'A', credits: 3, color: 0, sections: [{ id: 'a1', code: '01', days: [0], start: '09:00', end: '10:15' }] },
    { id: 'b', code: 'B 100', title: 'B', credits: 3, color: 1, sections: [{ id: 'b1', code: '01', days: [0], start: '09:30', end: '10:45' }] },
  ];
  const { hardConflicts, relaxations, drops } = explainInfeasible(made, {});
  assert.deepEqual(hardConflicts, [{ a: 'A 100', b: 'B 100' }]);
  assert.equal(relaxations.length, 0);
  assert.equal(drops.length, 2);
});

test('solver caps runaway searches', () => {
  const wide = [
    { id: 'x', code: 'X', title: 'X', credits: 1, color: 0, sections: Array.from({ length: 40 }, (_, i) => ({ id: `x${i}`, code: `${i}`, days: [i % 5], start: '09:00', end: '09:50' })) },
    { id: 'y', code: 'Y', title: 'Y', credits: 1, color: 1, sections: Array.from({ length: 40 }, (_, i) => ({ id: `y${i}`, code: `${i}`, days: [(i + 1) % 5], start: '10:00', end: '10:50' })) },
    { id: 'z', code: 'Z', title: 'Z', credits: 1, color: 2, sections: Array.from({ length: 40 }, (_, i) => ({ id: `z${i}`, code: `${i}`, days: [(i + 2) % 5], start: '11:00', end: '11:50' })) },
  ];
  const res = solve(wide, {}, { maxPlans: 25 });
  assert.equal(res.validCount, 25);
  assert.equal(res.truncated, true);
  assert.ok(MAX_PLANS > 1000);
});

test('no courses means no plans, not a crash', () => {
  const res = solve([], {});
  assert.equal(res.validCount, 0);
  assert.deepEqual(res.plans, []);
  assert.equal(rawCombinations([]), 0);
});

test('allowedSections filters by notBefore and free days', () => {
  const econ = courses.find((c) => c.id === 'econ101');
  assert.equal(allowedSections(econ, {}).length, 4);
  assert.equal(allowedSections(econ, { notBefore: '10:00' }).length, 3);
  assert.equal(allowedSections(econ, { freeDays: [4] }).length, 3);
  assert.equal(allowedSections(econ, { pins: { econ101: 'econ101-l02' } }).length, 1);
});
