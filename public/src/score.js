// Weekfit — turn a conflict-free plan into the things students actually feel:
// how many days they have to come to campus, how much dead time sits between
// classes, how early the first bell rings, how late the last one ends — and how
// many single-section "backups" exist if a section fills up before they register.
//
// Each feature maps to a 0–1 component with fixed, human-readable anchors
// (finish by 15:00 = full marks, 18:00 = zero; no gaps = full marks, 12 h = zero),
// so a "Fit" of 76 reads the same before and after you change a rule.

import { DAYS } from './time.js';

export const DEFAULT_WEIGHTS = { days: 4, gaps: 3, later: 3, earlyEnd: 3, backups: 2 };
export const WEIGHT_KEYS = ['days', 'gaps', 'later', 'earlyEnd', 'backups'];
export const WEIGHT_LABELS = {
  days: 'Fewer days on campus',
  gaps: 'Less dead time between classes',
  later: 'Later first class',
  earlyEnd: 'Finish earlier',
  backups: 'Backup sections if one fills',
};
export const LUNCH_START = 11 * 60 + 30; // 11:30
export const LUNCH_END = 13 * 60 + 30; // 13:30
export const LUNCH_MIN = 45; // minutes of continuous free time
export const BACKUP_TOLERANCE = 8; // points below this plan's base fit
export const BACKUP_CAP = 8; // counts above this all read as "8+"

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * Longest continuous free stretch inside the lunch window (11:30–13:30).
 * @param {Array<{startMin:number,endMin:number}>} daySections already sorted
 * @returns {{from:number,to:number,minutes:number}}
 */
export function lunchFreeSpan(daySections) {
  const busy = [];
  for (const s of daySections) {
    const a = Math.max(s.startMin, LUNCH_START);
    const b = Math.min(s.endMin, LUNCH_END);
    if (a < b) busy.push([a, b]);
  }
  busy.sort((x, y) => x[0] - y[0]);
  let cursor = LUNCH_START;
  let best = { from: LUNCH_START, to: LUNCH_START, minutes: 0 };
  const consider = (to) => {
    if (to - cursor > best.minutes) best = { from: cursor, to, minutes: to - cursor };
  };
  for (const [a, b] of busy) {
    if (a > cursor) consider(a);
    cursor = Math.max(cursor, b);
  }
  if (cursor < LUNCH_END) consider(LUNCH_END);
  return best;
}

/** Minutes only — kept for callers that do not draw the band. */
export function lunchFreeMinutes(daySections) {
  return lunchFreeSpan(daySections).minutes;
}

/** Everything the planner card and the week grid need from one day. */
export function dayLayout(sections) {
  const perDay = [];
  for (let d = 0; d < DAYS.length; d++) {
    const items = sections.filter((s) => s.days.includes(d)).sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
    const gaps = [];
    for (let i = 1; i < items.length; i++) {
      const minutes = items[i].startMin - items[i - 1].endMin;
      if (minutes > 0) gaps.push({ after: items[i - 1].id, before: items[i].id, from: items[i - 1].endMin, to: items[i].startMin, minutes });
    }
    const lunchSpan = items.length ? lunchFreeSpan(items) : null;
    perDay.push({
      day: d,
      items,
      gaps,
      gapMinutes: gaps.reduce((a, g) => a + g.minutes, 0),
      firstStart: items.length ? items[0].startMin : null,
      lastEnd: items.length ? items[items.length - 1].endMin : null,
      lunchSpan,
      lunchFree: lunchSpan ? lunchSpan.minutes : null,
      lunchKept: lunchSpan !== null && lunchSpan.minutes >= LUNCH_MIN,
    });
  }
  return perDay;
}

