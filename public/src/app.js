// Weekfit — browser UI. Everything runs client-side: solve the section space,
// rank the plans, draw the week, export a calendar file, share via URL fragment.

import { DAYS, DAY_LONG, formatClock, formatClock12, formatDuration, sectionWhen } from './time.js';
import { solve, normalizeSection, explainInfeasible, rawCombinations } from './solver.js';
import { rankPlans, WEIGHT_KEYS, WEIGHT_LABELS, BACKUP_TOLERANCE } from './score.js';
import { buildICS, icsFileName } from './ics.js';
import { encodeState, stateFromHash } from './share.js';
import { sanitizeState, buildCourse, PALETTE, DEFAULT_RULES } from './model.js';
import { SAMPLE_COURSES, SAMPLE_TERM, SAMPLE_WEIGHTS } from './sample.js';

const STORAGE_KEY = 'weekfit.v1';
const LIST_STEP = 8;
const HOUR_PX = 50;
const NOT_BEFORE_CHOICES = [null, '09:00', '10:00', '11:00'];
const PIN_ICON = '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M7.2 2.8h5.6l-.7 4.2 2.4 2.4v1.3h-4v5.6l-.5 1-.5-1v-4.6h-4V8.4l2.4-2.4z" fill="currentColor"/></svg>';
const CHEV_ICON = '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function sampleState() {
  return {
    term: { ...SAMPLE_TERM },
    courses: structuredClone(SAMPLE_COURSES),
    weights: { ...SAMPLE_WEIGHTS },
    rules: DEFAULT_RULES(),
    selectedKey: null,
  };
}

let state = sampleState();
let view = { expanded: new Set(), limit: LIST_STEP };
let norm = [];
let sectionMeta = new Map();
let result = { ranked: [], validCount: 0, ms: 0, rawCombos: 0, truncated: false, infeasible: null, emptyCourses: [] };
let sliderFrame = null;
let toastTimer = null;

/* ───────────────────── boot ───────────────────── */

