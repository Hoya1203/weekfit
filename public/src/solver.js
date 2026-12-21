// Weekfit — the timetable engine.
// Enumerates every conflict-free combination of sections with a depth-first search
// that keeps a per-day list of occupied intervals, so a clash is detected in O(busy)
// before descending. Courses are searched smallest-first (MRV) to prune early.

import { parseClock, DAYS } from './time.js';

export const MAX_PLANS = 12000;
export const MAX_NODES = 400000;

/** Normalise a section's meeting data to minute integers. */
export function normalizeSection(section) {
  const startMin = Number.isFinite(section.startMin) ? section.startMin : parseClock(section.start);
  const endMin = Number.isFinite(section.endMin) ? section.endMin : parseClock(section.end);
  return {
    ...section,
    days: [...new Set(section.days)].sort((a, b) => a - b),
    startMin,
    endMin,
  };
}

/** True when two sections share at least one day and their time ranges overlap. */
export function clashes(a, b) {
  if (!a.days.length || !b.days.length) return false;
  let shared = false;
  for (const d of a.days) {
    if (b.days.includes(d)) { shared = true; break; }
  }
  if (!shared) return false;
  return a.startMin < b.endMin && b.startMin < a.endMin;
}

/** Remove any conflict inside a flat list of normalised sections. */
export function isConflictFree(sections) {
  for (let i = 0; i < sections.length; i++) {
    for (let j = i + 1; j < sections.length; j++) {
      if (clashes(sections[i], sections[j])) return false;
    }
  }
  return true;
}

/** Sections of one course that are allowed under the hard rules (pin, not-before, free days). */
export function allowedSections(course, rules = {}) {
  const pins = rules.pins || {};
  const freeDays = rules.freeDays || [];
  const notBefore = rules.notBefore ? parseClock(rules.notBefore) : null;
  let sections = course.sections;
  if (pins[course.id]) sections = sections.filter((s) => s.id === pins[course.id]);
  return sections.filter((raw) => {
    const s = normalizeSection(raw);
    if (notBefore !== null && s.startMin < notBefore) return false;
    if (s.days.some((d) => freeDays.includes(d))) return false;
    return true;
  });
}

/**
 * Enumerate conflict-free plans.
 * @param {Array} courses  [{id, code, title, credits, color, sections:[{id, code, days, start, end, instructor, room}]}]
 * @param {Object} rules   { notBefore?: 'HH:MM'|null, freeDays?: number[], pins?: {courseId: sectionId} }
 * @returns {{plans: Array<{picks: Object, sections: Array}>, validCount: number, nodes: number,
 *            truncated: boolean, emptyCourses: string[], nodeLimit: boolean}}
 */
export function solve(courses, rules = {}, options = {}) {
  const maxPlans = options.maxPlans ?? MAX_PLANS;
  const maxNodes = options.maxNodes ?? MAX_NODES;
  const nodes0 = 0;

  const optionsPerCourse = courses.map((c) => allowedSections(c, rules).map(normalizeSection));
  const emptyCourses = courses.filter((_, i) => optionsPerCourse[i].length === 0).map((c) => c.id);
  if (emptyCourses.length) {
    return { plans: [], validCount: 0, nodes: nodes0, truncated: false, emptyCourses, nodeLimit: false };
  }
  if (!courses.length) {
    return { plans: [], validCount: 0, nodes: nodes0, truncated: false, emptyCourses: [], nodeLimit: false };
  }

  // Search smallest option lists first; the picks object is keyed by course id, so order is free.
  const order = courses.map((_, i) => i).sort((a, b) => optionsPerCourse[a].length - optionsPerCourse[b].length || a - b);
  const busy = Array.from({ length: DAYS.length }, () => []);
  const chosen = new Array(courses.length).fill(null);
  const plans = [];
  let nodes = nodes0;
  let truncated = false;
  let nodeLimit = false;

  const fits = (s) => {
    for (const d of s.days) {
      for (const [bs, be] of busy[d]) {
        if (s.startMin < be && bs < s.endMin) return false;
      }
    }
    return true;
  };
  const occupy = (s, on) => {
    for (const d of s.days) {
      if (on) busy[d].push([s.startMin, s.endMin]);
      else busy[d].pop();
    }
  };

  const walk = (depth) => {
    if (truncated || nodeLimit) return;
    if (depth === order.length) {
      const picks = {};
      const sections = new Array(courses.length);
      for (let i = 0; i < courses.length; i++) {
        picks[courses[i].id] = chosen[i].id;
        sections[i] = chosen[i];
      }
      plans.push({ picks, sections });
      if (plans.length >= maxPlans) truncated = true;
      return;
    }
    const ci = order[depth];
    for (const s of optionsPerCourse[ci]) {
      nodes += 1;
      if (nodes > maxNodes) { nodeLimit = true; truncated = true; return; }
      if (!fits(s)) continue;
      chosen[ci] = s;
      occupy(s, true);
      walk(depth + 1);
      occupy(s, false);
      chosen[ci] = null;
      if (truncated || nodeLimit) return;
    }
  };
  walk(0);

  return { plans, validCount: plans.length, nodes, truncated, emptyCourses: [], nodeLimit };
}

