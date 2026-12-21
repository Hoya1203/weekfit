# Devpost submission — Cosmo Hacks 2026

- **Status:** ✅ SUBMITTED 2026-12-21 12:11 KST (project id 1357917) — editable until the deadline 2027-01-19 07:00 KST (Jan 18, 2027 4:00 PM CST)
- **Project page:** https://devpost.com/software/weekfit-find-the-timetable-that-fits-your-week
- **Manage page:** https://devpost.com/submit-to/30455-cosmo-hacks-2026/manage/submissions/1357917-weekfit-find-the-timetable-that-fits-your-week/project-overview
- **Hackathon:** https://cosmohacks.devpost.com/ — Theme: Tech for Student & Community Life · tags: Cosmo Hacks · Beginner Friendly · Open Ended · Education
- **Division:** College/University (also written in the About section and spoken as the first line of the demo video)
- **Team:** solo (1 member) — Working solo
- **Project name:** Weekfit — find the timetable that fits your week
- **Elevator pitch:** Paste your course sections and Weekfit searches every conflict-free timetable, ranks the weeks by what matters to you, and shows one-tap fixes when no week fits.
- **Live app:** https://weekfit-168.pages.dev (Cloudflare Pages project `weekfit`)
- **Repo:** https://github.com/Hoya1203/weekfit (public, MIT)
- **Demo video:** https://youtu.be/Qn6a_fFaNKc — YouTube unlisted, 2:14, English narration (speech TTS "Aoede") + real app captures + two live screen-recording clips. Starts with "College, University division."
- **Built with:** javascript · html · css3 · cloudflare · playwright · node.js · education
- **Try it out links:** https://weekfit-168.pages.dev · https://github.com/Hoya1203/weekfit
- **Gallery (5, 3:2):** home / ranked plans / priorities → 2-day week / infeasible fixes / add-course dialog (captions on each)
- **Thumbnail:** 1200×800 (uploaded via Edit thumbnail)
- **Verification:** 39/39 unit tests (node --test), 60/60 Playwright checks against local and live `https://weekfit-168.pages.dev/`, zero console errors
- **Submission page screenshots:** `downloads/hackathon-cosmo-20261221/devpost-submitted-2026-12-21.png`, `devpost-manage-submitted-2026-12-21.png`, `youtube-published-2026-12-21.png`

---

## About the project

The story submitted on Devpost is in [`devpost_story.md`](devpost_story.md) (same text as the public project page).

## Requirement checklist (Cosmo Hacks 2026)

| Requirement | Where |
| --- | --- |
| Public GitHub repository with project code | https://github.com/Hoya1203/weekfit — built Dec 21, 2026 (inside the Dec 19 – Jan 18 build window) |
| 2–3 minute demo video explaining idea, how built, how it works | https://youtu.be/Qn6a_fFaNKc — 2:14 |
| Division stated at the start of the video | Kicker line + first narration sentence: "College, University division." |
| Explain problem, what it does, technologies, team members | Story: Inspiration / What it does / How we built it / Team (solo, College/University) |
| AI use disclosed | Story "AI disclosure": AI coding assistant (Claude) pair-programmed code, tests and copy review; runtime is deterministic with no AI model or API |
| Project built during the build window | Fresh repo, first commit `99c3a6d` on 2026-12-21 (all code written Dec 20–21, 2026) |

## Reproduce

```bash
npm test                           # 39 unit tests
python3 e2e/e2e.py                 # 60 checks, local
python3 e2e/e2e.py https://weekfit-168.pages.dev/   # 60 checks, live
```

Deploy (Cloudflare Pages, static `public/`):

```bash
wrangler pages deploy public --project-name weekfit --branch main
```
