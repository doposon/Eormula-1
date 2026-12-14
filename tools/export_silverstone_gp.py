"""Bundle the dedicated Silverstone build as a standalone, file:// compatible HTML."""
import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def export(output):
    html = (ROOT / 'silverstone-race.html').read_text()
    head, tail = re.split(r'<script type="module" src="./silverstone-race\.mjs[^"]*"></script>', html)
    game = (ROOT / 'silverstone-race.mjs').read_text()
    paths = json.loads(re.search(r'const paths = (\[.*\]);', game)[1])
    sizes = json.loads(re.search(r'if\(blob.size!==({.*?})\[path\]', game)[1])
    module = (ROOT / 'src/silverstone-gp.mjs').read_text().replace('export function ', 'function ')
    geometry = (ROOT / 'assets/silverstone-gp.json').read_text()
    body = game[game.index("(()=>{\n'use strict';"):game.rindex('status.remove();')]
    assert 'import.meta' not in body and '</script>' not in body.lower()
    with output.open('w', encoding='utf-8') as f:
        f.write(head + "<script>\n(()=>{\n'use strict';\n" + module)
        f.write('const trackGeometry = ' + geometry.strip() + ';\n')
        f.write('const circuit = makeSilverstoneCircuit(trackGeometry);\n')
        f.write('const assets = Object.create(null);\n')
        for path in paths:
            data = (ROOT / path).read_bytes()
            if len(data) != sizes[path]:
                raise ValueError(f'Unexpected size for {path}')
            f.write('assets[' + json.dumps(path) + '] = "')
            f.write(base64.b64encode(data).decode('ascii'))
            f.write('";\n')
        f.write(body + '\n})();\n</script>' + tail)
    print(f'{output}: {len(paths)} embedded assets, {output.stat().st_size:,} bytes')


if __name__ == '__main__':
    export(Path(sys.argv[1] if len(sys.argv) > 1 else 'Formula-Racing-Silverstone-GP22.html'))
