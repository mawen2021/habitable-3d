"""Build The Window Seat from the example plan, with no third-party assets.

Run with Python 3.10+ and a C++17 compiler, or with Blender in background mode.
Coordinates are metres, +X east, +Y north, +Z up. Only the GLB writer changes axes.
"""

import argparse
import json
import math
import random
import struct
import subprocess
import sys
import tempfile
import zlib
from math import sin, cos, pi, sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RNG = random.Random(1904)
PARTS = {}
GROUP = "Room"
PLASTER, CLAY, TRIM, CREAM = "e6ddc9", "bc532d", "8a5132", "fff5de"
OAK, BIRCH, ASH, DARK = "ba7546", "d49b60", "edc593", "46332a"
LEAF, TEAL, MUSTARD, INK = "426749", "316461", "edaa35", "21383b"
BOOKS = [TEAL, MUSTARD, CREAM, CLAY, "9eac8f", "d79569", INK]
WOOD = {OAK, BIRCH, ASH, TRIM, DARK}
SKY = "d6e9e7"


def rgb(color):
    def linear(x):
        v = int(x, 16) / 255
        return v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(linear(color[i:i + 2]) for i in (0, 2, 4))


def unit(v):
    mag = sqrt(sum(x*x for x in v)) or 1
    return tuple(x/mag for x in v)


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y*w-z*v, z*u-x*w, x*v-y*u


def mesh(color, verts, normals, faces):
    points, smooth, indices = PARTS.setdefault(GROUP, {}).setdefault(color, ([], [], []))
    base = len(points)
    points.extend(verts)
    smooth.extend(normals)
    for face in faces:
        for i in range(1, len(face)-1):
            indices.append((base+face[0], base+face[i], base+face[i+1]))


def rings(color, contours, normals, caps=True):
    n = len(contours[0])
    points = [v for row in contours for v in row]
    smooth = [v for row in normals for v in row]
    faces = []
    for k in range(len(contours)-1):
        for i in range(n):
            a, b = k*n+i, k*n+(i+1) % n
            faces.append((a, b, b+n, a+n))
    if caps:
        for row, sign in ((0, -1), (-1, 1)):
            base = len(points)
            points.extend(contours[row])
            smooth.extend([(0, 0, sign)] * n)
            cap = list(range(base, base+n))
            faces.append(cap if sign == 1 else cap[::-1])
    mesh(color, points, smooth, faces)


