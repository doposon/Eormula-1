"""Rebuild GP geometry from the Silverstone 2024 GLB. Requires numpy and scipy.

Run from the repository with python tools/silverstone_geometry.py.
The renderer maps GLB (x,y,z) to world (x,-z,y). The marks and the road
are separate connected components of asphalt.001. Never use the pitlane.
"""
import json
import struct
import zlib
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.optimize import brentq
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, shortest_path
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
# The existing timing plane, as marked on the GP reference map.
GATE = np.array([-359.10570386064, 199.31944334999])
FORWARD = np.array([np.cos(2.19 + np.pi), np.sin(2.19 + np.pi)])
BASIS = np.column_stack((FORWARD, [-FORWARD[1], FORWARD[0]]))


def read_track():
    data = zlib.decompress((ROOT / 'assets/silverstone_source_glb_b64.bin').read_bytes())
    end = 20 + struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:end])

    def accessor(index):
        a = doc['accessors'][index]
        v = doc['bufferViews'][a['bufferView']]
        n = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[a['type']]
        dtype = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]
        assert 'byteStride' not in v
        offset = end + 8 + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(data, dtype, n*a['count'], offset).reshape(-1, n)

    road, = [p for m in doc['meshes'] for p in m['primitives']
             if doc['materials'][p['material']]['name'] == 'asphalt.001']
    vertices = accessor(road['attributes']['POSITION']).astype(float)
    uv = accessor(road['attributes']['TEXCOORD_0'])
    return vertices, uv, accessor(road['indices']).reshape(-1, 3)


def grid_nodes(xz, heights, labels):
    local = (xz - GATE) @ BASIS
    boxes = []
    for label in np.unique(labels):
        indexes = np.flatnonzero(labels == label)
        p = local[indexes]
        if not (-250 < p[:, 0].min() < -39 and abs(p[:, 1].mean()) < 9):
            continue
        if abs(np.ptp(p[:, 0]) - 3.31) > .08:
            continue
        # Use the two ends of the parallel paint strokes. The number printed
        # next to the front line would bias a simple bounding-box centroid.
        ends = []
        for limit in [min(p[:, 0]), max(p[:, 0])]:
            side = p[abs(p[:, 0]-limit) < .05]
            assert abs(np.ptp(side[:, 1]) - 1.817) < .015
            ends.append((side.min(0)+side.max(0)) / 2)
        center = np.mean(ends, axis=0)
        x, z = center @ BASIS.T + GATE
        dx, dz = BASIS @ (ends[1] - ends[0])
        angle = np.arctan2(dz, dx)
        # glTF node with no mesh, local +X along the car. Game Y is up.
        node = dict(translation=[round(x, 5), round(-float(heights[indexes].mean()), 5), round(z, 5)],
                    rotation=[0, round(-np.sin(angle/2), 8), 0, round(np.cos(angle/2), 8)])
        boxes.append((center[0], node))
    boxes.sort(reverse=True)
    assert len(boxes) >= 22
    assert np.allclose(np.diff([row[0] for row in boxes[:22]]), -8, atol=.3)
    return [dict(name=f'GRID_{i:03d}', **node) for i, (_, node) in enumerate(boxes[:22])]


def centerline(xz, faces, uv, labels, vertices, inverse):
    edges = faces[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    main = labels == np.bincount(labels).argmax()
    edges = edges[main[edges].all(1)]
    # Two atlas panels are used on the GP asphalt. Trace longitudinal edges
    # along each panel's centre seam, excluding cross-track triangles.
    u = uv[edges, 0]
    span = np.linalg.norm(xz[edges[:, 0]] - xz[edges[:, 1]], axis=1)
    middle = np.minimum(abs(u[:, 0]-.168), abs(u[:, 0]-.505)) < .003
    edges = inverse[edges[middle & (np.ptp(u, axis=1)<.002) & (span>.05) & (span<18)]]
    graph = coo_matrix((np.ones(len(edges)), edges.T), shape=(len(vertices),)*2)
    graph = (graph+graph.T).tocsr()
    graph.data[:] = 1
    # Sparse seam endpoints in race order. Select the full GP layout at
    # each junction, excluding the National and International shortcuts.
    seams = [
        (-378.915,232.409, 8.605,-.414), (8.934,-.499, 176.748,-123.372),
        (176.993,-123.579, 339.476,-87.959), (339.559,-88.231, -329.199,-630.924),
        (-329.061,-631.223, -44.703,-832.197), (-43.838,-832.310, 76.122,-846.991),
        (77.535,-847.147, 408.392,-637.950), (408.460,-637.599, 395.006,128.727),
        (392.756,130.951, -214.789,679.032), (-215.065,678.720, -379.283,232.917)
    ]
    error, ends = cKDTree(vertices).query(np.array(seams).reshape(-1, 2))
    assert error.max() < .002
    samples = []
    for start, finish in ends.reshape(-1, 2):
        _, prev = shortest_path(graph, indices=start, return_predecessors=True)
        indexes = [finish]
        while indexes[-1] != start:
            assert prev[indexes[-1]] >= 0
            indexes.append(prev[indexes[-1]])
        samples.extend(vertices[indexes[::-1]])
    samples = np.array(samples + samples[:1])
    steps = np.linalg.norm(np.diff(samples, axis=0), axis=1)
    assert 0 < steps.min() and steps.max() < 3.6
    arc = np.r_[0, steps.cumsum()]
    spline = CubicSpline(arc, samples, bc_type='periodic')
    start = brentq(lambda s: (spline(s)-GATE) @ FORWARD, 0, 80)
    raw = spline(start + np.linspace(0, arc[-1], round(arc[-1]), endpoint=False))
    smooth = gaussian_filter1d(raw, 3, axis=0, mode='wrap')
    assert np.linalg.norm(raw-smooth, axis=1).max() < .31
    smooth = np.vstack([smooth, smooth[0]])
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(smooth, axis=0), axis=1))]
    spline = CubicSpline(arc, smooth, bc_type='periodic')
    zero = brentq(lambda s: (spline(s)-GATE) @ FORWARD, -1, 1)
    return spline(zero + np.linspace(0, arc[-1], round(arc[-1]), endpoint=False)).round(4)