/** Raw numbers behind a plan's score. */
export function planFeatures(sections) {
  const perDay = dayLayout(sections);
  const active = perDay.filter((d) => d.items.length);
  let gapMinutes = 0;
  let longestGap = 0;
  let earliestStart = null;
  let latestEnd = null;
  let lunchDays = 0;
  let lunchFreeBest = 0;
  for (const d of active) {
    gapMinutes += d.gapMinutes;
    for (const g of d.gaps) longestGap = Math.max(longestGap, g.minutes);
    earliestStart = earliestStart === null ? d.firstStart : Math.min(earliestStart, d.firstStart);
    latestEnd = latestEnd === null ? d.lastEnd : Math.max(latestEnd, d.lastEnd);
    if (d.lunchKept) { lunchDays += 1; lunchFreeBest = Math.max(lunchFreeBest, d.lunchFree); }
  }
  const contactMinutes = sections.reduce((a, s) => a + (s.endMin - s.startMin), 0);
  return {
    perDay,
    daysOnCampus: active.length,
    gapMinutes,
    longestGap,
    earliestStart: earliestStart ?? 8 * 60,
    latestEnd: latestEnd ?? 8 * 60,
    lunchDays,
    lunchFreeBest,
    contactMinutes,
  };
}

/** 0–1 component scores before weights are applied. */
export function componentsOf(f, backups = 0) {
  return {
    days: f.daysOnCampus <= 3 ? 1 : f.daysOnCampus === 4 ? 0.85 : f.daysOnCampus === 5 ? 0.5 : 0.2,
    gaps: clamp01(1 - f.gapMinutes / 720),
    later: clamp01((f.earliestStart - 480) / 120),
    earlyEnd: clamp01((1080 - f.latestEnd) / 180),
    backups: clamp01(Math.min(backups, BACKUP_CAP) / BACKUP_CAP),
  };
}

/** Weighted 0–100 score. Falls back to equal weights when every slider is at zero. */
export function weightedFit(comps, weights = DEFAULT_WEIGHTS, keys = WEIGHT_KEYS) {
  let total = 0;
  let sum = 0;
  for (const k of keys) {
    const w = Math.max(0, Number(weights[k] ?? 0));
    total += w * comps[k];
    sum += w;
  }
  if (sum === 0) {
    total = keys.reduce((a, k) => a + comps[k], 0);
    sum = keys.length;
  }
  return Math.round((100 * total) / sum);
}

/**
 * Score and sort every valid plan.
 * @param {Array} courses full course list (for alternative sections)
 * @param {Array} plans   output of solve()
 * @param {Object} weights
 */
export function rankPlans(courses, plans, weights = DEFAULT_WEIGHTS) {
  if (!plans.length) return [];
  const scored = plans.map((p) => {
    const features = planFeatures(p.sections);
    return { ...p, id: p.sections.map((s) => s.id).join('|'), features, backups: 0 };
  });

  for (const p of scored) {
    p.comps = componentsOf(p.features, 0);
    p.baseFit = weightedFit(p.comps, weights, ['days', 'gaps', 'later', 'earlyEnd']);
  }

  // Single-section swaps: does replacing one section with another still give a
  // valid plan scoring within 8 points of this plan's base fit?
  const byKey = new Map();
  scored.forEach((p, i) => byKey.set(p.id, i));
  const coursePos = new Map(courses.map((c, i) => [c.id, i]));
  for (const p of scored) {
    let backups = 0;
    for (const course of courses) {
      const ci = coursePos.get(course.id);
      const current = p.sections[ci];
      if (!current) continue;
      for (const alt of course.sections) {
        if (alt.id === current.id) continue;
        const key = p.sections.map((s, j) => (j === ci ? alt.id : s.id)).join('|');
        const q = byKey.get(key);
        if (q !== undefined && scored[q].baseFit >= p.baseFit - BACKUP_TOLERANCE) backups += 1;
      }
    }
    p.backups = backups;
  }

  for (const p of scored) {
    p.comps = componentsOf(p.features, p.backups);
    p.fit = weightedFit(p.comps, weights);
  }

  scored.sort((a, b) =>
    b.fit - a.fit ||
    b.baseFit - a.baseFit ||
    a.features.gapMinutes - b.features.gapMinutes ||
    a.features.daysOnCampus - b.features.daysOnCampus ||
    b.features.earliestStart - a.features.earliestStart ||
    a.features.latestEnd - b.features.latestEnd ||
    a.id.localeCompare(b.id));

  scored.forEach((p, i) => { p.rank = i + 1; });
  return scored;
}
