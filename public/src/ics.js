// Weekfit — export a chosen plan as an RFC 5545 calendar file (one weekly event
// per meeting day, repeating for the term).

import { formatClock, DAYS } from './time.js';

const pad = (n) => String(n).padStart(2, '0');

function icsDate(isoDate, minutes) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const h = Math.floor(minutes / 60);
  const mm = minutes % 60;
  return `${y}${pad(m)}${pad(d)}T${pad(h)}${pad(mm)}00`;
}

export function icsEscape(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold a content line to at most 75 octets (UTF-8 safe), continuing with a leading space. */
export function foldLine(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let current = '';
  let currentLen = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (currentLen + n > limit) {
      out.push(current);
      current = '';
      currentLen = 0;
      limit = 74; // continuation lines lose one octet to the leading space
    }
    current += ch;
    currentLen += n;
  }
  if (current) out.push(current);
  return out.join('\r\n ') ;
}

/**
 * @param {Array} sections normalised sections of the chosen plan (with courseCode/title attached)
 * @param {{name:string,startDate:string,weeks?:number}} term
 * @param {{now?:string}} opts now = DTSTAMP in UTC compact form
 */
export function buildICS(sections, term, opts = {}) {
  const weeks = term.weeks ?? 15;
  const stamp = opts.now ?? '20261221T000000Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Weekfit//Timetable Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(`Weekfit — ${term.name || 'My timetable'}`)}`,
  ];
  const ordered = [...sections].sort((a, b) => (a.days[0] - b.days[0]) || (a.startMin - b.startMin) || a.courseCode.localeCompare(b.courseCode));
  for (const s of ordered) {
    for (const d of s.days) {
      if (d < 0 || d >= 7) continue;
      // startDate is the Monday of week 1; shift to the section's weekday.
      const [y, m, dd] = term.startDate.split('-').map(Number);
      const base = new Date(Date.UTC(y, m - 1, dd + d));
      const iso = `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-${pad(base.getUTCDate())}`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:weekfit-${icsEscape(s.courseId)}-${icsEscape(s.id)}-${d}@weekfit.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${icsDate(iso, s.startMin)}`,
        `DTEND:${icsDate(iso, s.endMin)}`,
        `RRULE:FREQ=WEEKLY;COUNT=${weeks}`,
        `SUMMARY:${icsEscape(`${s.courseCode} ${s.title} · ${s.code}`)}`,
        s.room ? `LOCATION:${icsEscape(s.room)}` : null,
        `DESCRIPTION:${icsEscape(`${s.instructor || 'Instructor TBA'} · ${s.code} · ${DAYS[d]} ${formatClock(s.startMin)}–${formatClock(s.endMin)}\nPlanned with Weekfit — every meeting checked for conflicts.`)}`,
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.filter((l) => l !== null).map(foldLine).join('\r\n') + '\r\n';
}

export function icsFileName(term) {
  const slug = String(term?.name || 'timetable').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `weekfit-${slug || 'timetable'}.ics`;
}