def box(x, y, z, w, d, h, color, radius=0, angle=0):
    """Cuboid at its centre, with optional rolled edges and in-plane rotation."""
    if min(w, d, h) <= 0:
        return
    ca, sa = cos(angle), sin(angle)
    def rotate(a, b, c):
        return a*ca-b*sa, a*sa+b*ca, c
    def point(a, b, c):
        u, v, t = rotate(a, b, c)
        return x+u, y+v, z+t
    r = min(radius, min(w, d, h)*.49)
    if r == 0:
        corners = [point(i*w/2, j*d/2, k*h/2) for k in (-1, 1)
                   for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        for i, (a, b) in enumerate(((1, 0), (0, 1), (-1, 0), (0, -1))):
            prev = (i-1) % 4
            mesh(color, [corners[k] for k in (prev, i, i+4, prev+4)],
                 [rotate(a, b, 0)]*4, [(0, 1, 2, 3)])
        for start, sign in ((0, -1), (4, 1)):
            mesh(color, corners[start:start+4], [(0, 0, sign)]*4,
                 [(0, 1, 2, 3) if sign > 0 else (3, 2, 1, 0)])
        return
    rows, normals = [], []
    for side in (-1, 1):
        for step in ((2, 1, 0) if side == -1 else (0, 1, 2)):
            theta = step*pi*.245
            zz = side*(h/2-r+r*sin(theta))
            pts, ns = [], []
            for i, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for j in range(4):
                    t = i*pi/2+j*pi/6
                    dx, dy = cos(t)*cos(theta), sin(t)*cos(theta)
                    pts.append(point(a*(w/2-r)+r*dx, b*(d/2-r)+r*dy, zz))
                    ns.append(rotate(dx, dy, side*sin(theta)))
            rows.append(pts)
            normals.append(ns)
    rings(color, rows, normals)


def pot(x, y, z, r, top, h, color, n=24):
    rows, ns = [], []
    for radius, zz in ((r, z), (top, z+h)):
        row, normals = [], []
        for j in range(n):
            a = j*2*pi/n
            row.append((x+radius*cos(a), y+radius*sin(a), zz))
            normals.append(unit((cos(a), sin(a), (r-top)/h)))
        rows.append(row)
        ns.append(normals)
    rings(color, rows, ns)


def rod(a, b, radius, color, n=10):
    axis = unit(tuple(y-x for x, y in zip(a, b)))
    u = unit(cross(axis, (1, 0, 0) if abs(axis[0]) < .85 else (0, 1, 0)))
    v = cross(axis, u)
    ns = [tuple(cos(i*2*pi/n)*p+sin(i*2*pi/n)*q for p, q in zip(u, v)) for i in range(n)]
    rows = [[tuple(x+radius*y for x, y in zip(pt, normal)) for normal in ns] for pt in (a, b)]
    rings(color, rows, [ns, ns], False)
    for row, sign in zip(rows, (-1, 1)):
        face = list(range(n))
        mesh(color, row, [tuple(x*sign for x in axis)]*n, [face if sign > 0 else face[::-1]])


def ellipsoid(x, y, z, w, d, h, color, angle=0, tilt=0):
    def rotate(u, v, s):
        a = u*cos(tilt)-s*sin(tilt)
        return a*cos(angle)-v*sin(angle), a*sin(angle)+v*cos(angle), u*sin(tilt)+s*cos(tilt)
    rows, normals = [], []
    for k in range(9):
        t = (k/8-.5)*pi*.998
        row, ns = [], []
        for i in range(14):
            a = i*pi/7
            u, v, s = cos(a)*cos(t), sin(a)*cos(t), sin(t)
            dx, dy, dz = rotate(u*w/2, v*d/2, s*h/2)
            row.append((x+dx, y+dy, z+dz))
            ns.append(unit(rotate(u/w, v/d, s/h)))
        rows.append(row)
        normals.append(ns)
    rings(color, rows, normals)


def plant(x, y, z, scale, color=CLAY):
    s = scale
    pot(x, y, z, .108*s, .146*s, .22*s, color)
    pot(x, y, z+.20*s, .151*s, .151*s, .035*s, color)
    pot(x, y, z+.235*s, .13*s, .13*s, .003*s, DARK)
    for i in range(10):
        a = 2.4*i
        r = (.08+.045*(i % 4))*s
        h = (.69-.085*(i % 4)+RNG.random()*.08)*s
        p = (x+r*cos(a), y+r*sin(a), z+h)
        rod((x, y, z+.20*s), p, .006*s, LEAF, 6)
        ellipsoid(*p, .29*s, .117*s, .026*s, RNG.choice([LEAF, "78964a", "285a40"]), a, .85-r/s*4)


def shell(plan):
    global GROUP
    W, D, H = (plan["room"][key] for key in ("width", "depth", "height"))
    door = plan["door"]
    left, width, height = (door[key] for key in ("x", "width", "height"))
    t = .14
    GROUP = "Oak floor"
    box(W/2, D/2, -.12, W+2*t, D+2*t, .19, "a67a55", .012)
    box(W/2, D/2, -.026, W+.01, D+.01, .015, TRIM)
    boards = ("cf9c6a", "d1a472", "d8a977", "d9a873", "dfb583", "d7a774")
    WOOD.update(boards)
    rows = round(D/.155)
    for i in range(rows):
        x = 0
        while x < W-.001:
            end = min(W, x+RNG.uniform(.52, 1.9) if x == 0 else x+RNG.uniform(1.6, 2.5))
            if W-end < .42:
                end = W
            box((end+x)/2, D*(i+.5)/rows, -.011, end-x-.002, D/rows-.002, .022, RNG.choice(boards))
            x = end
    GROUP = "Section"
    box(W+t/2, D/2, .103, t, D+2*t, .256, PLASTER)
    for x0, x1 in ((-t, left), (left+width, W)):
        box((x0+x1)/2, -t/2, .103, x1-x0, t, .256, PLASTER)
    box(left+width/2, -t/2, -.012, width, t, .024, BIRCH)
    for wall in ("north", "west"):
        north = wall == "north"
        GROUP = wall.title() + " wall"

        def panel(a, b, low, high, color=PLASTER, thick=t, inset=-t/2):
            if north:
                box((a+b)/2, D-inset, (low+high)/2, b-a, thick, high-low, color)
            else:
                box(inset, (a+b)/2, (low+high)/2, thick, b-a, high-low, color)
        cursor = -t if north else 0
        openings = sorted((o for o in plan["windows"] if o["wall"] == wall), key=lambda o:o["offset"])
        for window in openings:
            start = window["offset"]
            end = start+window["width"]
            sill = window["sill"]
            head = sill+window["height"]
            panel(cursor, start, -.025, H)
            panel(start, end, -.025, sill)
            panel(start, end, head, H)
            cursor = end
            panel(start-.046, end+.046, sill-.045, sill+.014, BIRCH, t+.135, -.012)
            panel(start, end, sill, head, SKY, .009, -.129)
            for x in (start+.026, end-.026, start+window["width"]*.5):
                panel(x-.026, x+.026, sill+.01, head, TRIM, .086, -.055)
            for z in (sill+.038, head-.027, head-.37):
                panel(start, end, z-.023, z+.023, TRIM, .083, -.054)
            for x in (start+window["width"]*.25, start+window["width"]*.75):
                panel(x-.012, x+.012, sill+.01, head-.37, OAK, .034, -.061)
            # A gathered linen blind, lifted above the sight line.
            for i in range(4):
                panel(start-.048, end+.048, head-.052*i, head+.063-.052*i,
                      "e3c49b" if i % 2 else "edd4ad", .04, .04+.005*i)
        length = W if north else D
        panel(cursor, length, -.025, H)
        panel(0, length, .002, .095, OAK, .022, .012)
    GROUP = "Entry clock"
    dial_y = left*.78
    rod((.004, dial_y, 1.90), (.073, dial_y, 1.90), .241, OAK, 52)
    rod((.073, dial_y, 1.90), (.079, dial_y, 1.90), .216, CREAM, 52)
    for i in range(12):
        a = i*pi/6
        rod((.079, dial_y+.182*cos(a), 1.90+.182*sin(a)),
            (.083, dial_y+.182*cos(a), 1.90+.182*sin(a)), .009, DARK, 8)
    rod((.088, dial_y, 1.90), (.088, dial_y-.084, 1.974), .012, INK)
    rod((.088, dial_y, 1.90), (.088, dial_y+.137, 1.956), .009, INK)
    rod((.085, dial_y, 1.90), (.101, dial_y, 1.90), .022, CLAY)
    GROUP = "Inward opening door"
    # Pivot at the west jamb. The south wall is sectioned below the latch.
    x = left+.018
    box(x, width/2, height/2, .043, width-.022, height-.018, TEAL, .008)
    for y in (.067, width-.067):
        box(x+.024, y, height/2, .021, .08, height-.028, "275652")
    for z in (.075, .86, height-.074):
        box(x+.024, width/2, z, .021, width-.10, .10, "275652")
    for side in (-1, 1):
        rod((x, width-.115, 1), (x+side*.092, width-.115, 1), .023, MUSTARD)
        rod((x+side*.092, width-.115, 1), (x+side*.092, width-.25, 1), .014, MUSTARD)


def dress(plan):
    global GROUP
    D = plan["room"]["depth"]
    GROUP = "Woven rug"
    x0, x1, y0, y1 = 1.17, 4.31, 1.21, 3.50
    mx, my = (x0+x1)/2, (y0+y1)/2
    box(mx, my, .004, x1-x0, y1-y0, .008, "d9b685")
    for i, offset in enumerate((.04, .09, .16, .23)):
        c = [CREAM, CLAY, TEAL, CREAM][i]
        for y in (y0+offset, y1-offset):
            box(mx, y, .0085, x1-x0-2*offset, .025 if i != 1 else .06, .001, c)
        for x in (x0+offset, x1-offset):
            box(x, my, .0085, .025 if i != 1 else .06, y1-y0-2*offset, .001, c)
    for i in range(6):
        for j in range(4):
            x, y = x0+.485+.432*i, y0+.5+.43*j
            box(x, y, .009, .25, .25, .001, "cb8b61" if (i+j) % 2 else "ecd5af", angle=pi/4)
            box(x, y, .010, .155, .155, .001, "d9b685", angle=pi/4)
            box(x, y, .011, .086, .086, .001, CREAM if (i+j) % 2 else TEAL, angle=pi/4)
    for i in range(67):
        for y in (y0-.025, y1+.025):
            box(x0+.051+i*.046, y, .004, .02, .05, .007, "d9b685")
    for f in plan["furniture"]:
        GROUP = f["id"]
        x, y, w, d, h = (f[key] for key in ("x", "y", "w", "d", "h"))
        u, v = x+w/2, y+d/2
        if GROUP == "bed":
            box(u, v, .17, w-.24, d-.26, .32, TRIM)
            box(u, v, .30, w, d, .095, OAK, .025)
            box(u, v, (.345+h)/2, w-.035, d-.035, h-.345, CREAM, .076)
            box(u, y+d-.04, .585, w, .08, .75, BIRCH, .034)
            for i in range(13):
                box(x+.075+i*(w-.15)/12, y+d-.085, .73, .025, .014, .41, OAK)
            box(u, v-.20, h+.009, w+.009, d-.40, .144, "f3e5c6", .067)
            box(u, y+d-.612, h+.081, w-.014, .188, .083, "fff0d1", .039)
            for a in (-1, 1):
                box(u+a*w*.235, y+d-.31, h+.11, w*.44, .418, .199, CREAM, .094, a*.05)
            box(u+.05, y+d-.51, h+.197, .53, .236, .242, CLAY, .09, -.075)
            box(u, y+.42, h+.074, w+.013, .71, .104, "36716a", .044)
            for a in (-1, 1):
                box(u+a*(w/2+.002), y+.42, h-.012, .032, .691, .22, TEAL, .015)
            for i, off in enumerate((.173, .211, .64, .678)):
                box(u, y+off, h+.127, w-.05, .017, .004, MUSTARD if i in (1, 2) else CREAM)
            # A small original relief print mounted above the headboard.
            box(u, D-.029, 1.86, 1.17, .056, 1.04, DARK)
            box(u, D-.06, 1.86, 1.12, .01, .99, CREAM)
            box(u, D-.07, 1.86, .91, .01, .79, "ecd29a")
            rod((u+.15, D-.075, 1.975), (u+.15, D-.083, 1.975), .179, "d75529", 48)
            for i in range(61):
                a = i/60
                for j, c in enumerate(("63877a", "24504c")):
                    rise = .255-.10*j+.085*sin(5.7*a+3*j)
                    box(u-.447+.0149*i, D-.086-.009*j, 1.465+rise/2, .015, .009, rise, c)
        elif GROUP in ("desk", "chair"):
            chair = GROUP == "chair"
            top = .446 if chair else h
            for a in (-1, 1):
                for b in (-1, 1):
                    xx, yy = u+a*(w/2-.073), v+b*(d/2-.073)
                    rod((xx+.035*a, yy+.035*b, .008 if chair else 0), (xx, yy, top-.04),
                        .025 if chair else .036, TRIM)
            box(u, v, top-.032, w, d, .064, OAK if chair else BIRCH, .025)
            if chair:
                box(u, v+.022, top+.036, w-.05, d-.082, .069, "ae492b", .032)
                for xx in (x+.07, x+w-.07):
                    rod((xx, y+.076, .32), (xx, y+.022, h-.023), .026, OAK)
                box(u, y+.033, h-.079, w, .055, .158, OAK, .023)
            else:
                box(u, v, h-.103, w-.173, d-.17, .094, OAK)
                for i in range(3):
                    box(x+.30, v, h+.019+i*.039, .326, .24, .038, [INK, CREAM, CLAY][i], .006, -.11*i)
                # An open laptop, a cup and a ceramic planter.
                box(u, v-.02, h+.017, .46, .282, .034, "bbb4a7", .014)
                box(u, v+.11, h+.169, .462, .02, .307, INK, .009)
                box(u, v+.095, h+.17, .432, .008, .27, "729a9a")
                box(u, v+.09, h+.17, .245, .004, .185, "f1e8d6")
                box(u, v+.087, h+.19, .22, .003, .08, "db9261")
                box(u, v+.005, h+.035, .39, .13, .003, INK)
                pot(u+.385, v-.063, h, .045, .05, .108, CREAM)
                pot(u+.385, v-.063, h+.108, .044, .044, .002, DARK)
                plant(x+w-.20, v+.12, h, .57, TEAL)
        elif GROUP == "shelf":
            box(x+.019, v, h/2, .038, d, h, TRIM)
            for yy in (y+.02, y+d-.02):
                box(u, yy, h/2, w, .04, h, BIRCH)
            for j in range(6):
                base = .055+(h-.072)*j/5
                box(u, v, base, w, d, .034, OAK)
                if j < 5:
                    yy = y+.055
                    while yy < y+d-.13:
                        bw, bh = RNG.uniform(.036, .078), RNG.uniform(.16, .283)
                        if RNG.random() < .15:
                            yy += .081
                            continue
                        box(u+.04, yy+bw/2, base+.017+bh/2, .304, bw-.004, bh, RNG.choice(BOOKS))
                        box(u+.193, yy+bw/2, base+bh*.76, .005, bw*.72, .01, CREAM)
                        yy += bw
            plant(u, v-.196, h, .78, "e9e0c7")
        elif GROUP == "bench":
            box(u, v, (h-.1)/2, w, d, h-.1, BIRCH, .013)
            for i in range(3):
                yy = y+d*(i+.5)/3
                box(x+w, yy, .184, .022, d/3-.033, .277, OAK)
                rod((x+w, yy, .235), (x+w+.062, yy, .235), .025, DARK)
            box(u, v, h-.047, w, d, .102, "b85a37", .046)
            for i, yy in enumerate((y+.29, y+d-.30)):
                box(x+.15, yy, h+.167, .205, .47, .362, MUSTARD if i else CREAM, .095, .07)
            box(u+.10, v-.14, h+.024, .31, .24, .045, TEAL, .008, -.13)
            box(u+.10, v-.14, h+.048, .28, .22, .005, CREAM, angle=-.13)
        elif GROUP in ("chest", "side"):
            chest = GROUP == "chest"
            box(u, v, .067, w-.10, d-.095, .134, TRIM)
            box(u, v, (h+.114)/2, w, d, h-.114, OAK, .014)
            box(u, v, h-.025, w+.014, d+.014, .051, BIRCH, .011)
            face = y+d if chest else y
            for j in range(3 if chest else 2):
                count = 3 if chest else 2
                z = .127+(h-.19)*(j+.5)/count
                box(u, face, z, w-.045, .03, (h-.19)/count-.016, BIRCH)
                for a in ((-.3,.3) if chest else (0,)):
                    rod((u+a,face,z),(u+a,face+(.046 if chest else -.046),z),.025,DARK)
            if chest:
                for i in range(22):
                    box(x+.056+i*(w-.112)/21, y-.006, h/2+.048, .025, .012, h-.217, "ad6740")
                plant(u+.32, v, h, 1.23)
                for j in range(3):
                    box(u-.286, v, h+.026+j*.05, .375, .265, .048, [CLAY, CREAM, TEAL][j], .006, .025*j)
                pot(u-.287, v, h+.15, .07, .116, .058, "ebce9f")
                pot(u-.287, v, h+.208, .105, .105, .001, "b28252")
            else:
                pot(u, v, h, .117, .117, .034, TRIM)
                pot(u, v, h+.033, .02, .02, .28, MUSTARD)
                pot(u, v, h+.233, .199, .097, .209, "ffd285", 32)
        else:
            raise ValueError(f"No studio furniture design for {GROUP!r}")


def parts():
    for name, materials in PARTS.items():
        for color, (points, normals, faces) in materials.items():
            yield name, color, points, normals, faces


def framing(plan, aspect):
    room = plan["room"]
    w, d, h = room["width"], room["depth"], room["height"]
    angle = .665
    elevation = math.atan(.64)
    rise = (h+.215)*cos(elevation) + ((w+.28)*sin(angle)+(d+.28)*cos(angle))*sin(elevation)
    span = (w+.28)*cos(angle)+(d+.28)*sin(angle)
    return (w/2, d/2, (h-.215)/2), 1.09*max(rise*aspect, span), angle


def render_cpu(camera, width, height, samples, output):
    center, scale, angle = camera
    data = bytearray(struct.pack("<3f", *center))
    for _, color, points, normals, faces in parts():
        finish = 2 if color == SKY else int(color in WOOD)
        surface = rgb(color)
        for a, b, c in faces:
            data.extend(struct.pack("<22f", *points[a], *points[b], *points[c],
                                    *normals[a], *normals[b], *normals[c], *surface, finish))
    with tempfile.TemporaryDirectory(prefix="render-") as directory:
        binary = Path(directory) / "trace"
        subprocess.run(["c++", "-std=c++17", "-O3", "-pthread", str(Path(__file__).with_name("trace.cpp")),
                        "-o", str(binary)], check=True)
        raw = subprocess.run([str(binary), str(width), str(height), str(samples), str(scale), str(angle)],
                             input=data, stdout=subprocess.PIPE, check=True).stdout
    if len(raw) != 3*width*height:
        raise RuntimeError("Incomplete RGB frame")

    def chunk(tag, payload):
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag+payload))
    rows = b"".join(b"\0"+raw[i:i+width*3] for i in range(0, len(raw), width*3))
    output.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
                       + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def write_glb(path):
    """Emit one editable glTF node per assembly, with its pivot at floor level."""
    doc = {
        "asset": {"version": "2.0", "generator": "The Window Seat"},
        "scene": 0, "scenes": [{"nodes": list(range(len(PARTS)))}],
        "nodes": [], "meshes": [], "materials": [], "accessors": [], "bufferViews": []
    }
    binary = bytearray()

    def accessor(rows, indices=False, bounds=False):
        base = len(binary)
        for row in rows:
            binary.extend(struct.pack("<3I" if indices else "<3f", *row))
        doc["bufferViews"].append({
            "buffer": 0, "byteOffset": base, "byteLength": len(binary)-base,
            "target": 34963 if indices else 34962
        })
        acc = {
            "bufferView": len(doc["bufferViews"])-1, "type": "SCALAR" if indices else "VEC3",
            "componentType": 5125 if indices else 5126, "count": len(rows)*(3 if indices else 1)
        }
        if bounds:
            axes = list(zip(*struct.iter_unpack("<3f", binary[base:])))
            acc.update(min=list(map(min, axes)), max=list(map(max, axes)))
        doc["accessors"].append(acc)
        return len(doc["accessors"])-1

    palette = {}
    for name, materials in PARTS.items():
        xs, ys, zs = zip(*(pt for positions, _, _ in materials.values() for pt in positions))
        cx, cy, cz = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2, min(zs)
        doc["nodes"].append({"name": name, "mesh": len(doc["meshes"]), "translation": [cx, cz, -cy]})
        primitives = []
        for color, (points, normals, faces) in materials.items():
            if color not in palette:
                palette[color] = len(doc["materials"])
                mat = {"name": color, "pbrMetallicRoughness": {
                    "baseColorFactor": [*rgb(color), 1], "metallicFactor": 0, "roughnessFactor": .73}}
                if color == SKY:
                    mat["emissiveFactor"] = [.39, .48, .5]
                doc["materials"].append(mat)
            position = accessor([(x-cx, z-cz, cy-y) for x, y, z in points], bounds=True)
            normal = accessor([(x, z, -y) for x, y, z in normals])
            primitives.append({"attributes": {"POSITION": position, "NORMAL": normal},
                               "indices": accessor(faces, indices=True), "material": palette[color]})
        doc["meshes"].append({"name": name, "primitives": primitives})
    doc["buffers"] = [{"byteLength": len(binary)}]
    text = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    text += b" " * (-len(text) % 4)
    header = struct.pack("<4sIIII", b"glTF", 2, 28+len(text)+len(binary), len(text), 0x4e4f534a)
    path.write_bytes(header+text+struct.pack("<I4s", len(binary), b"BIN\0")+binary)