function boot() {
  const fromHash = stateFromHash(location.hash);
  let fromStore = null;
  try { fromStore = sanitizeState(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')); } catch { fromStore = null; }
  if (fromHash) state = { ...fromHash, selectedKey: fromHash.selectedKey ?? null };
  else if (fromStore) state = { ...fromStore, selectedKey: fromStore.selectedKey ?? null };
  else state = sampleState();

  buildStaticControls();
  bindEvents();
  refresh();
}

function refresh() {
  recompute();
  renderTermCard();
  renderCourses();
  renderRules();
  renderWeightValues();
  renderResults();
  saveState();
}

function recompute() {
  norm = state.courses.map((c) => ({ ...c, sections: c.sections.map(normalizeSection) }));
  sectionMeta = new Map();
  for (const c of norm) for (const s of c.sections) sectionMeta.set(s.id, { course: c });

  const t0 = performance.now();
  const solved = solve(norm, state.rules);
  let ranked = [];
  let infeasible = null;
  if (solved.validCount > 0) {
    ranked = rankPlans(norm, solved.plans, state.weights);
  } else {
    infeasible = explainInfeasible(norm, state.rules);
  }
  const ms = performance.now() - t0;
  const raw = rawCombinations(norm, state.rules);
  result = { ranked, validCount: solved.validCount, ms, rawCombos: raw, truncated: solved.truncated, infeasible, emptyCourses: solved.emptyCourses };

  if (ranked.length && !ranked.some((p) => p.id === state.selectedKey)) state.selectedKey = ranked[0].id;
  if (!ranked.length) state.selectedKey = null;
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage may be full or blocked */ }
}

/* ───────────────────── static controls ───────────────────── */

function buildStaticControls() {
  $('#weight-list').innerHTML = WEIGHT_KEYS.map((k) => `
    <label class="weight">
      <span class="weight-top"><span class="weight-name">${esc(WEIGHT_LABELS[k])}</span><span class="weight-val" data-for="${k}">0</span></span>
      <input type="range" min="0" max="5" step="1" value="0" data-weight="${k}" aria-label="${esc(WEIGHT_LABELS[k])} — weight from 0 to 5">
    </label>`).join('');

  $('#notbefore-group').innerHTML = NOT_BEFORE_CHOICES.map((v) => `
    <button type="button" data-action="notbefore" data-value="${v ?? ''}" aria-pressed="false">${v === null ? 'Any' : v}</button>`).join('');

  $('#freedays-group').innerHTML = DAYS.map((d, i) => `
    <button type="button" data-action="freeday" data-day="${i}" aria-pressed="false" aria-label="Keep ${DAY_LONG[i]} free" title="Keep ${DAY_LONG[i]} free">${['M', 'T', 'W', 'R', 'F'][i]}</button>`).join('');
}

function renderWeightValues() {
  for (const k of WEIGHT_KEYS) {
    const v = Number(state.weights[k] ?? 0);
    const input = $(`input[data-weight="${k}"]`);
    if (input) { input.value = String(v); input.style.setProperty('--fill', `${(v / 5) * 100}%`); }
    const badge = $(`.weight-val[data-for="${k}"]`);
    if (badge) badge.textContent = String(v);
  }
}

function renderRules() {
  for (const btn of document.querySelectorAll('#notbefore-group button')) {
    const v = btn.dataset.value === '' ? null : btn.dataset.value;
    btn.setAttribute('aria-pressed', String(state.rules.notBefore === v));
  }
  for (const btn of document.querySelectorAll('#freedays-group button')) {
    btn.setAttribute('aria-pressed', String(state.rules.freeDays.includes(Number(btn.dataset.day))));
  }
}

/* ───────────────────── term card + courses ───────────────────── */

function renderTermCard() {
  const sections = state.courses.reduce((a, c) => a + c.sections.length, 0);
  $('#term-card').innerHTML = `
    <p class="term-eyebrow">Term · ${esc(state.term.name)}</p>
    <p class="term-stats"><b>${state.courses.length}</b> courses<i>·</i><b>${sections}</b> sections<i>·</i><b>${result.rawCombos.toLocaleString('en-US')}</b> combinations</p>
    <p class="term-note">Opens with sample data — edit anything, or add your own courses.</p>`;
}

function renderCourses() {
  const host = $('#course-list');
  if (!norm.length) {
    host.innerHTML = '<p class="course-empty">No courses yet. Add one with its sections, or reset to the sample term.</p>';
    return;
  }
  host.innerHTML = norm.map((c) => {
    const pal = PALETTE[c.color % PALETTE.length];
    const pinnedId = state.rules.pins[c.id];
    const pinnedSec = pinnedId ? c.sections.find((s) => s.id === pinnedId) : null;
    const open = view.expanded.has(c.id);
    const sectionsHtml = c.sections.map((s) => {
      const on = pinnedId === s.id;
      return `<button type="button" class="sec-row" data-action="pin" data-course="${esc(c.id)}" data-section="${esc(s.id)}" aria-pressed="${on}" title="${on ? 'Unpin this section' : 'Lock this section — every plan will use it'}">
        <span class="s-code">${esc(s.code)}</span>
        <span class="s-main"><span class="s-when">${sectionWhen(s)}</span><span class="s-who">${esc(s.instructor || 'Instructor TBA')}</span></span>
        <span class="s-room">${esc(s.room || '')}</span>
        <span class="s-pin-icon">${PIN_ICON}</span>
      </button>`;
    }).join('');
    return `<article class="course${open ? ' open' : ''}" data-course="${esc(c.id)}" style="--c:${pal.bg}">
      <button type="button" class="course-head" data-action="toggle-course" data-course="${esc(c.id)}" aria-expanded="${open}">
        <span class="course-dot"></span>
        <span class="course-titles"><span class="course-code">${esc(c.code)}</span><span class="course-title">${esc(c.title)}</span></span>
        <span class="course-side">${pinnedId ? '<span class="course-pinbadge">pinned</span>' : ''}<span class="course-count">${plural(c.sections.length, 'sec')}</span><span class="course-chev">${CHEV_ICON}</span></span>
      </button>
      ${pinnedSec && !open ? `<p class="course-pinned-line">Locked · ${esc(pinnedSec.code)} · ${sectionWhen(pinnedSec)}</p>` : ''}
      ${open ? `<div class="sections">${sectionsHtml}</div>
      <div class="course-foot"><span>${plural(c.credits, 'credit')} · tap a section to lock it</span><button type="button" class="link-danger" data-action="remove-course" data-course="${esc(c.id)}">Remove</button></div>` : ''}
    </article>`;
  }).join('');
}

/* ───────────────────── results ───────────────────── */

function summaryHtml() {
  const { validCount, rawCombos, ms, truncated } = result;
  return `<div class="results-summary">
    <p class="count-line"><strong data-testid="plan-count">${validCount.toLocaleString('en-US')}</strong> conflict-free plan${validCount === 1 ? '' : 's'}</p>
    <p class="count-sub">from ${rawCombos.toLocaleString('en-US')} combinations · solved in ${ms < 1 ? ms.toFixed(1) : Math.round(ms)} ms${truncated ? ' · capped, narrow the rules' : ''}</p>
  </div>`;
}

function miniWeek(plan) {
  const starts = plan.sections.map((s) => s.startMin);
  const ends = plan.sections.map((s) => s.endMin);
  const lo = Math.min(...starts);
  const hi = Math.max(...ends);
  const span = Math.max(1, hi - lo);
  return `<span class="plan-mini" aria-hidden="true">${plan.features.perDay.map((day) => `<span class="mini-day">${day.items.map((s) => {
    const pal = PALETTE[(sectionMeta.get(s.id)?.course.color ?? 0) % PALETTE.length];
    const top = ((s.startMin - lo) / span) * 100;
    const h = ((s.endMin - s.startMin) / span) * 100;
    return `<span class="mini-bar" style="top:${top.toFixed(1)}%;height:${h.toFixed(1)}%;background:${pal.bg}"></span>`;
  }).join('')}</span>`).join('')}</span>`;
}

function planCardsHtml() {
  const list = result.ranked.slice(0, view.limit);
  const cards = list.map((p) => {
    const f = p.features;
    return `<li><button type="button" class="plan-card" data-action="select-plan" data-key="${esc(p.id)}" aria-pressed="${p.id === state.selectedKey}" data-testid="plan-card">
      <span class="plan-rank">${p.rank}</span>
      <span class="plan-body">
        <span class="plan-top"><span class="plan-fit">${p.fit}<small>fit</small></span><span class="plan-backups">${p.backups} backup${p.backups === 1 ? '' : 's'}</span></span>
        ${miniWeek(p)}
        <span class="plan-stats">${plural(f.daysOnCampus, 'day')} · ${f.gapMinutes ? formatDuration(f.gapMinutes) + ' dead time' : 'no dead time'} · ${formatClock(f.earliestStart)}–${formatClock(f.latestEnd)}</span>
      </span>
    </button></li>`;
  }).join('');
  const remaining = result.ranked.length - list.length;
  const more = remaining > 0 ? `<button type="button" class="btn btn-ghost btn-small plan-more" data-action="show-more">Show ${Math.min(remaining, LIST_STEP * 2)} more of ${result.ranked.length}</button>` : '';
  return `<ol class="plan-list" data-testid="plan-list">${cards}</ol>${more}
    <p class="list-note"><strong>Backups</strong> count the single-section swaps that still give a plan within ${BACKUP_TOLERANCE} points of this one — your safety net if a section fills up before registration.</p>`;
}

function dayDate(iso, offset) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + offset));
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date);
}

