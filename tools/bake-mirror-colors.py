"""Bake diffuse colours for the small +X car silhouettes in lab-casters.bin.

Run from the release root after build-shadow-meshes.mjs. Requires numpy,
scipy and Pillow. Does not change the source GLBs or the shadow meshes.
"""
import io
import json
from pathlib import Path
import struct
import zlib

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation


def sample_car(team, bottom, points):
    key = {'redbull': 'npc', 'mclaren': 'user'}.get(team, team)
    raw = zlib.decompress(Path('assets', key + '_car_glb_deflate_b64.bin').read_bytes())
    length, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20+length])
    data = memoryview(raw)[28+length:]

    def read(index):
        attr = doc['accessors'][index]
        view = doc['bufferViews'][attr['bufferView']]
        assert attr['componentType'] == 5126 and not view.get('byteStride')
        offset = view.get('byteOffset', 0) + attr.get('byteOffset', 0)
        return np.frombuffer(data, '<f4', attr['count'] * int(attr['type'][-1]), offset).reshape(attr['count'], -1)

    split = team in ('redbull', 'mclaren', 'mercedes', 'astonmartin', 'ferrari')
    nodes = doc['nodes'] if split else [{'mesh': 0}]
    sign = 1 if key in ('npc', 'user') else -1
    lift = {'npc': .075, 'user': .577}.get(key, .5)
    positions, colors = [], []
    for node in nodes:
        if 'mesh' not in node:
            continue
        for prim in doc['meshes'][node['mesh']]['primitives']:
            mat = doc['materials'][prim['material']]
            if mat.get('alphaMode') == 'BLEND' or 'indices' not in prim:
                continue
            pos = read(prim['attributes']['POSITION']) * node.get('scale', 1)
            if 'rotation' in node:
                pos = Rotation.from_quat(node['rotation']).apply(pos)
            pos = pos + node.get('translation', 0)
            positions.append(pos * [sign, 1, sign] + [0, lift-bottom, 0])
            pbr = mat.get('pbrMetallicRoughness', {})
            rgb = np.ones((len(pos), 3)) * pbr.get('baseColorFactor', [1]*4)[:3]
            if 'baseColorTexture' in pbr:
                image = doc['images'][doc['textures'][pbr['baseColorTexture']['index']]['source']]
                view = doc['bufferViews'][image['bufferView']]
                start = view.get('byteOffset', 0)
                img = Image.open(io.BytesIO(data[start:start+view['byteLength']])).convert('RGB')
                img.thumbnail((512, 512), Image.Resampling.BOX)
                uv = read(prim['attributes']['TEXCOORD_0']).copy()
                if team == 'ferrari':
                    uv[:, 1] = 1 - uv[:, 1]
                u, v = ((uv % 1) * img.size).astype(int).T
                rgb *= np.asarray(img)[v, u] / 255.
            colors.append(rgb)
    tree = cKDTree(np.concatenate(positions))
    distances, indices = tree.query(points, k=4)
    # The simplified mesh keeps original vertices but welds UV seams.
    weights = 1 / (.003 + distances)
    color = np.sum(np.concatenate(colors)[indices] * weights[:, :, None], axis=1) / weights.sum(axis=1)[:, None]
    assert distances[:, 0].max() < .001
    return np.clip(color * 255, 0, 255).astype('u1').tobytes()


casters = zlib.decompress(Path('assets/lab-casters.bin').read_bytes())
output = bytearray()
offset = 0
while offset < len(casters):
    name, bottom = struct.unpack_from('<16sf', casters, offset)
    team = name.rstrip(b'\0').decode()
    offset += 20 + 256 * 128
    for lod in range(2):
        size, count = struct.unpack_from('<II', casters, offset)
        offset += 8
        if lod == 1:
            pos = np.frombuffer(casters, '<i2', 3 * size, offset).reshape(-1, 3)
            output.extend(struct.pack('<16sI', name, size))
            output.extend(sample_car(team, bottom, pos / 8192.))
            print(team, size, flush=True)
        offset = (offset + 6 * size + 2 * count + 3) & ~3
Path('assets/lab-mirror-colors.bin').write_bytes(zlib.compress(output, 9))
