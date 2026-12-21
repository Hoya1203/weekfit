#!/usr/bin/env python3
"""End-to-end check of Weekfit in a real Chromium browser.

    python3 e2e/e2e.py                         # against the local public/ folder
    python3 e2e/e2e.py https://weekfit.pages.dev/   # against the live deployment

Drives every flow a visitor or judge would try: the sample term, picking a
plan, the priority sliders, hard rules, pinning a section, the infeasible
state and its one-tap fixes, adding / removing a course, the .ics export,
the share link, persistence across reloads, and a phone-sized layout.
Screenshots for the README land in docs/screenshots/.
"""
import functools
import json
import os
import pathlib
import sys
import tempfile
import threading
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "docs" / "screenshots"
CHROME = os.environ.get("CHROME_PATH", "/workspace/.cache/chrome/chrome-linux64/chrome")
os.environ.setdefault("LD_LIBRARY_PATH", ":".join([
    "/workspace/.cache/aptsys/lib",
    "/workspace/.cache/aptsys/root/usr/lib/x86_64-linux-gnu",
]) + ":" + os.environ.get("LD_LIBRARY_PATH", ""))

RESULTS = []


def check(name, condition, detail=""):
    RESULTS.append((name, bool(condition), str(detail)))
    print(("PASS " if condition else "FAIL ") + name + ("" if condition else f"  [{detail}]"))


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve_local():
    handler = functools.partial(Quiet, directory=str(ROOT / "public"))
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{httpd.server_address[1]}/"


def wait(pg, ms=180):
    pg.wait_for_timeout(ms)


def count(pg):
    return int(pg.locator('[data-testid="plan-count"]').inner_text().replace(",", ""))


def detail_fit(pg):
    return int(pg.locator('[data-testid="detail-fit"]').inner_text())


def selected_card(pg):
    return pg.locator('.plan-card[aria-pressed="true"]')


def pick_nth(pg, n):
    pg.locator('[data-testid="plan-card"]').nth(n).click()
    wait(pg)


def set_slider(pg, key, edge):
    slider = pg.locator(f'input[data-weight="{key}"]')
    slider.focus()
    pg.keyboard.press("End" if edge == "max" else "Home")
    wait(pg, 220)


