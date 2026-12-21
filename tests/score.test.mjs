import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_COURSES, SAMPLE_WEIGHTS } from '../public/src/sample.js';
import { solve, normalizeSection, isConflictFree } from '../public/src/solver.js';
import {
  lunchFreeMinutes, dayLayout, planFeatures, componentsOf, weightedFit, rankPlans, DEFAULT_WEIGHTS,
  BACKUP_TOLERANCE,
} from '../public/src/score.js';

const courses = SAMPLE_COURSES.map((c) => ({ ...c, sections: c.sections.map(normalizeSection) }));
const sec = (id, day, start, end) => ({ id, days: [day], startMin: start, endMin: end });

test('lunchFreeMinutes finds the longest free stretch between 11:30 and 13:30', () => {
  assert.equal(lunchFreeMinutes([]), 120);
  assert.equal(lunchFreeMinutes([sec('a', 0, 720, 770)]), 40); // 12:00–12:50 frees 40m after
  assert.equal(lunchFreeMinutes([sec('a', 0, 660, 720)]), 90); // ends 12:00 → 90m
  assert.equal(lunchFreeMinutes([sec('a', 0, 660, 780)]), 30); // 13:00–13:30
  assert.equal(lunchFreeMinutes([sec('a', 0, 690, 735), sec('b', 0, 750, 795)]), 15);
  assert.equal(lunchFreeMinutes([sec('a', 0, 690, 810)]), 0); // class eats the whole window
});

test('dayLayout sorts the day, measures gaps and keeps lunch info', () => {
  const layout = dayLayout([
    sec('late', 0, 780, 855), sec('early', 0, 540, 615), sec('other', 1, 600, 675),
  ]);
  assert.deepEqual(layout[0].items.map((s) => s.id), ['early', 'late']);
  assert.equal(layout[0].gapMinutes, 165);
  assert.equal(layout[0].firstStart, 540);
  assert.equal(layout[0].lastEnd, 855);
  assert.equal(layout[0].lunchKept, true);
  assert.equal(layout[1].gapMinutes, 0);
  assert.equal(layout[2].items.length, 0);
});

test('planFeatures aggregates a plan', () => {
  const f = planFeatures([
    sec('a', 0, 540, 615), sec('b', 0, 780, 855), sec('c', 1, 480, 555),
  ]);
  assert.equal(f.daysOnCampus, 2);
  assert.equal(f.gapMinutes, 165);
  assert.equal(f.longestGap, 165);
  assert.equal(f.earliestStart, 480);
  assert.equal(f.latestEnd, 855);
  assert.equal(f.lunchDays, 2);
  assert.equal(f.contactMinutes, 75 + 75 + 75);
});

test('components use fixed, readable anchors', () => {
  const base = { daysOnCampus: 4, gapMinutes: 0, earliestStart: 540, latestEnd: 900 };
  const c = componentsOf({ ...base, daysOnCampus: 3 }, 0);
  assert.equal(c.days, 1);
  assert.equal(componentsOf({ ...base, daysOnCampus: 4 }, 0).days, 0.85);
  assert.equal(componentsOf({ ...base, daysOnCampus: 5 }, 0).days, 0.5);
  assert.equal(c.gaps, 1);
  assert.equal(componentsOf({ ...base, gapMinutes: 720 }, 0).gaps, 0);
  assert.equal(componentsOf({ ...base, gapMinutes: 360 }, 0).gaps, 0.5);
  assert.equal(componentsOf({ ...base, earliestStart: 480 }, 0).later, 0);
  assert.equal(componentsOf({ ...base, earliestStart: 540 }, 0).later, 0.5);
  assert.equal(componentsOf({ ...base, earliestStart: 600 }, 0).later, 1);
  assert.equal(componentsOf({ ...base, latestEnd: 900 }, 0).earlyEnd, 1);
  assert.equal(componentsOf({ ...base, latestEnd: 1080 }, 0).earlyEnd, 0);
  assert.equal(componentsOf({ ...base, latestEnd: 990 }, 0).earlyEnd, 0.5);
  assert.equal(c.backups, 0);
  assert.equal(componentsOf(base, 4).backups, 0.5);
  assert.equal(componentsOf(base, 40).backups, 1);
});

test('weightedFit falls back to equal weights when every slider is zero', () => {
  const ones = { days: 1, gaps: 1, later: 1, earlyEnd: 1, backups: 1 };
  assert.equal(weightedFit(ones, { days: 0, gaps: 0, later: 0, earlyEnd: 0, backups: 0 }), 100);
  const half = { days: 0.5, gaps: 0.5, later: 0.5, earlyEnd: 0.5, backups: 0.5 };
  assert.equal(weightedFit(half, { days: 0, gaps: 0, later: 0, earlyEnd: 0, backups: 0 }), 50);
  assert.equal(weightedFit({ days: 1, gaps: 0, later: 0, earlyEnd: 0, backups: 0 }, { days: 5, gaps: 0, later: 0, earlyEnd: 0, backups: 0 }), 100);
  assert.equal(weightedFit({ days: 0, gaps: 1, later: 0, earlyEnd: 0, backups: 0 }, { days: 5, gaps: 0, later: 0, earlyEnd: 0, backups: 0 }), 0);
});

