"""Save the lobby download and start a race with only that HTML available."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright
from smoke import ROOT, QuietServer, webgl_active


def check(browser, url, destination, offline):
    page = browser.new_page(viewport={'width': 1024, 'height': 600})
    page.set_default_timeout(160000)
    problems = []
    page.on('pageerror', lambda e: problems.append(str(e)))
    page.on('requestfailed', lambda r: problems.append(r.url))
    page.on('console', lambda m: problems.append(m.text) if m.type == 'error' else None)
    if offline:
        # Allow only the HTML itself, even before the browser goes offline.
        address = url + destination.name
        page.on('request', lambda r: problems.append(r.url)
                if r.url.startswith('http') and r.url != address else None)
        page.goto(address, wait_until='commit')
        page.context.set_offline(True)
    else:
        page.route('**/favicon.ico', lambda r: r.fulfill(status=204))
        page.goto(url + 'index.html')
    page.locator('#menuArtwork').wait_for(state='attached')
    page.locator('#story').wait_for(state='detached')
    assert page.locator('#menuArtwork').evaluate('img=>img.naturalWidth>0')
    button = page.locator('#downloadOffline')
    if offline:
        assert button.is_hidden()
        for selector in ['#grandPrixMode', '#grandPrixSilverstoneMode',
                         'button[data-team=redbull]', '#confirmTeamSelection:enabled']:
            page.locator(selector).click()
        for selector in ['#quickLapSkip', '#grandPrixNext']:
            page.locator(selector).wait_for()
            page.locator(selector).evaluate('e=>e.click()')
        rows = page.locator('#grandPrixRaceStandings')
        rows.wait_for()
        assert rows.evaluate('e=>e.children.length') == 22
        assert webgl_active(page)
    else:
        page.locator('#menuChinese').click()
        page.set_viewport_size({'width': 667, 'height': 375})
        with page.expect_download() as download:
            button.click()
        download.value.save_as(destination)
        print('Saved', destination.stat().st_size, 'bytes')
    assert not problems, problems


if __name__ == '__main__':
    with TemporaryDirectory() as folder, sync_playwright() as playwright:
        destination = Path(folder) / 'Formula-Racing-Offline.html'
        for offline in (False, True):
            handler = partial(QuietServer, directory=folder if offline else ROOT)
            with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
                Thread(target=server.serve_forever, daemon=True).start()
                browser = playwright.chromium.launch(
                    executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),
                    args=['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
                try:
                    check(browser, f'http://127.0.0.1:{server.server_port}/', destination, offline)
                finally:
                    browser.close()
                    server.shutdown()
        print('PASS offline Silverstone grid')