def render_blender(camera, width, height, samples, output):
    """Optional Cycles rendering of exactly the same triangles, with its own lighting."""
    import bpy
    from mathutils import Vector

    if not bpy.app.background:
        raise RuntimeError("Use Blender in background mode.")
    scene = bpy.data.scenes.new("The Window Seat")
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.use_stamp = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = str(output)
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("Studio light")
    scene.world.color = (.88, .88, .9)

    def add(name, data):
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        return obj

    def aim(obj, direction):
        obj.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()

    palette = {}
    for name, color, points, normals, faces in parts():
        if color not in palette:
            mat = bpy.data.materials.new(color)
            mat.diffuse_color = (*rgb(color), 1)
            mat.roughness = .73
            palette[color] = mat
        geo = bpy.data.meshes.new(name)
        geo.from_pydata(points, [], faces)
        geo.update()
        geo.polygons.foreach_set("use_smooth", [True]*len(faces))
        geo.normals_split_custom_set_from_vertices(normals)
        geo.materials.append(palette[color])
        obj = add(name, geo)
        if color == SKY:
            obj.visible_shadow = False
    center, scale, angle = camera
    ground = bpy.data.meshes.new("Photographic backdrop")
    ground.from_pydata([(-50,-50,-.22), (50,-50,-.22), (50,50,-.22), (-50,50,-.22)], [], [(0,1,2,3)])
    paper = bpy.data.materials.new("Warm paper")
    paper.diffuse_color = (.91, .88, .81, 1)
    ground.materials.append(paper)
    add("Backdrop", ground)
    scene.camera = add("Section camera", bpy.data.cameras.new("Section camera"))
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = scale
    direction = Vector((-sin(angle), cos(angle), -.64)).normalized()
    scene.camera.location = Vector(center)-direction*15
    aim(scene.camera, direction)
    sun = add("Afternoon", bpy.data.lights.new("Afternoon", "SUN"))
    sun.data.energy = 3.2
    sun.data.color = (1, .87, .71)
    sun.data.angle = .09
    aim(sun, (1, -.43, -.89))
    fill = add("Softbox", bpy.data.lights.new("Softbox", "AREA"))
    fill.location = (6, -2, 7)
    fill.data.energy = 425
    fill.data.size = 5
    aim(fill, Vector(center)-fill.location)
    bpy.ops.render.render(write_still=True, scene=scene.name)


