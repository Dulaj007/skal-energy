"""Builds every mesh of the website with Blender and exports one GLB without textures.

blender -b -P models.py -- <work folder> <out.glb>

One unit is five centimetres. The coordinates in this file are those of the website
(y points up); mesh() turns them into Blender's.
"""

import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

work, target = [Path(a) for a in sys.argv[sys.argv.index("--") + 1 :]]
MM = 1 / 50
TAU = math.tau
GOLDEN = math.pi * (3 - math.sqrt(5))
rng = np.random.default_rng(8)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene.collection


def mesh(name, points, faces, uvs, smooth=True):
    """uvs: one pair per vertex, v counted from the top of the picture."""
    points = np.asarray(points, float)
    data = bpy.data.meshes.new(name)
    data.from_pydata([(x, -z, y) for x, y, z in points], [], [tuple(int(i) for i in f) for f in faces])
    layer = data.uv_layers.new(name="UVMap")
    for loop in data.loops:
        u, v = uvs[loop.vertex_index]
        layer.data[loop.index].uv = (u, 1 - v)
    data.validate()
    for polygon in data.polygons:
        polygon.use_smooth = smooth
    thing = bpy.data.objects.new(name, data)
    scene.objects.link(thing)
    return thing


def grid(name, points, u=(0, 1), v=(0, 1), flip=False):
    """A sheet of quads from an array (rows, columns, 3); row 0 is the top."""
    rows, cols, _ = points.shape
    uu, vv = np.meshgrid(np.linspace(*u, cols), np.linspace(*v, rows))
    i = np.arange(rows * cols).reshape(rows, cols)
    a, b, c, d = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]
    faces = np.stack([a, b, c, d] if not flip else [a, d, c, b], -1).reshape(-1, 4)
    return mesh(name, points.reshape(-1, 3), faces, np.stack([uu, vv], -1).reshape(-1, 2))


def join(name, things):
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    if len(things) > 1:
        bpy.ops.object.join()
    things[0].name = things[0].data.name = name
    return things[0]


def weld(thing, distance=1e-5):
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.select_all(action="DESELECT")
    thing.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=distance)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")


# ---------------------------------------------------------------- the can


def rounded(points, steps=5):
    """Replaces the corners (x, y, radius) of a line by arcs."""
    out = []
    for i, (x, y, r) in enumerate(points):
        if not r or i in (0, len(points) - 1):
            out.append((x, y))
            continue
        here = np.array([x, y])
        a, b = (np.array(points[i + s][:2]) - here for s in (-1, 1))
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        half = math.acos(np.clip(a @ b, -1, 1)) / 2
        cut = min(r / math.tan(half), la * 0.49, lb * 0.49)
        p, q = here + a * cut, here + b * cut
        for k in range(steps + 1):
            t = k / steps
            out.append(tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * here + t * t * q))
    return np.array(out)


def lathe(name, profile, around=128, uv=None):
    """Turns a profile (radius, height) from bottom to top around the axis; u starts at the back."""
    angle = np.linspace(0, TAU, around + 1)
    prof = profile[::-1] * MM
    pts = np.stack([np.outer(prof[:, 0], -np.sin(angle)), np.repeat(prof[:, 1:], around + 1, 1), np.outer(prof[:, 0], -np.cos(angle))], -1)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    v = length / length[-1] if uv is None else uv(prof / MM)
    rows, cols = len(prof), around + 1
    uu, vv = np.meshgrid(np.linspace(0, 1, cols), v)
    i = np.arange(rows * cols).reshape(rows, cols)
    faces = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    return mesh(name, pts.reshape(-1, 3), faces, np.stack([uu, vv], -1).reshape(-1, 2))