def verify(road, grid, triangles):
    # Check containment using the actual asphalt triangles, including joins.
    a, b, c = triangles.transpose(1, 0, 2)
    def cross(u, v):
        return u[..., 0]*v[..., 1]-u[..., 1]*v[..., 0]
    u, v = b-a, c-a
    det = cross(u, v)
    ok = abs(det) > 1e-7
    tree = cKDTree(triangles[ok].mean(1))
    a, u, v, det = [x[ok] for x in (a, u, v, det)]

    def check(points):
        for begin in range(0, len(points), 1000):
            batch = points[begin:begin+1000]
            indices = tree.query(batch, k=180)[1]
            w = batch[:, None] - a[indices]
            s = cross(w, v[indices])/det[indices]
            t = cross(u[indices], w)/det[indices]
            covered = ((s>=-1e-6) & (t>=-1e-6) & (s+t<=1.000001)).any(1)
            assert covered.all(), batch[~covered][:5]
    check(np.array([node['translation'][::2] for node in grid]))
    tangent = np.roll(road, -1, axis=0)-np.roll(road, 1, axis=0)
    normal = tangent[:, ::-1]*[-1, 1]/np.linalg.norm(tangent, axis=1)[:, None]
    for lane in (0, -1.2, 1.2, -3, 3, -4.5, 4.5):
        check(road+lane*normal)
    raster = zlib.decompress((ROOT/'assets/silverstone_ground_b64.bin').read_bytes())
    distance = np.frombuffer(raster, dtype='u1', offset=419*591*2).reshape(591,419)
    road_distance = map_coordinates(distance.astype(float), ((road+[1030,1480])[:,::-1]/5).T, order=1)*.1
    assert road_distance.max() < 4.8
    steps = np.linalg.norm(road-np.roll(road, 1, axis=0), axis=1)
    assert np.allclose(steps, 1, atol=.003)
    along = (road-GATE) @ FORWARD
    across = (road-GATE) @ BASIS[:, 1]
    assert sum((along>=0) & (np.roll(along, 1)<0) & (abs(across)<10)) == 1
    assert abs(along[0]) < .001 and along[1] > .99
    print(f'{len(grid)} grid nodes, {len(road)} samples, {steps.sum():.2f} m, '
          f'max terrain distance {road_distance.max():.2f} m. Asphalt checks passed.')


if __name__ == '__main__':
    xyz, uv, faces = read_track()
    xz = xyz[:, :2]
    vertices, inverse = np.unique(xz.round(3), axis=0, return_inverse=True)
    inverse = inverse.flatten()
    f = inverse[faces]
    graph = coo_matrix((np.ones(f.size), (f.ravel(), np.roll(f, 1, axis=1).ravel())),
                       shape=(len(vertices),)*2)
    labels = connected_components(graph, directed=False)[1][inverse]
    grid = grid_nodes(xz, xyz[:, 2], labels)
    road = centerline(xz, faces, uv, labels, vertices, inverse)
    asphalt = labels[faces[:, 0]] == np.bincount(labels).argmax()
    verify(road, grid, xz[faces[asphalt]])
    with (ROOT/'assets/silverstone-gp.json').open('w') as output:
        json.dump(dict(nodes=grid, center=road.tolist()), output, separators=(',', ':'))
        output.write('\n')