def main():
    from playwright.sync_api import sync_playwright

    live = len(sys.argv) > 1
    url = sys.argv[1] if live else None
    httpd = None
    if not live:
        httpd, url = serve_local()
    print(f"target: {url}\n" + "-" * 70)
    SHOTS.mkdir(parents=True, exist_ok=True)
    console_errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--hide-scrollbars"])
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True,
                                  permissions=["clipboard-read", "clipboard-write"])
        pg = ctx.new_page()
        pg.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: console_errors.append(f"pageerror: {e}"))

        # ── 1. first load ────────────────────────────────────────────────────
        pg.goto(url, wait_until="networkidle")
        wait(pg, 400)
        check("title mentions Weekfit", "Weekfit" in pg.title(), pg.title())
        check("sample term solves to 454 plans", count(pg) == 454, count(pg))
        check("summary shows combinations and solve time", "1,500 combinations" in pg.locator(".count-sub").inner_text(), pg.locator(".count-sub").inner_text())
        check("8 plan cards listed first", pg.locator('[data-testid="plan-card"]').count() == 8, pg.locator('[data-testid="plan-card"]').count())
        check("first plan is selected", selected_card(pg).count() == 1)
        check("detail fit equals first card fit", str(detail_fit(pg)) in pg.locator('[data-testid="plan-card"]').first.inner_text())
        check("week grid draws 10 meetings (5 courses, two days each)", pg.locator('[data-testid="block"]').count() == 10, pg.locator('[data-testid="block"]').count())
        check("Friday is shown free for the top plan", pg.locator('.day-col.is-free').count() == 1)
        pg.screenshot(path=str(SHOTS / "01-home.png"))

        # ── 2. select another plan ───────────────────────────────────────────
        pick_nth(pg, 1)
        check("clicking a card selects it", selected_card(pg).get_attribute("data-key") == pg.locator('[data-testid="plan-card"]').nth(1).get_attribute("data-key"))
        check("detail follows the selected card", str(detail_fit(pg)) in pg.locator('[data-testid="plan-card"]').nth(1).inner_text())
        check("url stays clean without a hash", "#s=" not in pg.url, pg.url)

        # ── 3. weights rescore instantly ────────────────────────────────────
        for k in ("gaps", "later", "earlyEnd", "backups"):
            set_slider(pg, k, "min")
        set_slider(pg, "days", "max")
        check("weights: all-on-days keeps 454 plans", count(pg) == 454, count(pg))
        pick_nth(pg, 0)
        wide_chips = " ".join(pg.locator(".chips").inner_text().split())
        check("weights: the winner becomes a 2-day week", "2 days on campus" in wide_chips, wide_chips)
        check("weights: top fit hits 100", detail_fit(pg) == 100, detail_fit(pg))
        pg.screenshot(path=str(SHOTS / "07-weights.png"), full_page=True)
        pg.click("#reset-btn")
        wait(pg, 250)
        check("reset restores the default weights and 454 plans", count(pg) == 454 and detail_fit(pg) == 69, f"{count(pg)} / {detail_fit(pg)}")

        # ── 4. hard rules ────────────────────────────────────────────────────
        pg.click('#notbefore-group button[data-value="11:00"]')
        wait(pg)
        check("not before 11:00 -> 24 plans", count(pg) == 24, count(pg))
        chips_flat = " ".join(pg.locator(".chips").inner_text().split())
        check("not before 11:00: first class chip >= 11:00", any(t in chips_flat for t in ("first 11:00", "first 11:30", "first 12:00", "first 12:30", "first 13:00")), chips_flat)
        pg.click('#freedays-group button[data-day="4"]')
        wait(pg)
        check("not before 11:00 + Friday free -> 20 plans", count(pg) == 20, count(pg))
        check("free-day button is pressed", pg.locator('#freedays-group button[data-day="4"]').get_attribute("aria-pressed") == "true")

        # ── 5. pin a section; infeasible state; one-tap fixes ──────────────
        pg.click('#freedays-group button[data-day="4"]')
        pg.click('#notbefore-group button[data-value=""]')
        wait(pg)
        pg.click('.course-head[data-course="econ101"]')
        wait(pg)
        check("course expands to show its sections", pg.locator('.course[data-course="econ101"] .sec-row').count() == 4)
        pg.screenshot(path=str(SHOTS / "03-course-expanded.png"), full_page=True)
        pg.click('.sec-row[data-section="econ101-l01"]')
        wait(pg, 300)
        check("pinning ECON L01 leaves 102 plans", count(pg) == 102, count(pg))
        check("pinned badge appears on the course", pg.locator('.course[data-course="econ101"] .course-pinbadge').count() == 1)
        check("selected plan uses the pinned ECON L01", "L01" in pg.locator(".legend").inner_text() and "ECON 101" in pg.locator(".legend").inner_text(), pg.locator(".legend").inner_text()[:200])
        pg.click('#freedays-group button[data-day="4"]')
        wait(pg, 300)
        check("pinning an MWF section + Friday free is infeasible", pg.locator('[data-testid="infeasible"]').count() == 1)
        inf_text = pg.locator('[data-testid="infeasible"]').inner_text()
        check("infeasible state names the blocked course", "ECON 101" in inf_text and "none of its sections fit" in inf_text, inf_text[:160])
        check("infeasible state offers Unlock + Allow Friday", "Unlock ECON 101 L01" in inf_text and "Allow Fri classes" in inf_text, inf_text)
        check("infeasible state offers dropping ECON 101", "Drop ECON 101" in inf_text)
        pg.screenshot(path=str(SHOTS / "04-infeasible.png"), full_page=True)
        pg.click('.fix-btn:has-text("Unlock ECON 101 L01")')
        wait(pg, 300)
        check("tapping Unlock applies the fix -> 231 plans", count(pg) == 231, count(pg))
        check("pin is removed after Unlock", pg.locator('.course-pinbadge').count() == 0)

        # make it infeasible again (pin ECON L01 while Friday stays free), then take the drop fix
        if pg.locator('.course[data-course="econ101"] .sec-row').count() == 0:
            pg.click('.course-head[data-course="econ101"]')
            wait(pg)
        pg.click('.course[data-course="econ101"] .sec-row[data-section="econ101-l01"]')
        wait(pg, 300)
        check("re-pinning under Friday-free is infeasible again", pg.locator('[data-testid="infeasible"]').count() == 1)
        pg.click('.fix-btn:has-text("Drop ECON 101")')
        wait(pg, 300)
        check("tapping Drop removes the course and unlocks the table", pg.locator('.course[data-course="econ101"]').count() == 0 and count(pg) == 133, f"{pg.locator('.course[data-course=\"econ101\"]').count()} / {count(pg)}")
        check("toast confirms the drop", "Dropped ECON 101" in pg.locator("#toast").inner_text(), pg.locator("#toast").inner_text())

        # ── 6. add a course with the dialog ────────────────────────────────
        pg.click("#add-course-btn")
        pg.wait_for_selector("#add-dialog[open]")
        wait(pg)
        pg.click("#f-submit")
        wait(pg)
        check("empty add form shows an error", pg.locator("#f-error").is_visible() and "required" in pg.locator("#f-error").inner_text().lower(), pg.locator("#f-error").inner_text())
        pg.fill("#f-code", "HIST 210")
        pg.fill("#f-title", "Modern History")
        pg.fill("#f-credits", "3")
        pg.fill("#f-sections", "L01  MW 12:00-13:15  Prof. Yoon  Hall 4\nL02  TR 09:00-10:15  Prof. Yoon  Hall 4")
        pg.screenshot(path=str(SHOTS / "05-add-course.png"))
        pg.click("#f-submit")
        wait(pg, 350)
        check("dialog closes after adding", pg.locator("#add-dialog[open]").count() == 0)
        check("new course appears in the list with 2 sections", pg.locator('.course[data-course="hist-210"]').count() == 1 and "2 sec" in pg.locator('.course[data-course="hist-210"]').inner_text(), pg.locator('.course[data-course="hist-210"]').inner_text() if pg.locator('.course[data-course="hist-210"]').count() else "missing")
        check("adding a course changes the plan count", count(pg) != 133, count(pg))
        check("new course is expanded to show parsed sections", pg.locator('.course[data-course="hist-210"] .sec-row').count() == 2)
        bad_hist = pg.locator('.course[data-course="hist-210"]').inner_text()
        check("parsed section time reads MW 12:00-13:15", "MW 12:00–13:15" in bad_hist, bad_hist[:120])

        # remove the added course
        pg.click('.course[data-course="hist-210"] .link-danger')
        wait(pg, 300)
        check("Remove deletes the added course", pg.locator('.course[data-course="hist-210"]').count() == 0)
        check("back to 4 courses after removal", pg.locator(".course").count() == 4, pg.locator(".course").count())

        # ── 7. reload keeps the state (localStorage) ───────────────────────
        pg.reload(wait_until="networkidle")
        wait(pg, 350)
        check("reload keeps the edited term (4 courses)", pg.locator(".course").count() == 4, pg.locator(".course").count())

        # ── 8. reset + export .ics ─────────────────────────────────────────
        pg.click("#reset-btn")
        wait(pg, 300)
        check("reset sample brings back 5 courses / 454 plans", pg.locator(".course").count() == 5 and count(pg) == 454, f"{pg.locator('.course').count()} / {count(pg)}")
        wait(pg, 3000)  # let the toast fade before the README screenshot
        pg.screenshot(path=str(SHOTS / "02-plan.png"), full_page=True)
        with pg.expect_download() as dl_info:
            pg.click("#export-btn")
        dl = dl_info.value
        check("export downloads weekfit-spring-2027.ics", dl.suggested_filename == "weekfit-spring-2027.ics", dl.suggested_filename)
        tmp = pathlib.Path(tempfile.mkdtemp()) / dl.suggested_filename
        dl.save_as(str(tmp))
        ics = tmp.read_bytes().decode("utf-8")
        events = ics.count("BEGIN:VEVENT")
        check(".ics holds one weekly event per meeting day (10)", events == 10, events)
        check(".ics repeats for 15 weeks", ics.count("RRULE:FREQ=WEEKLY;COUNT=15") == 10, ics.count("COUNT=15"))
        check(".ics starts on the term Monday", "DTSTART:20270111T130000" in ics, [l for l in ics.splitlines() if l.startswith("DTSTART")][:3])
        check(".ics carries the first course", "SUMMARY:CS 201 Data Structures · L03" in ics.replace("\r\n ", ""))
        check(".ics lines stay within 75 octets", all(len(l.encode("utf-8")) <= 75 for l in ics.split("\r\n")))

        # ── 9. share link round-trip ───────────────────────────────────────
        pg.click('.course-head[data-course="cs201"]')
        wait(pg)
        pg.click('.course[data-course="cs201"] .sec-row[data-section="cs201-l04"]')
        wait(pg, 300)
        pinned_count = count(pg)
        pg.click("#share-btn")
        wait(pg, 300)
        check("share shows the copied toast", "copied" in pg.locator("#toast").inner_text().lower(), pg.locator("#toast").inner_text())
        try:
            shared_url = pg.evaluate("navigator.clipboard.readText()")
        except Exception as exc:  # pragma: no cover - clipboard permission differences
            shared_url = ""
            print("  (clipboard read unavailable:", exc, ")")
        check("share link carries the term in #s=", "#s=" in shared_url, shared_url[:90])
        if "#s=" in shared_url:
            pg2 = ctx.new_page()
            pg2.goto(shared_url, wait_until="networkidle")
            wait(pg2, 400)
            check("shared link reopens the same edited term", count(pg2) == pinned_count, f"{count(pg2)} vs {pinned_count}")
            check("shared link keeps the pinned CS 201 section", pg2.locator('.course[data-course="cs201"] .course-pinbadge').count() == 1)
            check("shared link draws the full week again", pg2.locator('[data-testid="block"]').count() == 10, pg2.locator('[data-testid="block"]').count())
            pg2.close()
        pg.click('.course[data-course="cs201"] .sec-row[data-section="cs201-l04"]')
        wait(pg, 250)
        check("unpinning restores 454 plans", count(pg) == 454, count(pg))

        # keyboard: tab to the list and Enter selects
        pg.locator('[data-testid="plan-card"]').nth(2).focus()
        pg.keyboard.press("Enter")
        wait(pg)
        check("keyboard Enter selects a plan card", pg.locator('[data-testid="plan-card"]').nth(2).get_attribute("aria-pressed") == "true")

        # ── 10. phone layout ───────────────────────────────────────────────
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = mctx.new_page()
        mctx.clear_cookies()
        mp.goto(url.split("#")[0], wait_until="networkidle")
        mp.wait_for_timeout(500)
        overflow = mp.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        layout_w = mp.evaluate("window.innerWidth")
        check("phone: no horizontal overflow of the page", overflow <= 1 and layout_w <= 400, f"overflow={overflow} innerWidth={layout_w}")
        grid = mp.evaluate("() => { const el = document.querySelector('.week-scroll'); return { scroll: el.scrollWidth, client: el.clientWidth }; }")
        check("phone: week grid scrolls inside its card", grid["scroll"] > grid["client"] and grid["client"] <= 360, grid)
        check("phone: plans still render", mp.locator('[data-testid="plan-card"]').count() >= 8, mp.locator('[data-testid="plan-card"]').count())
        check("phone: week grid blocks visible", mp.locator('[data-testid="block"]').first.is_visible())
        mp.screenshot(path=str(SHOTS / "06-mobile.png"), full_page=True)
        mctx.close()

        check("no console errors during the whole run", len(console_errors) == 0, "; ".join(console_errors[:3]))
        ctx.close()
        browser.close()

    if httpd:
        httpd.shutdown()
    failed = [r for r in RESULTS if not r[1]]
    print("-" * 70)
    print(f"{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
    if failed:
        print("FAILED:")
        for name, _, detail in failed:
            print(" -", name, "|", detail[:200])
        sys.exit(1)


if __name__ == "__main__":
    main()
