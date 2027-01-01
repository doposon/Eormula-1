"""Capture fixed Silverstone lab frames or compare them to a previous capture."""
import argparse
import base64
from functools import partial
import hashlib
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import os
import shutil
import threading

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

from smoke import ROOT, QuietServer

SCENES = ['noon', 'sunset', 'overcast', 'rain']
LENS = {'bloom': True, 'colorGrade': True, 'vignette': True, 'dither': True, 'sharpen': False}
# Keep the framebuffer at 1280 x 720, independent of the desktop's DPI.
VIEWPORT = {'width': 1566, 'height': 1000}
MEASURE = """async count => {
    const lab = window.graphicsLab;
    const frame = document.querySelector('iframe').contentDocument;
    const canvas = frame.getElementById('glcanvas');
    const gl = canvas.getContext(lab.metrics().webglVersion === 2 ? 'webgl2' : 'webgl');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    const pixel = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const next = () => new Promise(resolve => requestAnimationFrame(resolve));
    const samples = [];
    // Drain setup commands. Measure a fixed frame, including completion, without PNG encoding.
    sync();
    for (let i = 0; i < count; i++) {
        await next();
        const start = performance.now();
        const {submitMs} = lab.renderOnce();
        sync();
        samples.push({frameMs: +(performance.now() - start).toFixed(3), submitMs: +submitMs.toFixed(3)});
    }
    const {metrics, png} = lab.capture();
    const error = gl.getError();
    if (error || gl.isContextLost()) throw Error('WebGL error ' + error);
    const {tick, width, height, calls, triangles, options, hdr, hdrAvailable, samples: msaa, exposure} = metrics;
    return {version: gl.getParameter(gl.VERSION), renderer, png,
            scene: {tick, width, height, calls, triangles, hdr, hdrAvailable, msaa, exposure,
                    bloomLevels: metrics.bloomLevels, options, samples}};
}"""


def compare(path, reference):
    with Image.open(path) as frame, Image.open(reference) as original:
        diff = ImageChops.difference(frame.convert('RGBA'), original.convert('RGBA'))
        channels = diff.split()
        peak = channels[0]
        for channel in channels[1:]:
            peak = ImageChops.lighter(peak, channel)
        return {'differentPixels': frame.width * frame.height - peak.histogram()[0],
                'maxChannelDelta': peak.getextrema()[1]}


def capture(browser, url, args):
    page = browser.new_page(viewport=VIEWPORT, device_scale_factor=1, reduced_motion='no-preference')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda response: errors.append(response.url) if response.status >= 400 else None)
    if args.disable_webgl2:
        page.add_init_script("""const get = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, ...options) {
                return type === 'webgl2' ? null : get.call(this, type, ...options);
            };""")
    if args.disable_float:
        page.add_init_script("""const get = WebGL2RenderingContext.prototype.getExtension;
            WebGL2RenderingContext.prototype.getExtension = function(name) {
                return name === 'EXT_color_buffer_float' ? null : get.call(this, name);
            };""")
    request_hdr = args.hdr or args.disable_float or args.disable_webgl2
    surfaces = {'tyreCarbon': args.p4, 'softSun': args.p4}
    page.goto(f'{url}?hdr={int(request_hdr)}&lens={int(args.p3)}&tyreCarbon={int(args.p4)}&softSun={int(args.p4)}')
    page.wait_for_function('!!window.graphicsLab')
    page.evaluate('async () => { await graphicsLab.ready(); }')
    assert page.locator('#status').inner_text().startswith(f'WebGL {args.expect} '), 'Unexpected lab renderer'
    baseline = json.loads((args.compare / 'metrics.json').read_text()) if args.compare else None
    report = {'chromium': browser.version, 'viewport': VIEWPORT, 'deviceScaleFactor': 1,
              'timing': 'Fixed tick, warm render + 1 pixel readback, excluding PNG and vsync. '
                        'Software WebGL times are not hardware frame rates.', 'scenes': {}}
    mismatch = False
    for name in SCENES:
        page.locator(f'[data-reference="{name}"]').click(timeout=90000)
        result = page.evaluate(MEASURE, args.samples)
        report.update(version=result['version'], renderer=result['renderer'])
        if not report['version'].startswith(f'WebGL {args.expect}.'):
            raise AssertionError(report['version'])
        scene = report['scenes'][name] = result['scene']
        assert scene['hdr'] == args.hdr, (name, scene['hdr'], scene['hdrAvailable'])
        lens = {key: enabled and args.p3 for key, enabled in LENS.items()}
        assert all(scene['options'][key] == enabled for key, enabled in lens.items())
        assert all(scene['options'][key] == enabled for key, enabled in surfaces.items())
        assert scene['bloomLevels'] == (4 if args.p3 and args.hdr else 0)
        if args.disable_float or args.disable_webgl2:
            assert not scene['hdrAvailable']
        assert (scene['width'], scene['height'], scene['tick']) == (1280, 720, 0)
        path = args.output / f'{name}.png'
        path.write_bytes(base64.b64decode(result['png'].split(',')[1]))
        with Image.open(path) as png:
            assert png.size == (1280, 720) and png.convert('L').getextrema()[1] > 100
            scene['rgbaSha256'] = hashlib.sha256(png.convert('RGBA').tobytes()).hexdigest()
        if baseline:
            ref = baseline['scenes'][name]
            for key in ('tick', 'width', 'height'):
                assert scene[key] == ref[key], (name, key, scene[key], ref[key])
            assert {**ref['options'], 'hdr': args.hdr, 'msaa': True, **lens, **surfaces} == scene['options'], name
            extra = int(scene['hdr']) - int(ref.get('hdr', False))
            # One draw per downsample and one per upward step.
            extra += max(0, 2 * scene['bloomLevels'] - 1) - max(0, 2 * ref.get('bloomLevels', 0) - 1)
            for key in ('calls', 'triangles'):
                assert scene[key] == ref[key] + extra, (name, key, scene[key], ref[key])
            scene['difference'] = compare(path, args.compare / path.name)
            same_surfaces = all(ref['options'].get(key, False) == enabled for key, enabled in surfaces.items())
            if not extra and same_surfaces:
                mismatch |= scene['difference']['differentPixels'] != 0
        print(name, report['version'], scene['samples'], scene.get('difference', ''), flush=True)
    assert not errors, errors
    (args.output / 'metrics.json').write_text(json.dumps(report, indent=2) + '\n')
    if mismatch:
        raise AssertionError('Pixel differences detected. See metrics.json.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'test-results/graphics')
    parser.add_argument('--compare', type=Path)
    parser.add_argument('--p3', action='store_true', help='Request the default lens effects. Use with --hdr or a fallback test.')
    parser.add_argument('--p4', action='store_true', help='Enable tyre/carbon materials and softer sunlight. Requires --hdr --p3.')
    parser.add_argument('--expect', choices=['1', '2'], required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--disable-webgl2', action='store_true')
    mode.add_argument('--disable-float', action='store_true', help='Request HDR without float render targets')
    mode.add_argument('--hdr', action='store_true', help='Require HDR output. Default compares LDR to P0.')
    parser.add_argument('--samples', type=int, default=5)
    args = parser.parse_args()
    if args.p4 and not (args.hdr and args.p3):
        parser.error('--p4 requires --hdr --p3')
    if args.samples < 1 or (args.compare and args.compare.resolve() == args.output.resolve()):
        parser.error('Use positive samples and separate input/output folders')
    args.output.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietServer, directory=str(ROOT))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),
                    args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
                capture(browser, f'http://127.0.0.1:{server.server_port}/graphics-lab.html', args)
                browser.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