FOOT, NECK = (24.3, 1.9), (23.5, 127.6)
# The printed part. A few extra rings on the straight wall let the skin start to peel.
wall = rounded([(*FOOT, 0), (26.5, 9.5, 5), (26.5, 114.5, 14), (23.7, 125.2, 5), (*NECK, 0)], 9)
lathe("can.body", wall)
# The website cuts the wall into a strip and needs to know its shape: radius, height, v.
rings = wall[::-1] * MM
reach = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rings, axis=0), axis=1))])
(work / "wall.json").write_text(json.dumps([{"r": round(r, 5), "y": round(y, 5), "v": round(v, 5)} for (r, y), v in zip(rings.tolist(), (reach / reach[-1]).tolist())]))
lathe("can.base", rounded([(0.01, 9.5, 0), (13, 8.2, 8), (20.2, 2.4, 3), (21.6, 0, 0.8), (23.2, 0, 1.4), (*FOOT, 0)], 5), 96)
rim = [(*NECK, 0), (23.7, 128.6, 0.4), (25.4, 129.3, 0.8), (25.8, 131.4, 1.2), (25.3, 133.4, 1.1), (24.0, 133.7, 0.6), (23.3, 132.6, 1.2), (22.3, 127.4, 1.1), (21.0, 127.1, 0.7), (20.4, 129.6, 0.9), (19.3, 130.0, 0)]
lathe("can.rim", rounded(rim, 5), 128)

PANEL = 130.0
CUT = 21.0  # half the side of the lid picture, mm


