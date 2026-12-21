// Weekfit — course model, palette and the pasted-section parser used by the "Add course" form.

import { parseClock, parseDayPattern, formatClock } from './time.js';

export const PALETTE = [
  { name: 'tomato', bg: '#C9461F', ink: '#FFFFFF', tint: '#F7DED4' },
  { name: 'cobalt', bg: '#2F4EC4', ink: '#FFFFFF', tint: '#D9E0FA' },
  { name: 'mustard', bg: '#E2A417', ink: '#231A04', tint: '#FAEBC6' },
  { name: 'teal', bg: '#14766A', ink: '#FFFFFF', tint: '#CDE9E3' },
  { name: 'plum', bg: '#6B3F98', ink: '#FFFFFF', tint: '#E6D8F3' },
  { name: 'moss', bg: '#5F7A1E', ink: '#FFFFFF', tint: '#E2EBCB' },
  { name: 'rose', bg: '#B23A6B', ink: '#FFFFFF', tint: '#F5D6E3' },
  { name: 'slate', bg: '#44526B', ink: '#FFFFFF', tint: '#DCE2EC' },
];

export const DEFAULT_RULES = () => ({ notBefore: null, freeDays: [], pins: {} });

function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'course';
}

export function uniqueId(base, taken) {
  let id = base;
  let n = 2;
  while (taken.has(id)) { id = `${base}-${n}`; n += 1; }
  return id;
}

/**
 * Parse a pasted section list, one section per line:
 *   L01  MW 10:00-11:15  Dr. Reyes  Science 204
 *   L02  TR 13:00-14:15  Prof. Khan
 * The instructor and room are optional; days may be MWF, TR, Tue/Thu, M/W/F.
 * @returns {{sections: Array, errors: Array<{line:number,text:string,message:string}>}}
 */
export function parseSectionsText(text, courseId = 'c') {
  const lines = String(text ?? '').split(/\r?\n/);
  const sections = [];
  const errors = [];
  const taken = new Set();
  const timeRe = /(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i;
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const tm = line.match(timeRe);
    if (!tm) {
      errors.push({ line: idx + 1, text: line, message: 'No time range found (expected something like 10:00-11:15).' });
      return;
    }
    const start = parseClock(tm[1]);
    const end = parseClock(tm[2]);
    if (start === null || end === null || end <= start) {
      errors.push({ line: idx + 1, text: line, message: 'Time range is not valid (end must be after start).' });
      return;
    }
    const before = line.slice(0, tm.index).trim();
    const after = line.slice(tm.index + tm[0].length).trim();
    // First token before the time range is the section code (L01, S2, 001 ...); the rest may hold days.
    let code = '';
    let dayText = before;
    const tokens = before.split(/\s+/).filter(Boolean);
    if (tokens.length && /^[A-Za-z]{0,3}\d{0,4}[A-Za-z]?$/.test(tokens[0]) && parseDayPattern(tokens.join(' ')).length === 0) {
      code = tokens.shift();
      dayText = tokens.join(' ');
    } else if (tokens.length) {
      code = tokens.shift();
      dayText = tokens.join(' ');
    }
    let days = parseDayPattern(dayText);
    if (!days.length) days = parseDayPattern(before.replace(/^[A-Za-z0-9#-]+\s*/, ''));
    if (!days.length) {
      errors.push({ line: idx + 1, text: line, message: 'No meeting days found (use letters like MW or TR).' });
      return;
    }
    // Split the remainder into instructor / room when separated by "·", "|" or two spaces.
    let instructor = '';
    let room = '';
    if (after) {
      const parts = after.split(/\s*[·|]\s*|\t+|\s{2,}/).filter(Boolean);
      instructor = parts[0] || '';
      room = parts[1] || '';
    }
    if (!code) code = String(sections.length + 1).padStart(2, '0');
    const secId = uniqueId(`${courseId}-${code.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'sec'}`, taken);
    taken.add(secId);
    sections.push({ id: secId, code, days, start: formatClock(start), end: formatClock(end), instructor, room });
  });
  return { sections, errors };
}

/** Build a course object from the add-course form. */
export function buildCourse({ code, title, credits, color, sectionsText, existing = [] }) {
  const cleanCode = String(code || '').trim().toUpperCase();
  const cleanTitle = String(title || '').trim();
  if (!cleanCode) return { error: 'Course code is required (for example CS 210).' };
  if (!cleanTitle) return { error: 'Course title is required.' };
  const taken = new Set();
  for (const c of existing) {
    taken.add(c.id);
    for (const s of c.sections) taken.add(s.id);
  }
  const id = uniqueId(slug(cleanCode), taken);
  taken.add(id);
  const { sections, errors } = parseSectionsText(sectionsText, id);
  if (!sections.length) return { error: errors[0]?.message ? `Line ${errors[0].line}: ${errors[0].message}` : 'Add at least one section.' };
  const cr = Number(credits);
  return {
    course: {
      id,
      code: cleanCode,
      title: cleanTitle,
      credits: Number.isFinite(cr) && cr > 0 ? Math.min(12, cr) : 3,
      color: Number.isInteger(color) ? color : existing.length % PALETTE.length,
      sections: sections.map((s) => ({ ...s, id: `${id}-${s.id.slice(id.length + 1)}` })),
    },
    warnings: errors,
  };
}

/** Validate an arbitrary state object decoded from a share link. */
export function sanitizeState(input) {
  if (!input || typeof input !== 'object') return null;
  if (!Array.isArray(input.courses)) return null;
  const courses = [];
  for (const c of input.courses) {
    if (!c || typeof c.code !== 'string' || !Array.isArray(c.sections)) continue;
    const sections = [];
    for (const s of c.sections) {
      if (!s || !Array.isArray(s.days)) continue;
      const start = parseClock(s.start);
      const end = parseClock(s.end);
      if (start === null || end === null || end <= start) continue;
      sections.push({ id: String(s.id || `${c.id}-${s.code}`), code: String(s.code || ''), days: s.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 4), start: formatClock(start), end: formatClock(end), instructor: String(s.instructor || ''), room: String(s.room || '') });
    }
    if (!sections.length) continue;
    courses.push({ id: String(c.id || c.code), code: c.code.slice(0, 16), title: String(c.title || '').slice(0, 80), credits: Number(c.credits) || 3, color: Number.isInteger(c.color) ? c.color % PALETTE.length : 0, sections });
  }
  if (!courses.length) return null;
  const weights = { ...DEFAULT_WEIGHTS_LOCAL(), ...(input.weights || {}) };
  const rules = { notBefore: input.rules?.notBefore ?? null, freeDays: Array.isArray(input.rules?.freeDays) ? input.rules.freeDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 4) : [], pins: {} };
  for (const [cid, sid] of Object.entries(input.rules?.pins || {})) {
    const c = courses.find((x) => x.id === cid);
    if (c && c.sections.some((s) => s.id === sid)) rules.pins[cid] = sid;
  }
  const term = {
    name: String(input.term?.name || 'My term').slice(0, 40),
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(input.term?.startDate || '') ? input.term.startDate : '2027-01-11',
    weeks: Math.min(30, Math.max(1, Number(input.term?.weeks) || 15)),
  };
  return { term, courses, weights, rules, selectedKey: typeof input.selectedKey === 'string' ? input.selectedKey : null };
}

function DEFAULT_WEIGHTS_LOCAL() { return { days: 4, gaps: 3, later: 3, earlyEnd: 3, backups: 2 }; }