function weekHtml(plan) {
  const starts = plan.sections.map((s) => s.startMin);
  const ends = plan.sections.map((s) => s.endMin);
  const startHour = Math.floor(Math.min(...starts) / 60);
  const endHour = Math.ceil(Math.max(...ends) / 60);
  const gridMin = (endHour - startHour) * 60;
  const gridH = (endHour - startHour) * HOUR_PX;
  const px = HOUR_PX / 60;
  const hours = [];
  for (let h = startHour; h < endHour; h++) hours.push(h);

  const heads = DAYS.map((d, i) => `<div class="day-head">${d}<span>${dayDate(state.term.startDate, i)}</span></div>`).join('');
  const ticks = hours.map((h) => `<span class="tick" style="top:${(h - startHour) * HOUR_PX}px">${String(h).padStart(2, '0')}:00</span>`).join('');

  const cols = plan.features.perDay.map((day) => {
    const blocks = day.items.map((s) => {
      const meta = sectionMeta.get(s.id);
      const pal = PALETTE[(meta?.course.color ?? 0) % PALETTE.length];
      const top = (s.startMin - startHour * 60) * px;
      const height = (s.endMin - s.startMin) * px;
      const tight = height < 46;
      const label = `${meta?.course.code ?? ''} ${meta?.course.title ?? ''} · ${s.code} · ${formatClock(s.startMin)}–${formatClock(s.endMin)} · ${s.instructor || 'Instructor TBA'}${s.room ? ' · ' + s.room : ''}`;
      return `<div class="block${tight ? ' block--tight' : ''}" data-testid="block" style="top:${top.toFixed(1)}px;height:${height.toFixed(1)}px;background:${pal.bg};color:${pal.ink}" title="${esc(label)}">
        <span class="b-code">${esc(meta?.course.code ?? '')} <span class="b-sec">${esc(s.code)}</span></span>
        <span class="b-meta">${formatClock(s.startMin)}–${formatClock(s.endMin)}</span>
        <span class="b-who">${esc(s.instructor || '')}</span>
      </div>`;
    }).join('');

    const gaps = day.gaps.map((g) => {
      const top = (g.from - startHour * 60) * px;
      const h = g.minutes * px;
      return `<div class="gap" style="top:${top.toFixed(1)}px;height:${h.toFixed(1)}px">${g.minutes >= 15 ? `<span>${formatDuration(g.minutes)}</span>` : ''}</div>`;
    }).join('');

    let lunch = '';
    if (day.lunchKept && day.lunchSpan) {
      const top = (day.lunchSpan.from - startHour * 60) * px;
      const h = (day.lunchSpan.minutes - 1) * px;
      lunch = `<div class="lunch" style="top:${top.toFixed(1)}px;height:${Math.max(8, h).toFixed(1)}px">${h >= 26 ? '<span>lunch</span>' : ''}</div>`;
    }

    return `<div class="day-col${day.items.length ? '' : ' is-free'}" data-day="${day.day}"><div class="day-body" style="height:${gridH}px">${lunch}${blocks}${gaps}</div></div>`;
  }).join('');

  return `<div class="week-scroll"><div class="week" data-testid="week" style="--hour:${HOUR_PX}px" role="img" aria-label="Weekly timetable preview for plan ${plan.rank}">
    <div class="week-corner"></div>${heads}
    <div class="axis" style="height:${gridH}px">${ticks}</div>
    ${cols}
  </div></div><p class="week-hint">Swipe the week sideways to see every day →</p>`;
}

