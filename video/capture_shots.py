#!/usr/bin/env python3
"""Capture the 1728x700 app screenshots used in the demo video (live site)."""
import asyncio, os, sys
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://weekfit-168.pages.dev/"
OUT = os.path.join(os.path.dirname(__file__), "shots")
os.makedirs(OUT, exist_ok=True)
CHROME = os.environ.get("CHROME_PATH", "/workspace/.cache/chrome/chrome-linux64/chrome")
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/aptsys/lib:/workspace/.cache/aptsys/root/usr/lib/x86_64-linux-gnu:" + os.environ.get("LD_LIBRARY_PATH", ""))


async def scroll_to(pg, selector, offset=-84):
    await pg.evaluate("""([sel, off]) => { const el = document.querySelector(sel); if (!el) return; const y = el.getBoundingClientRect().top + window.scrollY + off; window.scrollTo(0, Math.max(0, y)); }""", [selector, offset])
    await pg.wait_for_timeout(220)


async def fresh(pg):
    await pg.evaluate("localStorage.clear()")
    await pg.goto(URL, wait_until="networkidle")
    await pg.wait_for_timeout(500)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--hide-scrollbars"])
        ctx = await b.new_context(viewport={"width": 1728, "height": 700}, device_scale_factor=1)
        pg = await ctx.new_page()
        await pg.goto(URL, wait_until="networkidle"); await pg.wait_for_timeout(500)

        # s1 — hero
        await pg.screenshot(path=f"{OUT}/s1-hero.png")

        # s2 — the term: expand ECON 101 to show the section list
        await pg.click('.course-head[data-course="econ101"]'); await pg.wait_for_timeout(300)
        await scroll_to(pg, ".workspace", -70)
        await pg.screenshot(path=f"{OUT}/s2-term.png")

        # s3 — solver view (default state)
        await fresh(pg)
        await scroll_to(pg, ".results-summary", -96)
        await pg.screenshot(path=f"{OUT}/s3-solver.png")

        # s4 — priorities: all weight on "fewer days" -> 2-day winner
        for k in ("gaps", "later", "earlyEnd", "backups"):
            sl = pg.locator(f'input[data-weight="{k}"]'); await sl.focus(); await pg.keyboard.press("Home"); await pg.wait_for_timeout(120)
        sl = pg.locator('input[data-weight="days"]'); await sl.focus(); await pg.keyboard.press("End"); await pg.wait_for_timeout(400)
        await pg.locator('[data-testid="plan-card"]').first.click(); await pg.wait_for_timeout(300)
        await scroll_to(pg, ".priorities", -76)
        await pg.screenshot(path=f"{OUT}/s4-weights.png")

        # s5 — the week grid + explanation
        await fresh(pg)
        await scroll_to(pg, ".week-scroll", -170)
        await pg.screenshot(path=f"{OUT}/s5-week.png")

        # s6 — infeasible state (pin ECON L01 + keep Friday free)
        await fresh(pg)
        await pg.click('.course-head[data-course="econ101"]'); await pg.wait_for_timeout(250)
        await pg.click('.sec-row[data-section="econ101-l01"]'); await pg.wait_for_timeout(250)
        await pg.click('#freedays-group button[data-day="4"]'); await pg.wait_for_timeout(400)
        await scroll_to(pg, '[data-testid="infeasible"]', -88)
        await pg.screenshot(path=f"{OUT}/s6-infeasible.png")

        # s7 — add-course dialog
        await fresh(pg)
        await pg.click("#add-course-btn"); await pg.wait_for_timeout(250)
        await pg.fill("#f-code", "HIST 210")
        await pg.fill("#f-title", "Modern History")
        await pg.fill("#f-credits", "3")
        await pg.fill("#f-sections", "L01  MW 12:00-13:15  Prof. Yoon  Hall 4\nL02  TR 09:00-10:15  Prof. Yoon  Hall 4")
        await pg.wait_for_timeout(250)
        await pg.screenshot(path=f"{OUT}/s7-add.png")

        await b.close()
    print("shots saved to", OUT)

asyncio.run(main())
