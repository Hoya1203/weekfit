// Weekfit — small time helpers shared by the solver, the scorer and the UI.
// Times are "minutes since midnight" integers everywhere inside the engine.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
export const DAY_LETTERS = ['M', 'T', 'W', 'R', 'F'];
const CHAR_DAY = { M: 0, T: 1, W: 2, R: 3, F: 4 };

/** "09:30" or "9:30 am" / "2:15pm" -> minutes since midnight. Returns null when unreadable. */
export function parseClock(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  if (typeof raw !== 'string') return null;
  const text = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!text) return null;
  const m = text.match(/^(\d{1,2})(?::|\.)?(\d{2})?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const suffix = m[3];
  if (min > 59) return null;
  if (suffix) {
    if (h < 1 || h > 12) return null;
    if (suffix === 'am' && h === 12) h = 0;
    if (suffix === 'pm' && h !== 12) h += 12;
  } else if (h > 24 || (h === 24 && min > 0)) {
    return null;
  }
  const total = h * 60 + min;
  if (total < 0 || total > 24 * 60) return null;
  return total;
}

/** 570 -> "09:30" (24-hour, always two digits of hour). */
export function formatClock(mins) {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60) % 24;
  const r = m % 60;
  return `${String(h).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** 570 -> "9:30 AM" */
export function formatClock12(mins) {
  const m = Math.max(0, Math.round(mins));
  const h24 = Math.floor(m / 60) % 24;
  const r = m % 60;
  const suffix = h24 < 12 ? 'AM' : 'PM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(r).padStart(2, '0')} ${suffix}`;
}

/** 75 -> "1h 15m", 45 -> "45m", 120 -> "2h" */
export function formatDuration(mins) {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}h ${String(r).padStart(2, '0')}m`;
  if (h) return `${h}h`;
  return `${r}m`;
}

/** Sorted, de-duplicated day indexes from a day pattern such as "MW", "TR", "M/W/F". */
export function parseDayPattern(raw) {
  if (Array.isArray(raw)) {
    const set = new Set(raw.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6));
    return [...set].sort((a, b) => a - b);
  }
  if (typeof raw !== 'string') return [];
  const cleaned = raw.toUpperCase().replace(/[^A-Z]/g, '')
    .replace(/TUES|TUE/g, 'T')
    .replace(/TU(?=[TH])/g, 'T')
    .replace(/THURS|THUR|THU/g, 'R')
    .replace(/TH/g, 'R')
    .replace(/MON/g, 'M').replace(/WED/g, 'W').replace(/FRI/g, 'F');
  const days = new Set();
  for (const ch of cleaned) {
    if (!(ch in CHAR_DAY)) return [];
    days.add(CHAR_DAY[ch]);
  }
  return [...days].sort((a, b) => a - b);
}

/** [0, 2] -> "MW" */
export function patternLabel(days) {
  return [...days].sort((a, b) => a - b).map((d) => DAY_LETTERS[d] ?? '?').join('');
}

/** Section time line: "MW 09:00–10:15" (accepts strings or normalised minute fields). */
export function sectionWhen(section) {
  const start = Number.isFinite(section.startMin) ? section.startMin : parseClock(section.start);
  const end = Number.isFinite(section.endMin) ? section.endMin : parseClock(section.end);
  return `${patternLabel(section.days)} ${formatClock(start)}–${formatClock(end)}`;
}