function detailHtml(plan) {
  const f = plan.features;
  const legend = norm.map((c) => {
    const sec = c.sections.find((s) => s.id === plan.picks[c.id]);
    if (!sec) return '';
    const pal = PALETTE[c.color % PALETTE.length];
    return `<li><span class="dot" style="background:${pal.bg}"></span><span><b>${esc(c.code)}</b> ${esc(c.title)}<span class="sec">${esc(sec.code)} · ${sectionWhen(sec)}${sec.instructor ? ' · ' + esc(sec.instructor) : ''}${sec.room ? ' · ' + esc(sec.room) : ''}</span></span></li>`;
  }).join('');

  const rows = [
    ['days', 'Days on campus', plural(f.daysOnCampus, 'day'), plan.comps.days],
    ['gaps', 'Dead time', f.gapMinutes ? formatDuration(f.gapMinutes) : 'none', plan.comps.gaps],
    ['later', 'First class', formatClock(f.earliestStart), plan.comps.later],
    ['earlyEnd', 'Last class', formatClock(f.latestEnd), plan.comps.earlyEnd],
    ['backups', 'Backups', `${plan.backups} swap${plan.backups === 1 ? '' : 's'}`, plan.comps.backups],
  ];
  const bars = rows.map(([key, label, value, comp]) => `
    <li class="${Number(state.weights[key] ?? 0) === 0 ? 'is-off' : ''}" title="Weight ${state.weights[key] ?? 0} of 5">
      <span class="bar-label">${esc(label)}</span>
      <span class="bar"><i style="width:${Math.round(Math.max(0, Math.min(1, comp)) * 100)}%"></i></span>
      <span class="bar-val">${esc(value)}</span>
    </li>`).join('');

  return `<article class="panel detail">
    <header class="detail-head">
      <div>
        <p class="eyebrow">Plan ${plan.rank} of ${result.ranked.length} · ranked by your priorities</p>
        <h2 class="detail-title"><span class="detail-fit" data-testid="detail-fit">${plan.fit}</span><span class="detail-fit-lbl">/ 100 fit</span></h2>
      </div>
      <div class="chips">
        <span class="chip"><b>${f.daysOnCampus}</b> days on campus</span>
        <span class="chip"><b>${f.gapMinutes ? formatDuration(f.gapMinutes) : '0m'}</b> dead time</span>
        <span class="chip">first <b>${formatClock(f.earliestStart)}</b></span>
        <span class="chip">last <b>${formatClock(f.latestEnd)}</b></span>
        <span class="chip"><b>${f.lunchDays}/${f.daysOnCampus}</b> lunch breaks</span>
        <span class="chip"><b>${plan.backups}</b> backup${plan.backups === 1 ? '' : 's'}</span>
      </div>
    </header>
    ${weekHtml(plan)}
    <div class="detail-foot">
      <div class="legend"><h3>Courses in this plan</h3><ul>${legend}</ul></div>
      <div class="why"><h3>Why this plan scores ${plan.fit}</h3><ul class="bars">${bars}</ul></div>
    </div>
  </article>`;
}

