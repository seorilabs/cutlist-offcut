"""Check the real React Native Web workshop flow against a running Expo server."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def run(url: str, screenshots: Path | None, dark: bool):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        context = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
            color_scheme="dark" if dark else "light",
        )
        page = context.new_page()
        failures = []
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.goto(url + "/?lang=en", wait_until="domcontentloaded")
        control = page.get_by_test_id
        button = lambda name: page.get_by_role("button", name=name, exact=True)
        expect(control("new-project")).to_be_visible(timeout=45_000)

        def capture(name):
            if screenshots:
                page.screenshot(path=screenshots / f"{name}.png")

        control("tab-offcuts").click()
        control("new-offcut").click()
        control("offcut-location").fill("Rack A-2")
        control("stock-length").fill("680")
        control("stock-width").fill("300")
        control("save-offcut").click()
        expect(page.get_by_text("Rack A-2", exact=True)).to_be_visible()
        capture("offcut-stock")

        control("tab-projects").click()
        control("new-project").click()
        control("project-name").fill("Foyer shelf")
        control("calculate").click()
        expect(page.get_by_text("Check the highlighted input.", exact=False)).to_be_visible()
        control("part-name-0").fill("Shelf")
        control("part-length-0").fill("700")
        control("part-width-0").fill("250")
        button("in").click()
        expect(control("part-length-0")).to_have_value("27.55905512")
        button("mm").click()
        expect(control("part-length-0")).to_have_value("700")
        button("Back").click()
        expect(page.get_by_text("Foyer shelf", exact=True)).to_be_visible()
        page.reload(wait_until="domcontentloaded")
        button("Open").click(timeout=45_000)
        expect(control("part-length-0")).to_have_value("700")
        expect(control("part-width-0")).to_have_value("250")
        control("calculate").click()
        expect(page.get_by_text("1", exact=True).first).to_be_visible()
        capture("cut-plan")

        context.set_offline(True)
        control("compare").click()
        control("resize-minimum").fill("685")
        control("find-alternative").click()
        expect(page.get_by_text("No option in this range", exact=False)).to_be_visible()
        control("resize-minimum").fill("670")
        control("find-alternative").click()
        expect(control("apply-alternative")).to_be_visible()
        expect(page.get_by_text("680 mm", exact=True)).to_be_visible()
        expect(page.get_by_text("Rack A-2", exact=True)).to_be_visible()
        capture("size-comparison")
        button("Back").click()
        expect(control("compare")).to_be_visible()
        control("compare").click()
        control("resize-minimum").fill("670")
        control("find-alternative").click()
        control("apply-alternative").click()
        expect(page.get_by_text("Offcuts used: 1", exact=True)).to_be_visible()
        capture("reused-offcut")
        control("finish").click()
        button("Keep offcut · 680 × 47 mm").click()
        page.get_by_role("textbox", name="Storage location", exact=True).fill("Rack A-3")
        control("commit-completion").click()
        expect(page.get_by_text("Cuts complete", exact=True)).to_be_visible()
        button("Back").click()
        control("tab-offcuts").click()
        expect(page.get_by_text("Rack A-3", exact=True)).to_be_visible()
        expect(page.get_by_text("Rack A-2", exact=True)).to_have_count(0)

        context.set_offline(False)
        page.reload(wait_until="domcontentloaded")
        control("tab-offcuts").click(timeout=45_000)
        expect(page.get_by_text("Rack A-3", exact=True)).to_be_visible()
        control("tab-settings").click()
        with page.expect_download() as backup:
            control("backup").click()
        assert "Rack A-3" in json.dumps(json.loads(backup.value.path().read_text()))
        button("Delete all local data").click()
        button("Back").click()
        control("tab-offcuts").click()
        expect(page.get_by_text("Rack A-3", exact=True)).to_be_visible()
        control("tab-settings").click()
        button("Delete all local data").click()
        button("Confirm deletion").click()
        control("tab-offcuts").click()
        expect(page.get_by_text("Add the size and location", exact=False)).to_be_visible()

        errors = [failure for failure in failures if "WebSocket" not in failure]
        assert not errors, errors
        context.close()
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8771")
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--dark", action="store_true")
    options = parser.parse_args()
    if options.screenshots:
        options.screenshots.mkdir(parents=True, exist_ok=True)
    run(options.url.rstrip("/"), options.screenshots, options.dark)
    print("Workshop web journey passed.")