def main():
    blender = "bpy" in sys.modules or Path(sys.executable).name.lower() in {"blender", "blender.exe"}
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else ([] if blender else sys.argv[1:])
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path, nargs="?", default=ROOT/"examples/studio.json")
    parser.add_argument("image", type=Path, nargs="?", default=ROOT/"docs/studio.png")
    parser.add_argument("--glb", type=Path, help="Also export an editable glTF binary")
    parser.add_argument("--model-only", action="store_true", help="Skip render, requires --glb")
    parser.add_argument("--width", type=int, default=1600)
    parser.add_argument("--samples", type=int, default=96)
    opt = parser.parse_args(args)
    if not 64 <= opt.width <= 4096 or not 1 <= opt.samples <= 512:
        parser.error("Choose a width of 64–4096 and 1–512 samples.")
    if opt.model_only and not opt.glb:
        parser.error("--model-only requires --glb")
    if opt.image.suffix.lower() != ".png" or (opt.glb and opt.glb.suffix.lower() != ".glb"):
        parser.error("Use a .png image and a .glb model path.")
    if opt.plan.resolve() in (opt.image.resolve(), opt.glb.resolve() if opt.glb else None):
        parser.error("Output cannot overwrite the input plan.")
    plan = json.loads(opt.plan.read_text(encoding="utf-8"))
    shell(plan)
    dress(plan)
    if opt.glb:
        write_glb(opt.glb)
        if opt.model_only:
            return
    height = round(opt.width*2/3)
    camera = framing(plan, opt.width/height)
    render = render_blender if blender else render_cpu
    render(camera, opt.width, height, opt.samples, opt.image.resolve())


if __name__ == "__main__":
    main()