function infeasibleHtml() {
  const info = result.infeasible;
  if (!info) return '';
  const emptyCourses = result.emptyCourses.map((id) => norm.find((c) => c.id === id)?.code).filter(Boolean);
  let lede = 'Every combination runs into a time conflict or breaks one of your hard rules. Here is what would unlock plans — tap any fix to apply it.';
  if (emptyCourses.length) lede = `${emptyCourses.join(', ')}: none of its sections fit under your rules, so nothing can be scheduled yet. Tap a fix to apply it.`;

  const relax = info.relaxations.length ? `<div class="fix-group"><h3>Relax a rule</h3><div class="fix-list">${info.relaxations.map((r, i) => `<button type="button" class="fix-btn" data-action="apply-relax" data-index="${i}">${esc(r.label)} <b>+${r.count} plan${r.count === 1 ? '' : 's'}</b></button>`).join('')}</div></div>` : '';
  const drops = info.drops.length ? `<div class="fix-group"><h3>Or drop a course</h3><div class="fix-list">${info.drops.map((d, i) => `<button type="button" class="fix-btn" data-action="apply-drop" data-index="${i}">Drop ${esc(d.label)} <b>+${d.count} plan${d.count === 1 ? '' : 's'}</b></button>`).join('')}</div></div>` : '';
  const conflicts = info.hardConflicts.length ? `<div class="fix-group"><h3>Always clashing</h3>${info.hardConflicts.map((c) => `<p class="conflict-line"><b>${esc(c.a)}</b> and <b>${esc(c.b)}</b> overlap in every section pairing.</p>`).join('')}</div>` : '';
  const none = !info.relaxations.length && !info.drops.length && !info.hardConflicts.length ? '<div class="fix-group"><p class="conflict-line">Try adding another section to a course, or relax a rule.</p></div>' : '';

  return `<section class="panel infeasible" data-testid="infeasible">
    <p class="eyebrow">0 conflict-free plans</p>
    <h2>No week fits these rules yet.</h2>
    <p class="lede">${esc(lede)}</p>
    ${relax}${drops}${conflicts}${none}
  </section>`;
}

