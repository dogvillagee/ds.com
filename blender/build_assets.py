"""Procedural low-poly asset generator.

Run (from repo root):
  blender -b -P blender/build_assets.py -- [export] [stills] [turntables]
With no mode args it does everything.

Outputs:
  public/models/<name>.glb      for the Three.js viewers
  public/renders/<name>.png     transparent stills
  blender/_frames/<name>/####.png turntable frames (encoded to mp4 by encode_videos.sh)
"""
import bpy, bmesh, math, random, os, sys
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_MODELS = os.path.join(ROOT, "public", "models")
OUT_RENDERS = os.path.join(ROOT, "public", "renders")
OUT_FRAMES = os.path.join(ROOT, "blender", "_frames")
for d in (OUT_MODELS, OUT_RENDERS, OUT_FRAMES):
    os.makedirs(d, exist_ok=True)

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
MODES = set(args) or {"export", "stills", "turntables"}
ONLY = {a[5:] for a in args if a.startswith("only=")}

# ---------------------------------------------------------------- helpers

_mats = {}


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def mat(hexstr, rough=0.85, alpha=1.0, emit=0.0):
    key = (hexstr, alpha, emit)
    if key in _mats:
        return _mats[key]
    h = hexstr.lstrip("#")
    rgb = [srgb_to_lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    m = bpy.data.materials.new(f"m_{h}_{alpha}_{emit}")
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = rough
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        for attr, val in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
            try:
                setattr(m, attr, val)
            except Exception:
                pass
    m.diffuse_color = (*rgb, alpha)
    _mats[key] = m
    return m


def finish(obj, material, jitter=0.0, seed=None):
    """Assign material, flat shade, optionally jitter verts for a hand-made look."""
    obj.data.materials.clear()
    obj.data.materials.append(material)
    if jitter:
        rnd = random.Random(seed if seed is not None else hash(obj.name))
        for v in obj.data.vertices:
            v.co += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * jitter
    for p in obj.data.polygons:
        p.use_smooth = False
    return obj


def apply_tf(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def ico(r=1, sub=1, loc=(0, 0, 0), scale=(1, 1, 1), color="#ffffff", jitter=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    apply_tf(o)
    return finish(o, mat(color), jitter)


def cone(r1=1, r2=0, depth=1, verts=6, loc=(0, 0, 0), rot=(0, 0, 0), color="#ffffff", jitter=0.0, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    apply_tf(o)
    return finish(o, mat(color), jitter)


def cyl(r=1, depth=1, verts=6, loc=(0, 0, 0), rot=(0, 0, 0), color="#ffffff", scale=(1, 1, 1), jitter=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    apply_tf(o)
    return finish(o, mat(color), jitter)


def cube(size=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), color="#ffffff", jitter=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    apply_tf(o)
    return finish(o, mat(color), jitter)


def torus(R=1, r=0.2, maj=10, mino=5, loc=(0, 0, 0), color="#ffffff", jitter=0.0):
    bpy.ops.mesh.primitive_torus_add(major_segments=maj, minor_segments=mino, major_radius=R, minor_radius=r, location=loc)
    o = bpy.context.object
    return finish(o, mat(color), jitter)


def limb(a, b, r=0.05, verts=5, color="#333333"):
    """Cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl(r=r, depth=d.length, verts=verts, loc=(a + b) / 2, color=color)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    apply_tf(o)
    return o


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    o.data.name = name
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return o


def root(name, children):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    for c in children:
        c.parent = e
    return e


def all_children(o):
    out = [o]
    for c in o.children:
        out += all_children(c)
    return out


def place(r, loc=(0, 0, 0), rot_z=0.0, s=1.0):
    r.location = loc
    r.rotation_euler = (0, 0, rot_z)
    r.scale = (s, s, s)
    return r


# Animals face -Y (Blender front view), which becomes +Z (toward camera) in glTF/Three.

# ---------------------------------------------------------------- nature

GREENS = ["#3E6B48", "#4F8A4B", "#6FA34F", "#86B35A"]


def pine(seed=0, h=1.0):
    rnd = random.Random(seed)
    parts = [cyl(0.08 * h, 0.5 * h, 5, (0, 0, 0.25 * h), color="#7A4E2D")]
    z = 0.45 * h
    for i, (r, d) in enumerate([(0.55, 0.7), (0.43, 0.6), (0.3, 0.5)]):
        parts.append(cone(r * h, 0, d * h, 7, (0, 0, z + d * h / 2), rot=(0, 0, rnd.random()),
                          color=GREENS[i % 2], jitter=0.03 * h))
        z += d * h * 0.55
    return root(f"pine_{seed}", [join(parts, f"pine_mesh_{seed}")])


def oak(seed=0, h=1.0):
    rnd = random.Random(seed)
    parts = [cyl(0.1 * h, 0.8 * h, 6, (0, 0, 0.4 * h), color="#7A4E2D"),
             limb((0, 0, 0.6 * h), (0.25 * h, 0, 0.9 * h), 0.05 * h, 5, "#7A4E2D")]
    for i in range(4):
        a = rnd.random() * math.tau
        rr = rnd.uniform(0.18, 0.3) * h
        parts.append(ico(rnd.uniform(0.35, 0.5) * h, 1,
                         (math.cos(a) * rr, math.sin(a) * rr, rnd.uniform(0.95, 1.25) * h),
                         color=rnd.choice(GREENS[1:]), jitter=0.06 * h))
    return root(f"oak_{seed}", [join(parts, f"oak_mesh_{seed}")])


def birch(seed=0, h=1.0):
    rnd = random.Random(seed)
    parts = [cyl(0.06 * h, 1.2 * h, 5, (0, 0, 0.6 * h), color="#F1EDE4")]
    for i in range(4):
        parts.append(cube((0.13 * h, 0.13 * h, 0.04 * h), (0, 0, rnd.uniform(0.15, 1.1) * h),
                          rot=(0, 0, rnd.random() * 3), color="#2B2B2B"))
    parts.append(ico(0.4 * h, 1, (0, 0, 1.35 * h), scale=(1, 1, 1.4), color="#C9D86A", jitter=0.06 * h))
    return root(f"birch_{seed}", [join(parts, f"birch_mesh_{seed}")])


def rock(seed=0, s=1.0):
    rnd = random.Random(seed)
    parts = [ico(0.35 * s, 1, (0, 0, 0.15 * s), scale=(1.2, 1, 0.7), color="#8A817C", jitter=0.07 * s)]
    for i in range(2):
        a = rnd.random() * math.tau
        parts.append(ico(rnd.uniform(0.12, 0.2) * s, 1, (math.cos(a) * 0.38 * s, math.sin(a) * 0.38 * s, 0.06 * s),
                         color="#A39B94", jitter=0.04 * s))
    return root(f"rock_{seed}", [join(parts, f"rock_mesh_{seed}")])


def mushroom(seed=0, s=1.0, cap="#D94A38"):
    rnd = random.Random(seed)
    parts = [cyl(0.06 * s, 0.25 * s, 6, (0, 0, 0.125 * s), color="#F3E9D2"),
             cone(0.22 * s, 0.05 * s, 0.14 * s, 8, (0, 0, 0.3 * s), color=cap)]
    for i in range(4):
        a = i / 4 * math.tau + rnd.random()
        parts.append(ico(0.03 * s, 1, (math.cos(a) * 0.13 * s, math.sin(a) * 0.13 * s, 0.31 * s), color="#FFFFFF"))
    return root(f"mushroom_{seed}", [join(parts, f"mushroom_mesh_{seed}")])


def flower(seed=0, s=1.0, petal="#FF7B54"):
    parts = [cyl(0.015 * s, 0.4 * s, 4, (0, 0, 0.2 * s), color="#4F8A4B"),
             cone(0.08 * s, 0, 0.12 * s, 4, (0.05 * s, 0, 0.12 * s), rot=(0, 1.1, 0), color="#6FA34F")]
    for i in range(5):
        a = i / 5 * math.tau
        parts.append(ico(0.06 * s, 1, (math.cos(a) * 0.07 * s, math.sin(a) * 0.07 * s, 0.4 * s),
                         scale=(1.3, 0.8, 0.3), rot=(0, 0, a), color=petal))
    parts.append(ico(0.04 * s, 1, (0, 0, 0.42 * s), color="#FFC53D"))
    return root(f"flower_{seed}", [join(parts, f"flower_mesh_{seed}")])


def grass(seed=0, s=1.0):
    rnd = random.Random(seed)
    parts = []
    for i in range(5):
        a = rnd.random() * math.tau
        parts.append(cone(0.03 * s, 0, rnd.uniform(0.15, 0.3) * s, 3,
                          (math.cos(a) * 0.05 * s, math.sin(a) * 0.05 * s, 0.1 * s),
                          rot=(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0), color=rnd.choice(GREENS[1:])))
    return root(f"grass_{seed}", [join(parts, f"grass_mesh_{seed}")])


# ---------------------------------------------------------------- animals


def fox():
    O, W, D = "#E07A2F", "#F6EBDD", "#3A2A20"
    parts = [
        ico(0.5, 1, (0, 0.05, 0.62), scale=(0.62, 1.15, 0.6), color=O, jitter=0.03),
        ico(0.3, 1, (0, -0.42, 0.62), scale=(0.8, 0.7, 0.9), color=W, jitter=0.02),
        ico(0.3, 1, (0, -0.62, 0.98), scale=(1.05, 0.95, 0.9), color=O, jitter=0.02),
        cone(0.17, 0.02, 0.38, 5, (0, -0.92, 0.92), rot=(math.radians(95), 0, 0), color=W),
        ico(0.04, 1, (0, -1.11, 0.91), color=D),
        cone(0.1, 0, 0.26, 4, (-0.16, -0.58, 1.27), rot=(0, -0.25, 0), color=O),
        cone(0.1, 0, 0.26, 4, (0.16, -0.58, 1.27), rot=(0, 0.25, 0), color=O),
        cone(0.04, 0, 0.08, 4, (-0.19, -0.58, 1.39), rot=(0, -0.25, 0), color=D),
        cone(0.04, 0, 0.08, 4, (0.19, -0.58, 1.39), rot=(0, 0.25, 0), color=D),
        ico(0.035, 1, (-0.12, -0.86, 1.03), color=D),
        ico(0.035, 1, (0.12, -0.86, 1.03), color=D),
        # tail: big, bushy, white tip
        cone(0.24, 0.12, 0.6, 7, (0, 0.82, 0.68), rot=(math.radians(-60), 0, 0), color=O, jitter=0.03),
        cone(0.12, 0, 0.28, 7, (0, 1.17, 0.88), rot=(math.radians(-60), 0, 0), color=W),
    ]
    for x in (-0.18, 0.18):
        for y in (-0.38, 0.42):
            parts.append(limb((x, y, 0.5), (x, y, 0.12), 0.06, 5, O))
            parts.append(limb((x, y, 0.14), (x, y - 0.04, 0.0), 0.065, 5, D))
    return root("fox", [join(parts, "fox_mesh")])


def deer():
    T, C, D = "#B07A4A", "#F3E3C7", "#3A2A20"
    parts = [
        ico(0.5, 1, (0, 0, 1.05), scale=(0.55, 1.2, 0.55), color=T, jitter=0.03),
        ico(0.3, 1, (0, -0.05, 0.92), scale=(0.75, 1.5, 0.5), color=C),
        limb((0, -0.5, 1.15), (0, -0.72, 1.6), 0.13, 6, T),
        ico(0.2, 1, (0, -0.82, 1.68), scale=(0.9, 1.3, 0.85), color=T, jitter=0.015),
        cone(0.1, 0.05, 0.2, 5, (0, -1.04, 1.62), rot=(math.radians(100), 0, 0), color=C),
        ico(0.035, 1, (0, -1.14, 1.6), color=D),
        cone(0.08, 0, 0.22, 4, (-0.17, -0.74, 1.82), rot=(0, -1.0, 0), color=T),
        cone(0.08, 0, 0.22, 4, (0.17, -0.74, 1.82), rot=(0, 1.0, 0), color=T),
        ico(0.03, 1, (-0.1, -0.95, 1.73), scale=(0.5, 1, 1), color=D),
        ico(0.03, 1, (0.1, -0.95, 1.73), scale=(0.5, 1, 1), color=D),
        cone(0.08, 0, 0.18, 5, (0, 0.62, 1.15), rot=(math.radians(-50), 0, 0), color=C),
    ]
    # spots
    rnd = random.Random(7)
    for i in range(6):
        # flat dots pressed onto the flank: solve the body ellipsoid at 0.8 of its radius
        y, z = rnd.uniform(-0.3, 0.3), rnd.uniform(1.06, 1.16)
        x = 0.275 * math.sqrt(max(0.0, 0.64 - (y / 0.6) ** 2 - ((z - 1.05) / 0.275) ** 2))
        parts.append(ico(0.045, 1, ((i % 2 * 2 - 1) * x, y, z), scale=(0.35, 1, 1), color=C))
    # antlers
    A = "#E6D2AE"
    for sx in (-1, 1):
        b = (sx * 0.08, -0.78, 1.85)
        m = (sx * 0.22, -0.72, 2.15)
        t = (sx * 0.3, -0.62, 2.4)
        parts += [limb(b, m, 0.025, 4, A), limb(m, t, 0.02, 4, A),
                  limb(m, (sx * 0.12, -0.8, 2.35), 0.018, 4, A),
                  limb((sx * 0.27, -0.66, 2.3), (sx * 0.42, -0.7, 2.42), 0.016, 4, A)]
    for x in (-0.15, 0.15):
        for y in (-0.42, 0.42):
            parts.append(limb((x, y, 0.95), (x, y + 0.02, 0.12), 0.05, 5, T))
            parts.append(limb((x, y + 0.02, 0.13), (x, y, 0.0), 0.055, 5, D))
    return root("deer", [join(parts, "deer_mesh")])


def bee(animate=True):
    Y, K = "#F2B705", "#2B2118"
    body = [
        ico(0.26, 1, (0, 0, 0), scale=(1, 1.05, 1), color=Y, jitter=0.02),           # thorax
        ico(0.2, 1, (0, -0.36, 0.02), color=K),                                    # head
        ico(0.07, 1, (-0.13, -0.47, 0.07), scale=(0.7, 0.8, 1.2), color="#111111"),  # eyes
        ico(0.07, 1, (0.13, -0.47, 0.07), scale=(0.7, 0.8, 1.2), color="#111111"),
        limb((-0.06, -0.5, 0.15), (-0.18, -0.72, 0.38), 0.015, 4, K),
        limb((0.06, -0.5, 0.15), (0.18, -0.72, 0.38), 0.015, 4, K),
        ico(0.035, 1, (-0.18, -0.72, 0.38), color=K),
        ico(0.035, 1, (0.18, -0.72, 0.38), color=K),
    ]
    # abdomen: stacked bands
    bands = [(0.27, 0.32, Y), (0.32, 0.3, K), (0.3, 0.24, Y), (0.24, 0.16, K), (0.16, 0.06, Y)]
    y = 0.22
    for r1, r2, c in bands:
        body.append(cone(r1, r2, 0.16, 8, (0, y + 0.08, -0.03), rot=(math.radians(-90), 0, 0), color=c))
        y += 0.16
    body.append(cone(0.05, 0, 0.14, 5, (0, y + 0.06, -0.03), rot=(math.radians(-90), 0, 0), color=K))
    for sx in (-1, 1):
        for yy in (-0.1, 0.05, 0.2):
            body.append(limb((sx * 0.18, yy, -0.12), (sx * 0.32, yy + 0.05, -0.32), 0.018, 4, K))
    b = join(body, "bee_body")
    wing_mat = mat("#EAF6FF", rough=0.2, alpha=0.55)
    wings = []
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.5, location=(sx * 0.28, 0.12, 0))
        w = bpy.context.object
        w.scale = (0.6, 0.32, 0.04)
        apply_tf(w)
        # move geometry so the hinge is at the object's origin
        for v in w.data.vertices:
            v.co.x += sx * 0.28
        w.location = (sx * 0.1, 0.0, 0.24)
        w.rotation_euler = (0, sx * -0.2, 0)
        finish(w, wing_mat)
        w.name = f"bee_wing_{'L' if sx < 0 else 'R'}"
        w.parent = b
        if animate:
            for f, ang in ((1, -0.15), (3, 0.75), (5, -0.15)):
                w.rotation_euler = (0, sx * ang, 0)
                w.keyframe_insert("rotation_euler", frame=f)
            fc_owner = w.animation_data.action
            try:
                for fc in fc_owner.fcurves:
                    fc.modifiers.new("CYCLES")
            except Exception:
                pass  # Blender 5 layered actions: cycling handled in Three.js instead
        wings.append(w)
    return root("bee", [b])


def hive():
    parts = [
        cube((1.1, 0.95, 0.12), (0, 0, 0.12), color="#7A4E2D"),             # stand
        cube((0.12, 0.12, 0.2), (-0.45, -0.37, 0.0), color="#7A4E2D"),
        cube((0.12, 0.12, 0.2), (0.45, -0.37, 0.0), color="#7A4E2D"),
        cube((0.12, 0.12, 0.2), (-0.45, 0.37, 0.0), color="#7A4E2D"),
        cube((0.12, 0.12, 0.2), (0.45, 0.37, 0.0), color="#7A4E2D"),
        cube((1.2, 1.0, 0.03), (0, -0.05, 0.19), color="#C77D0A"),            # landing board
    ]
    colors = ["#FFE08A", "#FFF4D6", "#F2C14E", "#FFF4D6"]
    z = 0.2
    for i, hgt in enumerate([0.42, 0.42, 0.26, 0.26]):
        parts.append(cube((0.95, 0.8, hgt - 0.02), (0, 0, z + hgt / 2), color=colors[i]))
        parts.append(cube((0.4, 0.04, 0.05), (0, -0.41, z + hgt * 0.65), color="#C77D0A"))  # hand hold
        z += hgt
    parts.append(cube((0.4, 0.03, 0.05), (0, -0.4, 0.24), color="#2B2118"))   # entrance
    parts.append(cube((1.08, 0.94, 0.08), (0, 0, z + 0.04), color="#EDEDED"))  # roof
    parts.append(cube((1.0, 0.86, 0.04), (0, 0, z + 0.1), color="#BDBDBD"))
    return root("hive", [join(parts, "hive_mesh")])


def skep():
    parts = []
    for i in range(7):
        R = 0.55 * math.cos(i / 7 * math.pi / 2) + 0.05
        parts.append(torus(R, 0.09, 12, 5, (0, 0, 0.09 + i * 0.13), color=["#D9A441", "#C98E2E"][i % 2], jitter=0.01))
    parts.append(ico(0.12, 1, (0, 0, 0.95), color="#C98E2E"))
    parts.append(cube((0.2, 0.1, 0.12), (0, -0.55, 0.08), color="#2B2118"))
    parts.append(cyl(0.75, 0.08, 8, (0, 0, -0.04), color="#7A4E2D"))
    return root("skep", [join(parts, "skep_mesh")])


def honeycomb():
    parts = []
    for q in range(-2, 3):
        for r in range(-2, 3):
            if abs(q + r) > 2:
                continue
            x = 0.5 * (3 ** 0.5) * (q + r / 2)
            y = 0.5 * 1.5 * r
            hgt = 0.15 + random.Random(q * 10 + r).random() * 0.15
            parts.append(cyl(0.28, hgt, 6, (x, y, hgt / 2), rot=(0, 0, math.pi / 6),
                             color="#F2A900" if (q + r) % 2 else "#FFC53D"))
            parts.append(cyl(0.2, 0.02, 6, (x, y, hgt + 0.005), rot=(0, 0, math.pi / 6), color="#C77D0A"))
    return root("honeycomb", [join(parts, "honeycomb_mesh")])


def rabbit():
    B, W, P, D = "#A89080", "#F1E6DA", "#F2A6B8", "#2B2118"
    parts = [
        ico(0.45, 1, (0, 0.1, 0.42), scale=(0.85, 1.15, 0.85), color=B, jitter=0.03),
        ico(0.3, 1, (0, -0.2, 0.36), scale=(0.8, 0.9, 0.8), color=W),
        ico(0.26, 1, (0, -0.42, 0.78), scale=(0.95, 1.0, 0.95), color=B, jitter=0.015),
        ico(0.05, 1, (0, -0.66, 0.74), color=P),
        ico(0.04, 1, (-0.13, -0.57, 0.84), color=D),
        ico(0.04, 1, (0.13, -0.57, 0.84), color=D),
        ico(0.13, 1, (0, 0.62, 0.5), color=W, jitter=0.02),
        ico(0.15, 1, (-0.26, 0.3, 0.12), scale=(0.7, 1.6, 0.6), color=B),
        ico(0.15, 1, (0.26, 0.3, 0.12), scale=(0.7, 1.6, 0.6), color=B),
        limb((-0.13, -0.3, 0.3), (-0.14, -0.36, 0.02), 0.05, 5, W),
        limb((0.13, -0.3, 0.3), (0.14, -0.36, 0.02), 0.05, 5, W),
    ]
    for sx in (-1, 1):
        parts.append(cone(0.08, 0.03, 0.55, 5, (sx * 0.1, -0.34, 1.2), rot=(0.25, sx * 0.25, 0), color=B, scale=(1, 0.5, 1)))
        parts.append(cone(0.05, 0.015, 0.42, 5, (sx * 0.1, -0.37, 1.2), rot=(0.25, sx * 0.25, 0), color=P, scale=(1, 0.3, 1)))
    return root("rabbit", [join(parts, "rabbit_mesh")])


def hedgehog():
    S, F, D = "#7A5C45", "#E8D2B0", "#2B2118"
    parts = [
        ico(0.5, 2, (0, 0.05, 0.32), scale=(0.85, 1.05, 0.65), color="#5C4433"),
        ico(0.22, 1, (0, -0.48, 0.28), scale=(0.95, 1.1, 0.85), color=F),
        cone(0.12, 0.02, 0.25, 6, (0, -0.72, 0.24), rot=(math.radians(95), 0, 0), color=F),
        ico(0.045, 1, (0, -0.85, 0.23), color=D),
        ico(0.035, 1, (-0.1, -0.62, 0.36), color=D),
        ico(0.035, 1, (0.1, -0.62, 0.36), color=D),
        ico(0.06, 1, (-0.16, -0.48, 0.48), color=F),
        ico(0.06, 1, (0.16, -0.48, 0.48), color=F),
    ]
    rnd = random.Random(11)
    for i in range(70):
        # spines over the back half of the dome, pointing outward
        u, v = rnd.uniform(-0.95, 0.75), rnd.uniform(0.1, 1.0)
        a = math.acos(max(-1, min(1, u)))
        n = Vector((math.sin(a) * math.cos(v * math.pi), math.cos(a), math.sin(a) * math.sin(v * math.pi))).normalized()
        base = Vector((0, 0.05, 0.32)) + Vector((n.x * 0.42, n.y * 0.52, n.z * 0.32))
        tip = base + n * 0.17
        o = cone(0.05, 0, (tip - base).length, 4, (base + tip) / 2, color=rnd.choice([S, "#8F6E54", "#5C4433"]))
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(n)
        apply_tf(o)
        parts.append(o)
    for x in (-0.2, 0.2):
        for y in (-0.25, 0.3):
            parts.append(ico(0.06, 1, (x, y, 0.04), scale=(1, 1.3, 0.6), color=D))
    return root("hedgehog", [join(parts, "hedgehog_mesh")])


def owl():
    B, L, A, O, D = "#8C6A4F", "#E8D8BE", "#F2A900", "#E07A2F", "#1D2433"
    parts = [
        cyl(0.06, 1.6, 6, (0, 0, 0.0), rot=(0, math.pi / 2, 0), color="#7A4E2D"),
        ico(0.5, 1, (0, 0, 0.55), scale=(0.9, 0.8, 1.15), color=B, jitter=0.03),
        ico(0.36, 1, (0, -0.16, 0.5), scale=(0.9, 0.6, 1.1), color=L),
        ico(0.38, 1, (0, -0.02, 1.12), scale=(1.0, 0.85, 0.85), color=B, jitter=0.02),
        cone(0.06, 0, 0.14, 4, (0, -0.36, 1.05), rot=(math.radians(150), 0, 0), color=O),
        ico(0.2, 1, (-0.36, 0.05, 0.6), scale=(0.35, 0.9, 1.4), color="#6E5039"),
        ico(0.2, 1, (0.36, 0.05, 0.6), scale=(0.35, 0.9, 1.4), color="#6E5039"),
    ]
    for sx in (-1, 1):
        parts += [
            cyl(0.14, 0.04, 8, (sx * 0.15, -0.3, 1.16), rot=(math.pi / 2, 0, 0), color="#FFFFFF"),
            cyl(0.085, 0.05, 8, (sx * 0.15, -0.32, 1.16), rot=(math.pi / 2, 0, 0), color=A),
            cyl(0.045, 0.06, 6, (sx * 0.15, -0.34, 1.16), rot=(math.pi / 2, 0, 0), color=D),
            cone(0.09, 0, 0.25, 4, (sx * 0.24, 0, 1.47), rot=(0, sx * 0.4, 0), color=B),
            cone(0.05, 0, 0.1, 3, (sx * 0.08, -0.12, 0.06), rot=(math.radians(100), 0, 0), color=O),
        ]
    return root("owl", [join(parts, "owl_mesh")])


def frog():
    G, L, D = "#6FA34F", "#E6F0C0", "#1D2433"
    parts = [
        ico(0.5, 1, (0, 0, 0.3), scale=(1.0, 1.0, 0.55), color=G, jitter=0.03),
        ico(0.35, 1, (0, -0.15, 0.2), scale=(1.0, 1.1, 0.45), color=L),
        cyl(0.36, 0.03, 8, (0, -0.42, 0.28), rot=(math.pi / 2, 0, 0), color="#3E6B48", scale=(1, 0.15, 1)),
    ]
    for sx in (-1, 1):
        parts += [
            ico(0.14, 1, (sx * 0.24, -0.25, 0.55), color=G),
            ico(0.08, 1, (sx * 0.26, -0.35, 0.6), color="#F2E27A"),
            ico(0.045, 1, (sx * 0.27, -0.41, 0.62), color=D),
            ico(0.2, 1, (sx * 0.45, 0.25, 0.15), scale=(0.7, 1.4, 0.6), color=G, jitter=0.02),
            ico(0.1, 1, (sx * 0.55, -0.05, 0.03), scale=(1.4, 1.6, 0.3), color="#4F8A4B"),
            limb((sx * 0.3, -0.25, 0.25), (sx * 0.38, -0.4, 0.02), 0.05, 5, G),
            ico(0.06, 1, (sx * 0.4, -0.45, 0.02), scale=(1.4, 1.2, 0.3), color="#4F8A4B"),
        ]
    # lily pad
    pad = cyl(0.95, 0.04, 10, (0, 0.05, -0.02), color="#3E6B48")
    parts.append(pad)
    return root("frog", [join(parts, "frog_mesh")])


# ---------------------------------------------------------------- gothic

STONE, STONE_D, LEAD, GLASS = "#C9C2B6", "#A69E92", "#5E6470", "#2E3A6B"


def pointed_arch(span, thick=0.12, depth=0.2, segs=6, loc=(0, 0, 0), color=STONE):
    """Equilateral (two-centred) Gothic arch built from short blocks, springing at loc."""
    parts = []
    r = span
    for side in (-1, 1):
        cx = -side * span / 2  # each arc is centred on the opposite springing point
        for i in range(segs):
            a0 = math.radians(i * 60 / segs)
            a1 = math.radians((i + 1) * 60 / segs)
            p0 = Vector((cx + side * r * math.cos(a0), 0, r * math.sin(a0)))
            p1 = Vector((cx + side * r * math.cos(a1), 0, r * math.sin(a1)))
            mid = (p0 + p1) / 2
            seg = cube((thick, depth, (p1 - p0).length + thick * 0.5), (mid.x + loc[0], loc[1], mid.z + loc[2]), color=color)
            seg.rotation_mode = "QUATERNION"
            seg.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((p1 - p0).normalized())
            apply_tf(seg)
            parts.append(seg)
    return parts


def lancet(w, h, loc, facing="y", color=GLASS):
    """A tall pointed window: a slab plus a triangular head, set into a wall."""
    x, y, z = loc
    if facing == "y":
        slab = cube((w, 0.06, h), (x, y, z + h / 2), color=color)
        top = cone(w * 0.72, 0, w * 0.9, 4, (x, y, z + h + w * 0.3), rot=(0, 0, math.pi / 4), color=color, scale=(1, 0.08, 1))
    else:
        slab = cube((0.06, w, h), (x, y, z + h / 2), color=color)
        top = cone(w * 0.72, 0, w * 0.9, 4, (x, y, z + h + w * 0.3), rot=(0, 0, math.pi / 4), color=color, scale=(0.08, 1, 1))
    return [slab, top]


def prism(length, width, height, loc, along="y", color=LEAD):
    """Gable roof: a triangular prism whose ridge runs along `along`, base at loc[2]."""
    x, y, z = loc
    hl, hw = length / 2, width / 2
    if along == "y":
        verts = [(x - hw, y - hl, z), (x + hw, y - hl, z), (x, y - hl, z + height),
                 (x - hw, y + hl, z), (x + hw, y + hl, z), (x, y + hl, z + height)]
    else:
        verts = [(x - hl, y - hw, z), (x - hl, y + hw, z), (x - hl, y, z + height),
                 (x + hl, y - hw, z), (x + hl, y + hw, z), (x + hl, y, z + height)]
    faces = [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
    me = bpy.data.meshes.new("prism")
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new("prism", me)
    bpy.context.scene.collection.objects.link(o)
    return finish(o, mat(color))


def cathedral():
    parts = []
    L, W, H = 6.0, 1.7, 2.4           # nave length (y), width (x), wall height
    parts.append(cube((W, L, H), (0, 0.4, H / 2), color=STONE))
    parts.append(prism(L, W + 0.1, 1.2, (0, 0.4, H)))
    for sx in (-1, 1):  # aisles
        parts.append(cube((0.8, L - 0.6, 1.3), (sx * (W / 2 + 0.4), 0.5, 0.65), color=STONE_D))
        parts.append(cube((0.86, L - 0.6, 0.06), (sx * (W / 2 + 0.4), 0.5, 1.33), color=LEAD))
    # transept + its roof
    parts.append(cube((4.6, 1.5, H), (0, 1.6, H / 2), color=STONE))
    parts.append(prism(4.6, 1.6, 1.1, (0, 1.6, H), along="x"))
    # apse
    parts.append(cyl(W / 2 + 0.1, H, 8, (0, 3.45, H / 2), color=STONE))
    parts.append(cone(W / 2 + 0.25, 0, 1.0, 8, (0, 3.45, H + 0.5), color=LEAD))
    # crossing tower + spire
    parts.append(cyl(0.45, 1.2, 8, (0, 1.6, H + 1.3), color=STONE_D))
    parts.append(cone(0.5, 0, 3.2, 8, (0, 1.6, H + 3.5), color=LEAD))
    # west front: twin towers with spires and pinnacles
    for sx in (-1, 1):
        tx = sx * 1.25
        parts.append(cube((1.05, 1.05, 4.4), (tx, -2.85, 2.2), color=STONE))
        parts.append(cube((1.15, 1.15, 0.15), (tx, -2.85, 4.45), color=STONE_D))
        parts.append(cone(0.62, 0, 2.6, 8, (tx, -2.85, 5.8), color=STONE_D))
        for px in (-0.48, 0.48):
            for py in (-0.48, 0.48):
                parts.append(cone(0.09, 0, 0.6, 4, (tx + px, -2.85 + py, 4.8), color=STONE_D))
        parts += lancet(0.22, 1.0, (tx, -3.39, 2.6))
    parts.append(cube((1.5, 0.7, H + 0.6), (0, -2.75, (H + 0.6) / 2), color=STONE))   # facade between towers
    parts.append(prism(0.7, 1.5, 0.9, (0, -2.75, H + 0.6), color=STONE))
    # rose window with tracery spokes
    parts.append(cyl(0.5, 0.06, 12, (0, -3.11, 2.15), rot=(math.pi / 2, 0, 0), color="#6B3FA0"))
    parts.append(cyl(0.2, 0.08, 8, (0, -3.13, 2.15), rot=(math.pi / 2, 0, 0), color="#E0A030"))
    for i in range(8):
        a = i / 8 * math.pi
        parts.append(cube((0.04, 0.09, 0.98), (0, -3.14, 2.15), rot=(0, a, 0), color=STONE_D))
    # west portal: pointed arch over a dark door
    parts.append(cube((0.7, 0.1, 0.9), (0, -3.13, 0.45), color="#2B2118"))
    parts.append(cone(0.5, 0, 0.55, 4, (0, -3.12, 1.1), rot=(0, 0, math.pi / 4), color="#2B2118", scale=(1, 0.12, 1)))
    parts += pointed_arch(0.9, loc=(0, -3.2, 0.9), thick=0.1, depth=0.15, color=STONE_D)
    # clerestory lancets + flying buttresses along the nave
    for i in range(5):
        y = -1.9 + i * 1.0
        if abs(y - 1.6) < 0.8:
            continue
        for sx in (-1, 1):
            parts += lancet(0.22, 0.7, (sx * (W / 2 + 0.02), y, 1.45), facing="x")
            pier_x = sx * (W / 2 + 1.25)
            parts.append(cube((0.28, 0.28, 1.9), (pier_x, y, 0.95), color=STONE_D))
            parts.append(cone(0.16, 0, 0.55, 4, (pier_x, y, 2.15), color=STONE_D))
            parts.append(limb((pier_x, y, 1.75), (sx * (W / 2), y, H - 0.2), 0.06, 4, STONE_D))
    return root("cathedral", [join(parts, "cathedral_mesh")])


def gothic_portal():
    parts = [cube((3.0, 1.0, 0.25), (0, 0, 0.12), color=STONE_D),       # steps
             cube((2.6, 0.8, 0.2), (0, 0.05, 0.33), color=STONE)]
    span = 1.6
    for sx in (-1, 1):
        for dx, r in ((0, 0.11), (0.14, 0.08), (-0.14, 0.08)):       # clustered columns
            parts.append(cyl(r, 2.0, 6, (sx * (span / 2 + 0.12) + dx, 0, 1.43), color=STONE))
        parts.append(cube((0.5, 0.4, 0.14), (sx * (span / 2 + 0.12), 0, 2.48), color=STONE_D))   # capital
        parts.append(cube((0.5, 0.4, 0.16), (sx * (span / 2 + 0.12), 0, 0.5), color=STONE_D))    # base
    for k, off in enumerate((0, 0.18, 0.36)):                         # stepped archivolts
        parts += pointed_arch(span + 0.3 + off * 2, loc=(0, -off * 0.6, 2.55), thick=0.11, depth=0.22,
                              color=STONE if k % 2 == 0 else STONE_D)
    parts.append(cube((span - 0.1, 0.1, 2.1), (0, 0.15, 1.48), color="#3B2A20"))     # doors
    parts.append(cyl(0.32, 0.08, 10, (0, 0.1, 3.05), rot=(math.pi / 2, 0, 0), color="#6B3FA0"))   # small rose above the doors
    parts.append(cube((0.04, 0.12, 2.0), (0, 0.09, 1.45), color="#1D1612"))
    parts.append(cone(0.35, 0, 1.4, 4, (0, -0.1, 4.75), color=STONE_D))               # gable pinnacle
    for sx in (-1, 1):
        parts.append(cone(0.14, 0, 0.9, 4, (sx * 1.35, 0, 3.0), color=STONE_D))
    return root("gothic_portal", [join(parts, "gothic_portal_mesh")])


def gargoyle():
    G, D = "#7D7A85", "#5E5B66"
    parts = [
        cube((1.0, 1.2, 0.5), (0, 0.1, 0.25), color=STONE_D),                       # plinth
        ico(0.42, 1, (0, 0.15, 0.95), scale=(0.9, 1.1, 1.0), color=G, jitter=0.04),   # crouched body
        ico(0.3, 1, (0, -0.35, 1.3), scale=(1, 1.1, 0.95), color=G, jitter=0.03),     # head
        cone(0.16, 0.06, 0.4, 5, (0, -0.65, 1.22), rot=(math.radians(100), 0, 0), color=G),  # snout
        cone(0.09, 0, 0.2, 4, (0, -0.72, 1.12), rot=(math.radians(150), 0, 0), color="#EDE7DA"),  # fang
        ico(0.05, 1, (-0.13, -0.6, 1.42), color="#E0A030"),
        ico(0.05, 1, (0.13, -0.6, 1.42), color="#E0A030"),
        cone(0.12, 0.05, 0.6, 5, (0, 0.65, 0.75), rot=(math.radians(-70), 0, 0), color=D),  # tail
    ]
    for sx in (-1, 1):
        parts += [
            cone(0.07, 0, 0.35, 4, (sx * 0.18, -0.25, 1.62), rot=(math.radians(-25), sx * 0.4, 0), color=D),  # horns
            limb((sx * 0.25, -0.2, 0.9), (sx * 0.3, -0.45, 0.52), 0.08, 5, G),     # front legs
            ico(0.09, 1, (sx * 0.3, -0.5, 0.52), scale=(1, 1.4, 0.5), color=D),
            ico(0.2, 1, (sx * 0.33, 0.35, 0.65), scale=(0.7, 1.2, 0.8), color=G),  # haunches
            cone(0.2, 0, 0.7, 4, (sx * 0.42, 0.3, 1.3), rot=(0.5, sx * 0.6, 0), color=D, scale=(1, 0.25, 1)),  # folded wings
            cone(0.16, 0, 0.55, 4, (sx * 0.45, 0.5, 1.15), rot=(0.9, sx * 0.6, 0), color=D, scale=(1, 0.25, 1)),
        ]
    return root("gargoyle", [join(parts, "gargoyle_mesh")])


# ---------------------------------------------------------------- diorama


def island_base(radius=3.0, pond=(1.2, 0.9), top_color="#6FA34F"):
    top = cyl(radius, 0.3, 6, (0, 0, -0.15), color=top_color, jitter=0.0)
    dirt = cone(radius * 0.98, radius * 0.35, 1.6, 6, (0, 0, -1.1), rot=(math.pi, 0, 0), color="#7A4E2D", jitter=0.08)
    dirt2 = cone(radius * 0.5, 0.1, 0.9, 6, (0.4, 0.2, -2.2), rot=(math.pi, 0, 0.5), color="#5C3A22", jitter=0.06)
    kids = [join([top, dirt, dirt2], "island_ground")]
    if pond:
        kids.append(cyl(0.8, 0.05, 6, (pond[0], pond[1], 0.01), rot=(0, 0, 0.3), color="#5BA4CF"))
    return root("island_base", kids)


def scatter(parts, rnd, make, n, rmin, rmax, keep_out, seed0):
    """Drop n small things on the island, skipping anything within keep_out circles (x, y, r)."""
    done = 0
    for _ in range(n * 20):
        if done == n:
            break
        a, rr = rnd.random() * math.tau, rnd.uniform(rmin, rmax)
        x, y = math.cos(a) * rr, math.sin(a) * rr
        if any(math.hypot(x - kx, y - ky) < kr for kx, ky, kr in keep_out):
            continue
        parts.append(place(make(seed0 + done), (x, y, 0), a))
        keep_out.append((x, y, 0.18))
        done += 1


def diorama():
    """Nature island: every animal and plant. Trees keep at least 0.2 between canopies."""
    pond = (1.35, -1.05)
    parts = [island_base(pond=pond)]
    rnd = random.Random(3)
    trees = [  # (builder, x, y, canopy radius)
        (lambda: pine(1, 1.2), 2.0, 0.95, 0.66),
        (lambda: pine(2, 0.95), 0.85, 2.05, 0.52),
        (lambda: oak(3, 1.0), -1.05, 1.75, 0.8),
        (lambda: birch(4, 1.0), -2.15, 0.35, 0.4),
    ]
    for i, (mk, x, y, cr) in enumerate(trees):
        for mk2, x2, y2, cr2 in trees[i + 1:]:
            assert math.hypot(x - x2, y - y2) > cr + cr2 + 0.2, "trees touch"
        parts.append(place(mk(), (x, y, 0), 0))
    animals = [  # (builder, x, y, rot, scale, footprint)
        (fox, -0.95, -0.55, 0.6, 0.55, 0.45),
        (deer, 0.3, -0.05, -0.4, 0.55, 0.5),
        (rabbit, -0.25, -1.65, -0.3, 0.45, 0.3),
        (hedgehog, -1.85, -1.0, 0.8, 0.45, 0.3),
        (owl, 0.0, 1.0, 0.2, 0.42, 0.35),
    ]
    for mk, x, y, rz, sc, _ in animals:
        parts.append(place(mk(), (x, y, 0), rz, sc))
    parts.append(place(frog(), (pond[0], pond[1], 0.03), 0.9, 0.36))
    parts.append(place(bee(), (-0.6, 0.3, 1.45), 1.0, 0.5))
    parts.append(place(rock(5, 0.9), (2.25, -0.35, 0), 0.2))
    parts.append(place(mushroom(7, 1.0), (-1.4, -1.85, 0), 0))
    parts.append(place(mushroom(8, 0.7, "#F2A900"), (-1.1, -2.1, 0), 0))
    keep = [(x, y, cr + 0.1) for _, x, y, cr in trees] + [(a[1], a[2], a[5]) for a in animals]
    keep += [(pond[0], pond[1], 0.95), (2.25, -0.35, 0.5), (-1.25, -2.0, 0.3)]
    petals = ["#FF7B54", "#FFFFFF", "#B48CF2", "#FF4FA3"]
    scatter(parts, rnd, lambda sd: flower(sd, 0.8, rnd.choice(petals)), 14, 0.6, 2.4, keep, 20)
    scatter(parts, rnd, lambda sd: grass(sd, 1.0), 18, 0.4, 2.5, keep, 40)
    return root("diorama", parts)


def gothic_island():
    """Architecture island: the cathedral, the portal and a gargoyle, with a paved path."""
    parts = [island_base(pond=None, top_color="#8FB878")]
    parts.append(place(cathedral(), (0.45, 0.55, 0), 0, 0.38))
    parts.append(place(gothic_portal(), (-1.55, -0.9, 0), 0.35, 0.32))
    parts.append(place(gargoyle(), (1.55, -1.45, 0), -0.5, 0.42))
    for i in range(6):  # stepping stones from the front edge to the west front
        x, y = 0.45 + math.sin(i * 1.3) * 0.12, -2.2 + i * 0.3
        parts.append(cyl(0.16, 0.04, 6, (x, y, 0.02), rot=(0, 0, i), color="#C9C2B6"))
    parts.append(place(pine(11, 0.8), (-1.9, 1.3, 0), 0))
    parts.append(place(pine(12, 0.65), (2.3, -0.2, 0), 0))
    return root("gothic_island", parts)


def island():
    """An empty island: the next project goes here."""
    return root("island", [island_base(pond=None)])


def apiary():
    """Two hives, a skep, a flower meadow and a few bees on a hex island."""
    parts = [island_base(2.6)]
    parts.append(place(hive(), (-0.9, 0.6, 0), 0.3, 0.6))
    parts.append(place(hive(), (0.5, 1.2, 0), -0.2, 0.6))
    parts.append(place(skep(), (1.5, -0.3, 0), 0.5, 0.5))
    parts.append(place(birch(31, 1.1), (-1.8, -0.5, 0), 0))
    parts.append(place(oak(32, 0.9), (1.7, 1.2, 0), 0))
    rnd = random.Random(5)
    petals = ["#B48CF2", "#B48CF2", "#FFFFFF", "#FF7B54", "#FFC53D"]
    for i in range(26):
        a, rr = rnd.random() * math.tau, rnd.uniform(0.5, 2.3)
        parts.append(place(flower(60 + i, 0.75, rnd.choice(petals)), (math.cos(a) * rr, math.sin(a) * rr - 0.4, 0), a))
    for i in range(6):
        b = bee(animate=False)
        parts.append(place(b, (rnd.uniform(-1.6, 1.6), rnd.uniform(-1.6, 1.0), rnd.uniform(0.9, 1.8)), rnd.random() * 6, 0.35))
    return root("apiary", parts)


# ---------------------------------------------------------------- scene / io


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    s = bpy.context.scene
    s.render.fps = 24
    try:
        s.render.engine = "BLENDER_EEVEE"
    except TypeError:
        s.render.engine = "BLENDER_EEVEE_NEXT"
    s.view_settings.view_transform = "Standard"
    s.render.film_transparent = True
    try:
        s.eevee.taa_render_samples = 32
    except Exception:
        pass
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.9, 0.93, 1.0, 1)
    bg.inputs["Strength"].default_value = 0.55
    s.world = w
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3.2
    sun.angle = math.radians(8)
    so = bpy.data.objects.new("sun", sun)
    so.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))
    s.collection.objects.link(so)


def export(r, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in all_children(r):
        o.select_set(True)
    loc = r.location.copy()
    r.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_MODELS, f"{name}.glb"), export_format="GLB",
                              use_selection=True, export_apply=True, export_animations=True,
                              export_yup=True)
    r.location = loc
    print("exported", name)


def bbox(r):
    pts = []
    for o in all_children(r):
        if o.type == "MESH":
            pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


def frame_camera(r, size=900, pad=0.78):
    bpy.context.view_layer.update()
    mn, mx = bbox(r)
    c = (mn + mx) / 2
    span = max((mx - mn).length, 0.5)
    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.ortho_scale = span * pad
    co = bpy.data.objects.new("cam", cam)
    bpy.context.scene.collection.objects.link(co)
    d = Vector((0, -1, 0.62)).normalized() * span * 3
    d.rotate(__import__("mathutils").Euler((0, 0, math.radians(-30))))
    co.location = c + d
    co.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    cam.clip_end = span * 10
    s = bpy.context.scene
    s.camera = co
    s.render.resolution_x = s.render.resolution_y = size
    return co


def still(r, name):
    frame_camera(r)
    s = bpy.context.scene
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.render.filepath = os.path.join(OUT_RENDERS, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("still", name)


def turntable(r, name, frames=96, size=720):
    frame_camera(r, size=size, pad=1.05)
    s = bpy.context.scene
    s.frame_start, s.frame_end = 1, frames
    r.rotation_euler = (0, 0, 0)
    r.keyframe_insert("rotation_euler", frame=1)
    r.rotation_euler = (0, 0, math.tau)
    r.keyframe_insert("rotation_euler", frame=frames + 1)
    try:
        for fc in r.animation_data.action.fcurves:
            for k in fc.keyframe_points:
                k.interpolation = "LINEAR"
    except Exception:
        pass
    # Blender 5 layered actions: fall back to frame-by-frame driving
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    d = os.path.join(OUT_FRAMES, name)
    os.makedirs(d, exist_ok=True)
    for f in range(1, frames + 1):
        s.frame_set(f)
        r.rotation_euler = (0, 0, (f - 1) / frames * math.tau)
        s.render.filepath = os.path.join(d, f"{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("turntable", name)


ASSETS = {
    "fox": fox, "deer": deer, "bee": bee, "hive": hive, "skep": skep, "honeycomb": honeycomb,
    "pine": lambda: pine(1, 1.2), "oak": lambda: oak(3, 1.1), "birch": lambda: birch(4, 1.0),
    "rock": lambda: rock(5, 1.0), "mushroom": lambda: mushroom(7, 1.0),
    "flower": lambda: flower(9, 1.0), "diorama": diorama,
    "rabbit": rabbit, "hedgehog": hedgehog, "owl": owl, "frog": frog, "apiary": apiary,
    "cathedral": cathedral, "gothic_portal": gothic_portal, "gargoyle": gargoyle,
    "gothic_island": gothic_island, "island": island,
}
TURNTABLES = ["diorama", "fox", "deer", "bee", "hive", "skep", "rabbit", "hedgehog", "owl", "frog", "apiary", "cathedral", "gothic_portal", "gargoyle", "gothic_island"]

for name, fn in ASSETS.items():
    if ONLY and name not in ONLY:
        continue
    reset()
    r = fn()
    if "export" in MODES:
        export(r, name)
    if "stills" in MODES:
        still(r, name)
    if "turntables" in MODES and name in TURNTABLES:
        turntable(r, name)
print("DONE")
