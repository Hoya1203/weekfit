## Inspiration

Course registration hands students a list of sections, not a week. Five courses with four or five sections each is **1,500 ways to arrange a term** before a single time conflict is checked — so most students grab sections one at a time and hope. The result is an 8 a.m. lecture they could have avoided, four hours of dead time between two classes, or a Friday they never wanted.

We tried the schedule builders students already use: they are mostly drawing tools — you drag classes into a grid and they paint overlaps red. Weekfit flips the question around. You describe the section space and what matters to you, and the app **searches every conflict-free combination**, ranks the weeks that fit your real life, and draws the best ones.

## What it does

- **Describe your term.** Weekfit opens with a fictional sample term (5 courses, 22 sections, 1,500 raw combinations). *Add course* parses a pasted section list — one line per section, with days like `MW`, `TR`, `MWF` and times like `10:00-11:15` or `9:00am-10:15am`. Lines it cannot read come back with their line number instead of being guessed at.
- **Search the whole space.** Every assignment of one section per course is checked for clashes. On the sample term, **1,500 combinations become 454 conflict-free plans**, usually in under 10 ms.
- **Set hard rules and pin sections.** *No class starts before* 09:00 / 10:00 / 11:00; keep any weekday free; tap a section to pin it so every plan must use it.
- **Choose what matters.** Five 0–5 sliders — fewer days on campus, less dead time between classes, later first class, finish earlier, backup sections — re-rank every plan the moment you let go.
- **Read the winning week.** A drawn Mon–Fri grid with colored course blocks, gap labels between classes, lunch breaks inside the 11:30–13:30 window, and a hatched free day. Chips summarize the week, and a bar breakdown explains exactly why this plan scores what it scores.
- **When nothing fits, one tap shows the way out.** Instead of a dead end, Weekfit probes the actual rules and lists fixes with the real number of plans each unlocks: *Unlock ECON 101 L01 → +231 plans*, *Allow Fri classes → +102 plans*, *Drop ECON 101 → +133 plans* — plus any two courses that clash in every section pairing. Tap one and the timetable appears.
- **Take it with you.** Export the chosen plan as an `.ics` calendar (one weekly event per meeting day, repeating for the term) or copy a link that carries the whole term — courses, weights, rules, pin and selected plan — in the URL fragment.

## How we built it

Weekfit is dependency-free JavaScript: ES modules, hand-written CSS and self-hosted fonts, hosted as a static directory on Cloudflare Pages. No framework, no bundler, no backend.

- **`solver.js`** — a depth-first search over courses ordered by fewest options (most-constrained-variable ordering). For each weekday it keeps the list of occupied intervals and rejects a clashing section *before* descending. A pin collapses a course to one option and cuts the tree immediately. Bounds (12,000 plans / 400,000 steps) protect the browser, and the summary says when a cap was hit.
- **`score.js`** — feature extractors measure days on campus, dead time, first and last class, and the longest lunch window. Each becomes a 0–1 component with fixed, readable anchors (finish by 15:00 = 1.0, 18:00 = 0; 8:00 start = 0, 10:00 = 1.0) so a score means the same thing before and after a rule change. `Fit = round(100 × Σ weightᵢ·componentᵢ / Σ weightᵢ)`.
- **Backups** — a backup is one alternative section for one course that still yields a conflict-free plan within 8 points of this plan's base fit. Plans are keyed by their section ids, so each single-section swap is an O(1) lookup; the count is the safety net for registration day.
- **`explainInfeasible()`** — re-runs the solver on relaxed copies of the rules (remove each free day, drop the not-before limit, unlock each pin) and on the term with each single course removed, then sorts the fixes by how many plans they unlock. Every suggested fix is verified by an actual solve.
- **`ics.js`** — RFC 5545 export with escaping, 75-octet line folding and `RRULE:FREQ=WEEKLY;COUNT=15`.
- **`share.js` / `model.js`** — the whole term round-trips through `#s=` as JSON → UTF-8 → base64url, and a sanitizer repairs anything that arrives malformed.
- **Verification** — 39 unit tests (`node --test`) and 60 Playwright browser checks, run against both the local folder and the live URL: solver counts, pins, infeasible fixes, scoring, `.ics` structure, share-link round trip, the add-course dialog, persistence across reloads, keyboard selection, a 390px phone layout, and zero console errors.
- **AI disclosure** — an AI coding assistant (Claude) was used for pair-programming the code, drafting tests and reviewing copy and design decisions. Every line of logic is in the repository, the solver and scorer are deterministic pure functions, and no AI model or external API runs in the app.

## Challenges we ran into

- **Enumerating "every combination" without freezing the tab.** Pruning clashes as sections are placed, searching the smallest courses first, and capping the search honestly kept the sample term at a few milliseconds for 454 valid plans from 1,500 combinations.
- **Scoring trade-offs honestly.** A naive relative score made good plans look mediocre because one outlier plan could be perfect on a dimension; fixed anchors plus a per-priority bar breakdown made the number explainable.
- **Turning "no plan" into an answer.** The most useful moment is when nothing fits, so every fix button carries a real count produced by re-solving the relaxed rules — and the drop-a-course option exists precisely because sometimes the honest answer is "something has to go".
- **A parser that is forgiving but not silent.** Pasted section lists come in many shapes; unreadable lines are reported with their line number rather than silently skipped.
- **A phone layout that does not slide sideways.** The week grid scrolls inside its own card while the page itself never widens.

## What we learned

- Students do not need another drag-and-drop grid; they need to see the space of possible weeks and the cost of a nicer one.
- A score you can audit (fixed anchors + breakdown) builds far more trust than a black-box "best" badge.
- Error states are features: "no week fits" is the best moment to tell someone which rule is expensive.

## What's next

- Import from a school's course-search CSV, then live seat counts.
- Campus travel time and back-to-back buffers between buildings.
- Multi-term planning, so this semester's choices can account for next semester's prerequisites.
- An offline-installable PWA.

## Team

Solo build by one college student — **College/University division**, Cosmo Hacks 2026.

**Live app:** https://weekfit-168.pages.dev
**Code (MIT):** https://github.com/Hoya1203/weekfit
**Demo video (2:14):** https://youtu.be/Qn6a_fFaNKc