function renderResults() {
  const host = $('#results');
  if (!result.ranked.length) {
    host.innerHTML = infeasibleHtml();
    return;
  }
  const plan = result.ranked.find((p) => p.id === state.selectedKey) || result.ranked[0];
  host.innerHTML = `<div class="results-grid">
    <section class="plans-col" aria-label="Ranked plans">${summaryHtml()}${planCardsHtml()}</section>
    <section class="detail-col" aria-label="Selected plan">${detailHtml(plan)}</section>
  </div>`;
}

/* ───────────────────── interactions ───────────────────── */

function setState(mutator) {
  mutator();
  refresh();
}

function selectPlan(key, focus = true) {
  state.selectedKey = key;
  saveState();
  renderResults();
  if (focus) {
    const el = document.querySelector(`.plan-card[data-key="${CSS.escape(key)}"]`);
    if (el) el.focus({ preventScroll: true });
  }
}

function showMore() {
  view.limit += LIST_STEP * 2;
  renderResults();
  const btn = $('.plan-more');
  if (btn) btn.focus({ preventScroll: true });
}

function togglePin(courseId, sectionId) {
  const pins = { ...state.rules.pins };
  if (pins[courseId] === sectionId) delete pins[courseId];
  else pins[courseId] = sectionId;
  state.rules = { ...state.rules, pins };
  refresh();
  const btn = document.querySelector(`.sec-row[data-section="${CSS.escape(sectionId)}"]`);
  if (btn) btn.focus({ preventScroll: true });
  toast(pins[courseId] ? `Locked ${norm.find((c) => c.id === courseId)?.code} ${norm.find((c) => c.id === courseId)?.sections.find((s) => s.id === sectionId)?.code}` : 'Section unlocked');
}

function toggleCourse(courseId) {
  if (view.expanded.has(courseId)) view.expanded.delete(courseId);
  else view.expanded.add(courseId);
  renderCourses();
  const head = document.querySelector(`.course-head[data-course="${CSS.escape(courseId)}"]`);
  if (head) head.focus({ preventScroll: true });
}

function removeCourse(courseId) {
  const c = state.courses.find((x) => x.id === courseId);
  if (!c) return;
  state.courses = state.courses.filter((x) => x.id !== courseId);
  const pins = { ...state.rules.pins };
  delete pins[courseId];
  state.rules = { ...state.rules, pins };
  view.expanded.delete(courseId);
  refresh();
  toast(`Removed ${c.code} ${c.title}`);
}

function applyRelax(index) {
  const r = result.infeasible?.relaxations?.[index];
  if (!r) return;
  const rules = { ...state.rules, ...r.patch };
  state.rules = rules;
  refresh();
  toast(`Applied: ${r.label}`);
}

function applyDrop(index) {
  const d = result.infeasible?.drops?.[index];
  if (!d) return;
  state.courses = state.courses.filter((c) => c.id !== d.courseId);
  const pins = { ...state.rules.pins };
  delete pins[d.courseId];
  state.rules = { ...state.rules, pins };
  view.expanded.delete(d.courseId);
  refresh();
  toast(`Dropped ${d.label}`);
}

function updateWeight(key, value) {
  state.weights = { ...state.weights, [key]: Number(value) };
  const badge = $(`.weight-val[data-for="${key}"]`);
  if (badge) badge.textContent = String(value);
  const input = $(`input[data-weight="${key}"]`);
  if (input) input.style.setProperty('--fill', `${(Number(value) / 5) * 100}%`);
  if (sliderFrame) return;
  sliderFrame = requestAnimationFrame(() => {
    sliderFrame = null;
    recompute();
    renderTermCard();
    renderResults();
    saveState();
  });
}

function resetSample() {
  state = sampleState();
  view = { expanded: new Set(), limit: LIST_STEP };
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  refresh();
  toast('Sample term restored.');
}