test('rankPlans returns every valid plan sorted by fit', () => {
  const res = solve(courses, {});
  const ranked = rankPlans(courses, res.plans, SAMPLE_WEIGHTS);
  assert.equal(ranked.length, 454);
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].fit >= ranked[i].fit, 'fit never increases down the list');
  assert.deepEqual(ranked.map((p) => p.rank), ranked.map((_, i) => i + 1));
  assert.equal(ranked[0].fit, Math.max(...ranked.map((p) => p.fit)));
  // the top plan under the default priorities: a late-start, four-day week that ends by 16:45
  const top = ranked[0];
  assert.equal(top.sections.map((s) => s.id).join('|'), 'cs201-l03|math211-l04|stat200-l03|econ101-l03|phil130-l02');
  assert.equal(top.features.daysOnCampus, 4);
  assert.equal(top.features.earliestStart, 660);
  assert.equal(top.features.latestEnd, 1005);
  for (const p of ranked) assert.equal(isConflictFree(p.sections), true);
});

test('priorities really change the winner', () => {
  const res = solve(courses, {});
  const earliestFinish = rankPlans(courses, res.plans, { days: 0, gaps: 0, later: 0, earlyEnd: 5, backups: 0 });
  const top = earliestFinish[0];
  assert.equal(top.features.latestEnd, Math.min(...earliestFinish.map((p) => p.features.latestEnd)));
  const fewestDays = rankPlans(courses, res.plans, { days: 5, gaps: 0, later: 0, earlyEnd: 0, backups: 0 });
  assert.equal(fewestDays[0].features.daysOnCampus, Math.min(...fewestDays.map((p) => p.features.daysOnCampus)));
  const gapsOnly = rankPlans(courses, res.plans, { days: 0, gaps: 5, later: 0, earlyEnd: 0, backups: 0 });
  assert.equal(gapsOnly[0].features.gapMinutes, Math.min(...gapsOnly.map((p) => p.features.gapMinutes)));
});

test('backup swaps are counted per section: one swap per course here', () => {
  // Both sections of each course sit in the same slot, so all four plans are equally good.
  const made = [
    { id: 'a', code: 'A 100', title: 'A', credits: 3, color: 0, sections: [
      { id: 'a1', code: '01', days: [0], startMin: 540, endMin: 600 },
      { id: 'a2', code: '02', days: [0], startMin: 540, endMin: 600 },
    ] },
    { id: 'b', code: 'B 100', title: 'B', credits: 3, color: 1, sections: [
      { id: 'b1', code: '01', days: [1], startMin: 540, endMin: 600 },
      { id: 'b2', code: '02', days: [1], startMin: 540, endMin: 600 },
    ] },
  ];
  const res = solve(made, {});
  assert.equal(res.validCount, 4);
  const ranked = rankPlans(made, res.plans, DEFAULT_WEIGHTS);
  for (const p of ranked) {
    assert.equal(p.backups, 2, 'one alternative section for each of the two courses');
    assert.equal(p.fit, 80); // days 1.0, gaps 1.0, later 0.5, earlyEnd 1.0, backups 0.25 (2/8)
  }
});

test('a swap that wrecks the week is not a backup', () => {
  // Course A has a Wednesday section that clashes with B's only Wednesday slot;
  // its Monday section is fine. Swapping to the clashing one yields no plan.
  const made = [
    { id: 'a', code: 'A', title: 'A', credits: 3, color: 0, sections: [
      { id: 'a1', code: '01', days: [0], startMin: 540, endMin: 600 },
      { id: 'a2', code: '02', days: [2], startMin: 540, endMin: 600 },
    ] },
    { id: 'b', code: 'B', title: 'B', credits: 3, color: 1, sections: [
      { id: 'b1', code: '01', days: [2], startMin: 570, endMin: 630 },
    ] },
  ];
  const res = solve(made, {});
  assert.equal(res.validCount, 1);
  const ranked = rankPlans(made, res.plans, DEFAULT_WEIGHTS);
  assert.equal(ranked[0].backups, 0);
  assert.ok(BACKUP_TOLERANCE === 8);
});

test('rankPlans handles an empty plan list', () => {
  assert.deepEqual(rankPlans(courses, [], SAMPLE_WEIGHTS), []);
});