def plate(name, outlines, z, thick=0.0, bevel=0.0, segments=3):
    """A flat piece with holes, in mm, seen from above with the mouth at -y."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.fill_mode = "2D", "BOTH"
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = thick, bevel, segments
    for outline in outlines:
        spline = curve.splines.new("POLY")
        spline.points.add(len(outline) - 1)
        for point, (x, y) in zip(spline.points, outline):
            point.co = (x, y, 0, 1)
        spline.use_cyclic_u = True
    thing = bpy.data.objects.new(name, curve)
    scene.objects.link(thing)
    data = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(thing)
    points = np.array([v.co for v in data.vertices])
    flat = not thick and not bevel
    if flat:
        data.flip_normals() if data.polygons[0].normal.z < 0 else None
    # Blender has already given the shape coordinates along its outline. The website reads the first set only.
    while data.uv_layers:
        data.uv_layers.remove(data.uv_layers[0])
    layer = data.uv_layers.new(name="UVMap")
    for loop in data.loops:
        x, y, _ = points[loop.vertex_index]
        layer.data[loop.index].uv = (0.5 + x / CUT / 2, 0.5 + y / CUT / 2)
    for vertex, (x, y, h) in zip(data.vertices, points):
        vertex.co = (x * MM, y * MM, (h + z) * MM)
    for polygon in data.polygons:
        polygon.use_smooth = True
    result = bpy.data.objects.new(name, data)
    scene.objects.link(result)
    return result


def oval(cx, cy, rx, ry, n=2.4, count=72, turn=1):
    t = np.arange(count) / count * TAU * turn
    c, s = np.cos(t), np.sin(t)
    return np.stack([cx + rx * np.sign(c) * np.abs(c) ** (2 / n), cy + ry * np.sign(s) * np.abs(s) ** (2 / n)], -1)


mouth = oval(0, -9.2, 7.9, 6.3)
plate("can.panel", [oval(0, 0, 19.3, 19.3, 2, 128), mouth], PANEL)
plate("can.mouth", [mouth * [0.992, 1] - [0, 0.0]], PANEL - 0.05)

# The tab: a ring for the finger, a stiff nose over the mouth and a tongue with the rivet.
half = [(0, 18.6), (4.6, 18.2), (7.1, 16.0), (7.9, 12.4), (7.7, 7.0), (7.2, 1.6), (6.9, -2.4), (5.6, -5.4), (2.9, -6.6), (0, -6.9)]


def curve_through(points, count=96):
    p = np.array(points)
    n = len(p)
    out = []
    for k in range(count):
        t = k / count * n
        i, f = int(t), t - int(t)
        a, b, c, d = (p[(i + s) % n] for s in (-1, 0, 1, 2))
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3))
    return np.array(out)


outline = curve_through(half + [(-x, y) for x, y in half[1:-1]][::-1])
finger = oval(0, 11.0, 4.9, 4.9, 2.5, 56, -1)
slot = oval(0, 0.2, 5.0, 3.5, 2.6, 48, -1)
frame = plate("tab.frame", [outline * 0.93 + [0, 0.35], finger, slot], PANEL + 1.55, 0.22, 0.62, 4)
tongue = plate("tab.tongue", [oval(0, -0.3, 4.1, 3.6, 2.6, 40)], PANEL + 0.95, 0.1, 0.2, 2)
bridge = plate("tab.bridge", [np.array([(-2.6, -3.0), (2.6, -3.0), (2.6, -5.0), (-2.6, -5.0)], float)], PANEL + 1.15, 0.1, 0.2, 2)
rivet = lathe("tab.rivet", rounded([(2.5, PANEL + 0.2, 0), (2.4, PANEL + 1.6, 0.6), (1.6, PANEL + 2.0, 0.5), (0.02, PANEL + 1.85, 0)], 4), 40)
join("can.tab", [frame, tongue, bridge, rivet])


# ---------------------------------------------------------------- fruits


def whole(name):
    return np.load(work / "wholes" / f"{name}.npz")["points"]


def thinner(points, rows, cols):
    r = np.round(np.linspace(0, points.shape[0] - 1, rows + 1)).astype(int)
    c = np.round(np.linspace(0, points.shape[1] - 1, cols + 1)).astype(int)
    return points[r][:, c]


for name in ("blood-orange", "lime", "passion-fruit"):
    p = whole(name)
    weld_me = grid(f"{name}.whole", p)
    # A half lies with its cut face up: the lower part of the skin plus a lid.
    middle = p.shape[0] // 2
    low = p[middle:].copy()
    level = low[0, :, 1].mean()
    low[..., 1] -= level
    low[0, :, 1] = 0
    grid(f"{name}.half", low, v=(middle / (p.shape[0] - 1), 1))
    ring = low[0]
    rows = 46 if name == "passion-fruit" else 3
    k = np.linspace(1, 0.0001, rows)[:, None, None]
    face = ring[None] * k
    size = np.linalg.norm(ring[:, [0, 2]], axis=1)
    angle = np.arctan2(-ring[:, 2], ring[:, 0])
    uv = np.stack([0.5 + 0.5 * np.cos(angle) * k[..., 0], 0.5 - 0.5 * np.sin(angle) * k[..., 0]], -1)
    if name == "passion-fruit":
        relief = np.load(work / "faces" / "passion-fruit-height.npy")
        n = relief.shape[0]
        ij = np.clip((uv * n).astype(int), 0, n - 1)
        face[..., 1] += relief[ij[..., 1], ij[..., 0]] * 1.25
    i = np.arange(rows * len(ring)).reshape(rows, len(ring))
    quads = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    mesh(f"{name}.face", face.reshape(-1, 3), quads, uv.reshape(-1, 2))

berry = whole("blueberry")
grid("blueberry.whole", berry)
grid("blueberry.small", thinner(berry, 20, 25))

pine = whole("pineapple")
grid("pineapple.whole", pine)


def leaf_grid(length, width, rows, cols, start, turn, cup, shape):
    """Points of a leaf that starts at the origin, grows along +y and bends towards +z."""
    t = np.linspace(0, 1, rows + 1)
    bend = np.radians(start + (turn - start) * t**1.15)
    step = length / rows
    y = np.concatenate([[0], np.cumsum(np.cos(bend[:-1]) * step)])
    z = np.concatenate([[0], np.cumsum(np.sin(bend[:-1]) * step)])
    s = np.linspace(-1, 1, cols + 1)
    w = width * shape(t)[:, None]
    normal = np.stack([np.zeros_like(t), -np.sin(bend), np.cos(bend)], -1)
    lift = cup * (s**2)[None] * w
    pts = np.stack([s[None] * w, np.repeat(y[:, None], cols + 1, 1), np.repeat(z[:, None], cols + 1, 1)], -1) - normal[:, None] * lift[..., None]
    return pts[::-1]  # the tip is the first row


def place(points, origin, up, out):
    up = up / np.linalg.norm(up)
    out = out - up * (out @ up)
    out /= np.linalg.norm(out)
    side = np.cross(up, out)
    return origin + points[..., :1] * side + points[..., 1:2] * up + points[..., 2:] * out


COLUMN = {"citrus": 0, "berry": 1, "crown": 2, "scale": 3}


def strip(name, kind, points):
    c = COLUMN[kind]
    return grid(name, points, u=(c / 4 + 0.004, (c + 1) / 4 - 0.004), v=(0.004, 0.996))


UP = np.array([0.0, 1.0, 0.0])


def crown(count, radius, base, prefix, size=1.0, spread=1.0):
    leaves = []
    for k in range(count):
        f = k / (count - 1)  # 0 in the middle, 1 outside
        a = k * GOLDEN + rng.normal() * 0.12
        out = np.array([math.cos(a), 0, math.sin(a)])
        length = size * (0.78 + 0.62 * math.sin(math.pi * min(f * 1.25, 1)) - 0.42 * f**3) * rng.uniform(0.9, 1.1)
        pts = leaf_grid(length, size * (0.07 + 0.045 * f), 11, 4, 4 + 30 * f * spread, (22 + 82 * f**1.3) * spread + rng.normal() * 6, -0.55, lambda t: (1 - t**1.7) ** 0.9 * (0.8 + 0.5 * np.sin(np.pi * np.minimum(t * 1.6, 1)) * 0.6))
        origin = out * radius * f**0.75 + UP * (base - 0.05 * f)
        leaves.append(strip(f"{prefix}{k}", "crown", place(pts, origin, UP, out)))
    return leaves


top = pine[0, 0, 1]
join("pineapple.crown", crown(46, 0.22, top - 0.05, "pc"))
# The same crown for the can: it stands on the lid and hides the tab.
join("can.crown", crown(38, 0.27, 0.0, "cc", 0.86, 0.62))

face_n = 13 * 12
angle = np.linspace(0, TAU, face_n + 1)
outline = 0.955 + 0.035 * np.abs(np.cos(angle * 13 / 2)) ** 0.6
thick = 0.24
levels = [(1.0 - 0.015, thick / 2), (1.0, thick / 2 - 0.02), (1.012, 0), (1.0, -thick / 2 + 0.02), (1.0 - 0.015, -thick / 2)]
side = np.stack([np.stack([outline * s * np.cos(angle), np.full_like(angle, h), -outline * s * np.sin(angle)], -1) for s, h in levels])
grid("pineapple.slice", side, u=(0, 4), v=(0.2, 0.45))
faces = []
for sign in (1, -1):
    k = np.array([1, 0.6, 0.0001])[:, None]
    ring = side[0 if sign > 0 else -1]
    pts = np.stack([ring[None, :, 0] * k, np.full((3, face_n + 1), sign * thick / 2), ring[None, :, 2] * k], -1)
    uv = np.stack([0.5 + pts[..., 0] / 2 / 0.985, 0.5 + sign * pts[..., 2] / 2 / 0.985], -1)
    i = np.arange(3 * (face_n + 1)).reshape(3, -1)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    faces.append(mesh(f"pf{sign}", pts.reshape(-1, 3), q if sign > 0 else q[:, ::-1], uv.reshape(-1, 2)))
join("pineapple.sliceface", faces)

dragon = whole("dragon-fruit")


def scales(where):
    """Leaves that grow out of the skin along a spiral; more and longer ones at the top."""
    out = []
    count = 34
    for k in range(count):
        f = (k + 0.5) / count
        y = 1 - 1.86 * f**0.92
        a = k * GOLDEN + 0.4
        s = math.sqrt(max(1 - y * y, 0))
        d = np.array([math.cos(a) * s, y, math.sin(a) * s])
        if not where(d):
            continue
        origin = d * [0.915, 0.915 * 1.28, 0.915] * 0.985
        normal = d / [1, 1.28, 1]
        normal /= np.linalg.norm(normal)
        up = UP - normal * (UP @ normal)
        up = up if np.linalg.norm(up) > 0.05 else np.array([d[0], 0.4, d[2]])
        near_top = max(0, 1 - f * 4)
        length = (0.46 + 0.34 * near_top) * rng.uniform(0.85, 1.12)
        pts = leaf_grid(length, 0.2 * (1 - 0.35 * near_top), 10, 6, 12, 74 - 34 * near_top + rng.normal() * 12, -0.22, lambda t: (1 - t**1.5) ** 0.85 * (0.75 + 0.35 * np.sin(np.pi * np.minimum(t * 1.5, 1))))
        out.append(strip(f"ds{k}", "scale", place(pts, origin, up, normal)))
    return out


grid("dragon-fruit.whole", dragon)
join("dragon-fruit.scales", scales(lambda d: True))

# Half a dragon fruit: cut along the stem, the face looks at +z.
cols = dragon.shape[1] - 1
back = dragon[:, : cols // 2 + 1].copy()
back[:, 0, 2] = back[:, -1, 2] = 0
grid("dragon-fruit.half", back, u=(0, 0.5))
join("dragon-fruit.halfscales", scales(lambda d: d[2] < 0.12))
edge = np.concatenate([back[:, 0], back[::-1, -1][1:]])
rx, ry = np.abs(edge[:, 0]).max(), np.abs(edge[:, 1]).max()
k = np.array([1, 0.5, 0.0001])[:, None]
pts = np.stack([edge[None, :, 0] * k, edge[None, :, 1] * k, np.zeros((3, len(edge)))], -1)
t = np.arctan2(edge[:, 1] / ry, edge[:, 0] / rx)
uv = np.stack([0.5 + 0.497 * np.cos(t) * k, 0.5 - 0.497 * np.sin(t) * k], -1)
i = np.arange(3 * len(edge)).reshape(3, -1)
mesh("dragon-fruit.face", pts.reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4), uv.reshape(-1, 2))

for kind, bend in (("citrus", 34), ("berry", 24)):
    pts = leaf_grid(1.0, 0.27 if kind == "citrus" else 0.25, 12, 6, 6, bend, 0.32, lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** 0.8) ** 0.75 * 0.985 + 0.015)
    strip(f"leaf.{kind}", kind, pts)


# ---------------------------------------------------------------- letters of the wall

plan = json.loads((work / "words" / "plan.json").read_text())
for name, word in plan.items():
    font = bpy.data.fonts.load(str(work / "words" / f"{name}.ttf"))
    for number, (letter, at) in enumerate(zip(word["word"], word["at"])):
        curve = bpy.data.curves.new("letter", "FONT")
        curve.font, curve.body, curve.size = font, letter, word["size"]
        curve.resolution_u, curve.extrude, curve.bevel_depth, curve.bevel_resolution = 5, 0.12, 0.024, 3
        curve.offset = -0.012
        thing = bpy.data.objects.new("letter", curve)
        scene.objects.link(thing)
        data = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(thing)
        # Blender's text lies on the floor; the website wants it upright, centred on the word.
        for vertex in data.vertices:
            x, y, z = vertex.co
            vertex.co = (x + at - word["width"] / 2, -z, y - 0.5)
        # Nobody sees the back of a letter that sticks in a wall.
        for polygon in data.polygons:
            polygon.use_smooth = True
        node = bpy.data.objects.new(f"word.{name}.{number}", data)
        scene.objects.link(node)
        edge = node.modifiers.new("edge", "EDGE_SPLIT")
        edge.split_angle = math.radians(38)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_yup=True, export_apply=True, export_materials="NONE", export_normals=True, export_texcoords=True, export_animations=False)
total = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
print("objects", len(bpy.data.objects), "polygons", total)