/** Product of section counts: how many raw combinations exist before conflicts are filtered. */
export function rawCombinations(courses, rules = {}) {
  if (!courses.length) return 0;
  return courses.reduce((acc, c) => acc * allowedSections(c, rules).length, 1);
}

/**
 * When nothing fits, explain why and what would unlock plans.
 * Every probe is a real solver run on a relaxed copy of the rules.
 * @returns {{relaxations: Array, drops: Array, hardConflicts: Array}}
 */
export function explainInfeasible(courses, rules = {}) {
  const relaxations = [];
  const drops = [];
  const hardConflicts = [];

  const count = (cs, r) => solve(cs, r, { maxPlans: 300, maxNodes: 60000 }).validCount;

  // 1) Relax a soft rule.
  if (rules.notBefore) {
    const n = count(courses, { ...rules, notBefore: null });
    if (n > 0) relaxations.push({ kind: 'notBefore', label: `Allow classes from 08:00`, count: n, patch: { notBefore: null } });
  }
  for (const d of rules.freeDays || []) {
    const n = count(courses, { ...rules, freeDays: (rules.freeDays || []).filter((x) => x !== d) });
    if (n > 0) relaxations.push({ kind: 'freeDay', day: d, label: `Allow ${DAYS[d]} classes`, count: n, patch: { freeDays: (rules.freeDays || []).filter((x) => x !== d) } });
  }
  for (const [courseId, sectionId] of Object.entries(rules.pins || {})) {
    const course = courses.find((c) => c.id === courseId);
    const section = course?.sections.find((s) => s.id === sectionId);
    if (!course || !section) continue;
    const pins = { ...(rules.pins || {}) };
    delete pins[courseId];
    const n = count(courses, { ...rules, pins });
    if (n > 0) relaxations.push({ kind: 'unpin', courseId, sectionId, label: `Unlock ${course.code} ${section.code}`, count: n, patch: { pins } });
  }

  // 2) Drop one whole course.
  if (courses.length > 1) {
    for (const c of courses) {
      const rest = courses.filter((x) => x.id !== c.id);
      const pins = { ...(rules.pins || {}) };
      delete pins[c.id];
      const n = count(rest, { ...rules, pins });
      if (n > 0) drops.push({ courseId: c.id, label: c.code, title: c.title, count: n, patch: { courses: rest, pins } });
    }
  }

  // 3) Course pairs that clash no matter which sections are chosen.
  for (let i = 0; i < courses.length; i++) {
    for (let j = i + 1; j < courses.length; j++) {
      const a = allowedSections(courses[i], rules).map(normalizeSection);
      const b = allowedSections(courses[j], rules).map(normalizeSection);
      if (!a.length || !b.length) continue;
      let anyFree = false;
      for (const x of a) {
        for (const y of b) {
          if (!clashes(x, y)) { anyFree = true; break; }
        }
        if (anyFree) break;
      }
      if (!anyFree) hardConflicts.push({ a: courses[i].code, b: courses[j].code });
    }
  }

  const order = (x, y) => y.count - x.count || x.label.localeCompare(y.label);
  relaxations.sort(order);
  drops.sort(order);
  return { relaxations, drops, hardConflicts };
}