async function copyShareLink() {
  const url = `${location.origin}${location.pathname}#s=${encodeState(state)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Share link copied — it carries the whole term.');
  } catch {
    window.prompt('Copy this link:', url);
  }
}

function exportICS() {
  const plan = result.ranked.find((p) => p.id === state.selectedKey) || result.ranked[0];
  if (!plan) { toast('No plan to export yet — relax a rule first.'); return; }
  const sections = plan.sections.map((s) => {
    const meta = sectionMeta.get(s.id);
    return { ...s, courseId: meta.course.id, courseCode: meta.course.code, title: meta.course.title };
  });
  const ics = buildICS(sections, state.term, {});
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = icsFileName(state.term);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(`Exported ${icsFileName(state.term)} — ${plural(plan.sections.length, 'class', 'classes')} for ${state.term.weeks} weeks.`);
}

/* add-course dialog */

function openAddDialog() {
  const dialog = $('#add-dialog');
  $('#add-form').reset();
  $('#f-credits').value = '3';
  const err = $('#f-error');
  err.hidden = true;
  err.textContent = '';
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  $('#f-code').focus();
}

function closeAddDialog() {
  const dialog = $('#add-dialog');
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

function submitAddCourse(event) {
  event.preventDefault();
  const err = $('#f-error');
  const res = buildCourse({
    code: $('#f-code').value,
    title: $('#f-title').value,
    credits: $('#f-credits').value,
    color: state.courses.length % PALETTE.length,
    sectionsText: $('#f-sections').value,
    existing: state.courses,
  });
  if (res.error) {
    err.textContent = res.error;
    err.hidden = false;
    return;
  }
  state.courses = [...state.courses, res.course];
  view.expanded.add(res.course.id);
  view.limit = LIST_STEP;
  closeAddDialog();
  refresh();
  toast(`Added ${res.course.code} ${res.course.title} · ${plural(res.course.sections.length, 'section')}`);
}

/* toast */

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

/* ───────────────────── events ───────────────────── */

function bindEvents() {
  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (target) {
      const action = target.dataset.action;
      if (action === 'toggle-course') toggleCourse(target.dataset.course);
      else if (action === 'pin') togglePin(target.dataset.course, target.dataset.section);
      else if (action === 'remove-course') removeCourse(target.dataset.course);
      else if (action === 'select-plan') selectPlan(target.dataset.key);
      else if (action === 'show-more') showMore();
      else if (action === 'apply-relax') applyRelax(Number(target.dataset.index));
      else if (action === 'apply-drop') applyDrop(Number(target.dataset.index));
      else if (action === 'notbefore') {
        const v = target.dataset.value === '' ? null : target.dataset.value;
        state.rules = { ...state.rules, notBefore: v };
        view.limit = LIST_STEP;
        refresh();
      } else if (action === 'freeday') {
        const d = Number(target.dataset.day);
        const freeDays = state.rules.freeDays.includes(d) ? state.rules.freeDays.filter((x) => x !== d) : [...state.rules.freeDays, d].sort((a, b) => a - b);
        state.rules = { ...state.rules, freeDays };
        view.limit = LIST_STEP;
        refresh();
      }
      return;
    }
    if (event.target === $('#add-dialog')) closeAddDialog();
  });

  document.addEventListener('input', (event) => {
    const input = event.target.closest('input[data-weight]');
    if (input) { updateWeight(input.dataset.weight, input.value); return; }
    if (event.target.closest('#add-form')) {
      const err = $('#f-error');
      if (err && !err.hidden) { err.hidden = true; err.textContent = ''; }
    }
  });

  $('#add-course-btn').addEventListener('click', openAddDialog);
  $('#f-cancel').addEventListener('click', closeAddDialog);
  $('#f-close').addEventListener('click', closeAddDialog);
  $('#add-form').addEventListener('submit', submitAddCourse);
  $('#reset-btn').addEventListener('click', resetSample);
  $('#share-btn').addEventListener('click', copyShareLink);
  $('#export-btn').addEventListener('click', exportICS);

  window.addEventListener('hashchange', () => {
    const fromHash = stateFromHash(location.hash);
    if (fromHash) {
      state = { ...fromHash, selectedKey: fromHash.selectedKey ?? null };
      view = { expanded: new Set(), limit: LIST_STEP };
      refresh();
    }
  });
}

boot();
