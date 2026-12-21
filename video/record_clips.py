#!/usr/bin/env python3
"""Record two real screen-interaction clips (Playwright video, 1728x700) of the live app:
   s4: dragging the priority sliders until the two-day week wins.
   s6: pinning ECON 101 L01 + keeping Friday free -> infeasible -> tapping the Unlock fix.

All clicks go through the mouse at on-screen coordinates, so the recorded frame never
jumps: the page stays scrolled to the same anchor for the whole clip.
"""
import asyncio, os, shutil, sys, time
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
CLIPS = os.path.join(ROOT, "clips")
os.makedirs(CLIPS, exist_ok=True)
URL = sys.argv[1] if len(sys.argv) > 1 else "https://weekfit-168.pages.dev/"
TARGET4 = float(sys.argv[2]) if len(sys.argv) > 2 else 18.2
TARGET6 = float(sys.argv[3]) if len(sys.argv) > 3 else 19.4
CHROME = os.environ.get("CHROME_PATH", "/workspace/.cache/chrome/chrome-linux64/chrome")
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/aptsys/lib:/workspace/.cache/aptsys/root/usr/lib/x86_64-linux-gnu:" + os.environ.get("LD_LIBRARY_PATH", ""))

CURSOR_JS = """
(() => {
  const ready = () => {
    if (document.getElementById('wf-cursor')) return;
    const st = document.createElement('style');
    st.textContent = `#wf-cursor{position:fixed;left:-100px;top:-100px;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:rgba(26,35,51,.88);border:3px solid #F6C84C;box-shadow:0 3px 10px rgba(0,0,0,.4);z-index:2147483647;pointer-events:none;transition:width .07s,height .07s,margin .07s}`;
    document.head.appendChild(st);
    const c = document.createElement('div'); c.id = 'wf-cursor'; document.body.appendChild(c);
    window.addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    window.addEventListener('mousedown', () => { c.style.width = '15px'; c.style.height = '15px'; c.style.margin = '-7.5px 0 0 -7.5px'; }, true);
    window.addEventListener('mouseup', () => { c.style.width = '24px'; c.style.height = '24px'; c.style.margin = '-12px 0 0 -12px'; }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
"""


async def goto_fresh(pg):
    await pg.goto(URL, wait_until="networkidle")
    try:
        await pg.evaluate("localStorage.clear()")
    except Exception:
        pass
    await pg.goto(URL, wait_until="networkidle")
    await pg.wait_for_timeout(600)


async def click_at(pg, locator, hover_ms=420, settle_ms=250):
    box = await locator.bounding_box()
    x = box["x"] + box["width"] / 2
    y = box["y"] + box["height"] / 2
    await pg.mouse.move(x, y, steps=12)
    await pg.wait_for_timeout(hover_ms)
    await pg.mouse.down()
    await pg.wait_for_timeout(70)
    await pg.mouse.up()
    await pg.wait_for_timeout(settle_ms)


async def drag_slider(pg, key, target):
    loc = pg.locator(f'input[data-weight="{key}"]')
    box = await loc.bounding_box()
    cur = float(await loc.input_value())
    w = box["width"]
    cy = box["y"] + box["height"] / 2
    x0 = box["x"] + 9 + (cur / 5) * (w - 18)
    x1 = box["x"] + 9 + (target / 5) * (w - 18)
    await pg.mouse.move(x0, cy, steps=8)
    await pg.wait_for_timeout(200)
    await pg.mouse.down()
    await pg.mouse.move(x1, cy, steps=14)
    await pg.wait_for_timeout(140)
    await pg.mouse.up()
    await pg.wait_for_timeout(420)


async def wait_until(t0, target):
    remain = target - (time.time() - t0)
    if remain > 0:
        await asyncio.sleep(remain)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--hide-scrollbars"])

        # ── s4: priorities ───────────────────────────────────────────────
        d = os.path.join(ROOT, "_rec_s4"); shutil.rmtree(d, ignore_errors=True)
        ctx = await b.new_context(viewport={"width": 1728, "height": 700}, device_scale_factor=1, record_video_dir=d, record_video_size={"width": 1728, "height": 700})
        await ctx.add_init_script(CURSOR_JS)
        pg = await ctx.new_page()
        t0 = time.time()
        await goto_fresh(pg)
        await pg.evaluate("() => { const el = document.querySelector('.priorities'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 76); }")
        await pg.wait_for_timeout(1500)
        for key, target in (("gaps", 0), ("later", 0), ("earlyEnd", 0), ("backups", 0), ("days", 5)):
            await drag_slider(pg, key, target)
        await pg.wait_for_timeout(500)
        await click_at(pg, pg.locator('[data-testid="plan-card"]').first, hover_ms=500, settle_ms=600)
        await wait_until(t0, TARGET4)
        video = pg.video
        await ctx.close()
        shutil.copyfile(await video.path(), os.path.join(CLIPS, "s4-weights.webm"))
        print("s4 recorded", round(time.time() - t0, 2), "s")

        # ── s6: pin a section + "no class before 11:00" -> infeasible -> Unlock ──
        d = os.path.join(ROOT, "_rec_s6"); shutil.rmtree(d, ignore_errors=True)
        ctx = await b.new_context(viewport={"width": 1728, "height": 700}, device_scale_factor=1, record_video_dir=d, record_video_size={"width": 1728, "height": 700})
        await ctx.add_init_script(CURSOR_JS)
        pg = await ctx.new_page()
        t0 = time.time()
        await goto_fresh(pg)
        await pg.evaluate("() => { const el = document.querySelector('.workspace'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70); }")
        await pg.wait_for_timeout(1500)
        await click_at(pg, pg.locator('.course-head[data-course="econ101"]'), hover_ms=450, settle_ms=520)
        await click_at(pg, pg.locator('.sec-row[data-section="econ101-l01"]'), hover_ms=450, settle_ms=650)
        await pg.evaluate("window.scrollBy({top: 140, behavior: 'smooth'})")
        await pg.wait_for_timeout(950)
        await click_at(pg, pg.locator('#notbefore-group button[data-value="11:00"]'), hover_ms=520, settle_ms=2400)
        unlock = pg.locator('.fix-btn', has_text="Unlock ECON 101 L01")
        await click_at(pg, unlock, hover_ms=950, settle_ms=1700)
        await wait_until(t0, TARGET6)
        video = pg.video
        await ctx.close()
        shutil.copyfile(await video.path(), os.path.join(CLIPS, "s6-infeasible.webm"))
        print("s6 recorded", round(time.time() - t0, 2), "s")

        await b.close()

asyncio.run(main())
