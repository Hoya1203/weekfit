// Weekfit — share a whole term inside a URL fragment (#s=...). Nothing is stored
// on a server: the fragment is compressed JSON, base64url encoded.

import { sanitizeState } from './model.js';

export function encodeState(state) {
  const slim = {
    v: 1,
    term: state.term,
    courses: state.courses.map((c) => ({
      id: c.id, code: c.code, title: c.title, credits: c.credits, color: c.color,
      sections: c.sections.map((s) => ({ id: s.id, code: s.code, days: s.days, start: s.start, end: s.end, instructor: s.instructor, room: s.room })),
    })),
    weights: state.weights,
    rules: state.rules,
    selectedKey: state.selectedKey ?? null,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(slim));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeState(encoded) {
  if (typeof encoded !== 'string' || !encoded) return null;
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const json = JSON.parse(new TextDecoder().decode(bytes));
    return sanitizeState(json);
  } catch {
    return null;
  }
}

/** Read the #s= fragment from a location hash string. */
export function stateFromHash(hash) {
  if (typeof hash !== 'string') return null;
  const m = hash.match(/[#&]s=([A-Za-z0-9\-_]+)/);
  if (!m) return null;
  return decodeState(m[1]);
}
