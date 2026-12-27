"""Run with Python Playwright and Chromium. No device, network or live wallet."""
import argparse
import mimetypes
from zipfile import ZipFile

from playwright.sync_api import sync_playwright


ORIGIN = "https://appassets.androidplatform.net/"
CSP = (
    "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; "
    "font-src 'self'; img-src 'self' data: blob:; media-src blob:; "
    "manifest-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'"
)


def check_paths(apk):
    # Python's ZipInfo.filename normalizes backslashes on Windows, masking
    # missing AssetManager entries. Inspect the original central directory.
    names = [entry.orig_filename for entry in apk.infolist()]
    invalid = [name for name in names if "\\" in name]
    if invalid:
        raise ValueError(f"{len(invalid)} non-portable APK paths, first: {invalid[0]!r}")
    if len(set(names)) != len(names):
        raise ValueError("Duplicate APK entry")
    if "assets/alya/icon-192-lite.webp" not in names or "assets/index.html" not in names:
        raise ValueError("Missing startup resources")


def test_startup(browser, apk, mode):
    def serve(route):
        url = route.request.url
        if not url.startswith(ORIGIN):
            return route.abort()
        path = "assets/" + url[len(ORIGIN):].split("?")[0]
        if path not in apk.namelist() or (mode == "missing-js" and path.endswith(".js")):
            return route.abort()
        mime = "text/javascript" if path.endswith(".js") else mimetypes.guess_type(path)[0]
        route.fulfill(body=apk.read(path), content_type=mime, headers={"Content-Security-Policy": CSP})

    page = browser.new_page(viewport={"width": 360, "height": 736}, is_mobile=True, has_touch=True)
    page.route("**/*", serve)
    page.add_init_script("window.AlyaAndroid = {clearRecipient(){}, capability(){return 'missing'}}")
    if mode == "legacy":
        page.add_init_script("delete Object.hasOwn; delete String.prototype.replaceAll; delete Crypto.prototype.randomUUID")
    if mode == "render-error":
        page.add_init_script("Date.prototype.toLocaleDateString = () => { throw new Error('test') }")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        page.goto(ORIGIN + "index.html", wait_until="networkidle")
        if mode == "missing-js":
            page.get_by_text("ลองอีกครั้ง", exact=True).wait_for(timeout=8000)
        elif mode == "render-error":
            assert page.get_by_role("button", name="เปิดหน้าแรกอีกครั้ง").is_visible()
        else:
            assert not errors, errors
            assert page.locator("main.page-home").is_visible(), "Blank or incomplete home screen"
            page.get_by_role("button", name="ตั้งค่า", exact=True).first.click(timeout=3000)
            page.locator(".wallet-preferences").wait_for(timeout=3000)
        print("PASS", mode)
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk")
    args = parser.parse_args()
    with ZipFile(args.apk) as package, sync_playwright() as playwright:
        check_paths(package)
        chromium = playwright.chromium.launch(headless=True)
        try:
            for scenario in ("normal", "legacy", "missing-js", "render-error"):
                test_startup(chromium, package, scenario)
        finally:
            chromium.close()
