# Weekfit — every timetable that fits your week, ranked

**Live app:** https://weekfit-168.pages.dev
**Demo video:** https://youtu.be/Qn6a_fFaNKc (2:14, English narration, unlisted)
**Devpost submission:** https://devpost.com/software/weekfit-find-the-timetable-that-fits-your-week (submitted 2026-12-21)
**Hackathon:** [Cosmo Hacks 2026](https://cosmohacks.devpost.com/) · Theme: *Tech for Student & Community Life* · Division: College/University · Dec 19, 2026 – Jan 18, 2027

![Weekfit — the solver view: 454 conflict-free plans, top plan opens on the week grid](docs/screenshots/02-plan.png)

Weekfit is a timetable planner for college students that does the thing every course-registration
season turns into guesswork: **look at every combination of sections at once**. Add your courses and
their sections (or start from the built-in sample term), and Weekfit enumerates every conflict-free
timetable in the section space, scores each one against what you actually care about — fewer days on
campus, less dead time between classes, a later first class, an earlier finish, and how many backup
sections exist if one fills up — and shows the ranked weeks on a drawn timetable.

No account. No server. No build step. Your timetable never leaves the browser tab.

> Built during the Cosmo Hacks 2026 build window (Dec 19, 2026 – Jan 18, 2027). The sample term is
> fictional; Weekfit is a scheduling aid, not a registrar — always confirm sections in your school's
> official system.

---

## The problem

Registration gives you a pile of sections, not a week. A typical term is five courses with four or five
sections each — **1,500 ways to arrange them before conflicts**, and most students sample one or two
by hand. So they end up with a Friday they never wanted, four hours of dead time between two lectures,
an 8:00 class they could have avoided, and no idea whether a better week even exists.

Existing schedule builders are mostly visual editors: you drag classes in and they flag red overlaps.
Weekfit flips that around. You state the section space and your priorities, and the app *searches the
whole space* — every conflict-free combination — then explains the best ones.

## What it does

1. **Describe your term.** The app opens with a sample term (5 courses, 22 sections, 1,500 raw
   combinations) you can edit edge to edge. **Add course** parses a pasted section list in seconds:
   ```
   L01  MW 10:00-11:15  Dr. Reyes  Science 204
   L02  TR 13:00-14:15  Prof. Khan
   ```
   Days can be `MW`, `TR`, `MWF`, `TuTh`, `Tue/Thu`; times may be 24-hour or `9:00am-10:15am`. Unreadable
   lines come back with their line number instead of being guessed at.
2. **Search the whole space.** Every assignment of one section per course is checked for clashes.
   On the sample term, 1,500 combinations become **454 conflict-free plans**, usually in under 10 ms.
3. **Set hard rules.** *No class starts before* 09:00 / 10:00 / 11:00 and *keep days free* (Mon–Fri
   chips). Anything that breaks a rule is dropped before ranking.
4. **Lock the section you refuse to lose.** Tap any section to pin it; every plan will use it until
   you unlock it.
5. **Choose what matters.** Five 0–5 sliders — fewer days on campus, less dead time between classes,
   later first class, finish earlier, backup sections — re-rank every plan the moment you let go.
6. **Read the winning week.** A drawn Mon–Fri grid with colored course blocks, gap labels between
   classes, lunch bands inside 11:30–13:30, and a free-day hatch. Chips summarize the week
   (days on campus, dead time, first/last class, lunch breaks, backups) and a bar breakdown explains
   exactly why this plan scores what it scores.
7. **When nothing fits, get the way out.** Instead of a dead end, Weekfit probes the actual rules and
   lists one-tap fixes, each with the real number of plans it unlocks: *Unlock ECON 101 L01 → +231 plans*,
   *Allow Fri classes → +102 plans*, *Drop ECON 101 → +133 plans* — plus any two courses that clash
   in every section pairing. Tap one and the timetable appears.
8. **Take it with you.** Copy a link that carries the whole term (courses, weights, rules, pin,
   selected plan) in the URL fragment, or export the chosen plan as an `.ics` calendar file: one
   weekly VEVENT per meeting day, repeating for the term, with room and instructor.

## How the engine works

Everything lives in `public/src/` as dependency-free ES modules:

| Module | Job |
| --- | --- |
| `time.js` | Parse clocks (`9:00`, `2:15pm`), day patterns (`MWF`, `TR`, `TuTh`), durations, labels. |
| `solver.js` | `solve()` — depth-first enumeration of conflict-free plans; `allowedSections()` hard rules; `explainInfeasible()` probes. |
| `score.js` | Features (days on campus, dead time, first/last class, lunch span), 0–1 components, weighted fit, backup swaps. |
| `ics.js` | RFC 5545 export with escaping, text folding and weekly recurrence. |
| `share.js` | `#s=` URL-fragment encoding (JSON → UTF-8 → base64url). |
| `model.js` | Pasted-section parser, add-course validation, share-link sanitizer, palette. |
| `sample.js` | The fictional Spring 2027 example term. |
| `app.js` | Rendering, events, localStorage, dialog, toast. |

### Solving

- Each section is normalized to minute integers: `{ days: [0, 2], startMin: 540, endMin: 615 }`.
- A depth-first search assigns one section per course while keeping, for each weekday, the list of
  already-occupied intervals. A candidate is rejected **before descending** if it overlaps anything
  already placed (`start < other.end && other.start < end` on a shared day).
- Courses are searched smallest option list first (most-constrained-variable ordering). A single pin
  reduces a course to one option, which cuts the tree immediately.
- Bounds protect the browser: at most 12,000 plans and 400,000 steps per solve; the summary says when
  a cap was hit.

### Scoring

Each feature maps to a 0–1 component with fixed anchors, so a score of 76 reads the same before and
after you change a rule:

| Priority | Component (1.0 when …) |
| --- | --- |
| Fewer days on campus | 3 days or fewer = 1.0 · 4 days = 0.85 · 5 days = 0.5 |
| Less dead time | 0 min = 1.0, 12 h total = 0, linear in between |
| Later first class | 8:00 = 0, 10:00 or later = 1.0 |
| Finish earlier | 15:00 or earlier = 1.0, 18:00 = 0 |
| Backup sections | 8 single-section backup swaps = 1.0 |

`Fit = round(100 × Σ weightᵢ·componentᵢ / Σ weightᵢ)`. If every slider is at zero, equal weights are
used instead of dividing by zero.

**Backups** are the safety net for registration day: a backup is one alternative section for one
course that still produces a conflict-free plan scoring within 8 points of this plan's base fit. The
list shows how many such swaps each plan has, and the selected plan's count.

### When nothing fits

`explainInfeasible()` re-runs the solver on relaxed copies of the rules — removing each free day,
dropping the not-before limit, unlocking each pinned section — and on the term with each single
course removed. It also checks every pair of remaining courses to find pairs that clash in every
section pairing. Results are sorted by how many plans each fix unlocks.

## Tests

```bash
npm test            # 39 unit tests, node --test, no dependencies
python3 e2e/e2e.py  # 60 Playwright checks in real Chromium against public/
python3 e2e/e2e.py https://weekfit-168.pages.dev/   # same suite against the live URL
```

- **Unit (`tests/`, 39 passing):** clock and day-pattern parsing, clash detection, the 454-plan sample
  result and every enumerated plan's conflict-freedom, hard rules and pins, infeasibility probes
  (each suggested fix is re-solved to prove it unlocks plans), cap behavior, scoring anchors, weight
  fallback, backup counting, .ics structure/escaping/folding/file name, share-link round trip and
  sanitizing, the pasted-section parser and add-course validation.
- **End-to-end (`e2e/e2e.py`, 60 passing):** first load, switching plans, sliders re-ranking (the
  winner becomes a 2-day week), hard rules, pinning, the infeasible state and both one-tap fixes,
  the add-course dialog (error, success, parsed times), removing a course, persistence across reload,
  `.ics` download and contents, share-link round trip in a second tab, keyboard selection, phone
  layout without page overflow, and zero console errors.

The E2E run also produces the screenshots in `docs/screenshots/`.

## Run locally

```bash
node tools/serve.mjs 4173      # → http://localhost:4173
```

No install step, no bundler: `public/` is the deployable site (HTML, CSS, ES modules, self-hosted
woff2 fonts). Hosted on Cloudflare Pages as a static directory.

## Repo layout

```
public/                    deployable static site
  index.html, styles.css, fonts.css, fonts/
  src/                     engine + UI modules (time, solver, score, ics, share, model, sample, app)
tests/                     node --test unit tests
e2e/e2e.py                 Playwright end-to-end suite + screenshot capture
tools/serve.mjs            tiny static server for local development
docs/screenshots/          README / Devpost screenshots from the live app
docs/DEVPOST.md            Devpost story, built-with tags, submission record
video/                     demo video pipeline: scenes.json, TTS, live clips, plates, build_video.py
```

## Privacy

Weekfit is a static page. There is no backend, no analytics, no network request at runtime — fonts,
scripts and styles are served from the same origin. The term is saved in the browser's `localStorage`
and a share link puts the term in the URL fragment after `#`, which browsers never send to a server.

## Built with

JavaScript (ES modules, no framework) · CSS · HTML · Cloudflare Pages · Node's built-in test runner ·
Playwright · Python (icon-free SVG, test tooling). Fonts: Fraunces, Instrument Sans and JetBrains
Mono (SIL Open Font License), self-hosted.

## AI disclosure

Weekfit was built with an AI coding assistant (Claude) used for pair-programming the code, writing
tests, and reviewing copy and design decisions. Every line of logic is in this repository, the solver
and scorer are deterministic pure functions with no model or external API in the runtime, and the
author can walk through any module above.

## Limitations

- The sample term is made up. Weekfit does not connect to a registrar: there is no seat, waitlist,
  prerequisite or credit-audit data.
- A "conflict" is a shared weekday with overlapping clock times. Back-to-back classes are allowed;
  campus travel time is not modeled.
- Only Mon–Fri day patterns and times within one day are supported.
- It is a planning aid, not a registration: confirm everything in your school's official system.
