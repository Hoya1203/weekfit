#!/usr/bin/env python3
"""Capture 3:2 gallery screenshots (1200x800) from the live app for the Devpost gallery."""
import asyncio, os, sys
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://weekfit-168.pages.dev/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "submission")
CHROME = os.environ.get("CHROME_PATH", "/workspace/.cache/chrome/chrome-linux64/chrome")
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/aptsys/lib:/workspace/.cache/aptsys/root/usr/lib/x86_64-linux-gnu:" + os.environ.get("LD_LIBRARY_PATH", ""))

async def scroll_to(pg, sel, off=-70):
    await pg.evaluate("([s, o]) => { const e = document.querySelector(s); if (e) window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY + o)); }", [sel, off])
    await pg.wait_for_timeout(250)

async def fresh(pg):
    await pg.goto(URL, wait_until="networkidle")
    await pg.evaluate("localStorage.clear()")
    await pg.goto(URL, wait_until="networkidle")
    await pg.wait_for_timeout(400)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--hide-scrollbars"])
        ctx = await b.new_context(viewport={"width": 1200, "height": 800}, device_scale_factor=1.25)
        pg = await ctx.new_page()
        await pg.goto(URL, wait_until="networkidle"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(OUT, "gallery-1-home.png"))
        await scroll_to(pg, ".results-summary", -80)
        await pg.screenshot(path=os.path.join(OUT, "gallery-2-plans.png"))
        await fresh(pg)
        for k in ("gaps", "later", "earlyEnd", "backups"):
            sl = pg.locator(f'input[data-weight="{k}"]'); await sl.focus(); await pg.keyboard.press("Home"); await pg.wait_for_timeout(100)
        sl = pg.locator('input[data-weight="days"]'); await sl.focus(); await pg.keyboard.press("End"); await pg.wait_for_timeout(350)
        await pg.locator('[data-testid="plan-card"]').first.click(); await pg.wait_for_timeout(300)
        await scroll_to(pg, ".priorities", -70)
        await pg.screenshot(path=os.path.join(OUT, "gallery-3-weights.png"))
        await fresh(pg)
        await pg.click('.course-head[data-course="econ101"]'); await pg.wait_for_timeout(200)
        await pg.click('.sec-row[data-section="econ101-l01"]'); await pg.wait_for_timeout(200)
        await pg.click('#freedays-group button[data-day="4"]'); await pg.wait_for_timeout(350)
        await scroll_to(pg, '[data-testid="infeasible"]', -70)
        await pg.screenshot(path=os.path.join(OUT, "gallery-4-infeasible.png"))
        await fresh(pg)
        await pg.click("#add-course-btn"); await pg.wait_for_timeout(200)
        await pg.fill("#f-code", "HIST 210"); await pg.fill("#f-title", "Modern History"); await pg.fill("#f-credits", "3")
        await pg.fill("#f-sections", "L01  MW 12:00-13:15  Prof. Yoon  Hall 4\nL02  TR 09:00-10:15  Prof. Yoon  Hall 4")
        await pg.wait_for_timeout(250)
        await pg.screenshot(path=os.path.join(OUT, "gallery-5-add.png"))
        await b.close()
    print("gallery shots saved")

asyncio.run(main())
