"""Rebuild the website's generative pieces as real TouchDesigner networks.

Run inside TouchDesigner: open the Textport (Alt+T) and run
    exec(open(r'C:/path/to/build_networks.py').read())

It creates /project1/site_pieces with five small networks:
  terrain     grid SOP -> noise SOP, rendered flat-shaded, mouse + audio driven
  feedback    circle TOP painted by the mouse into a zoom/rotate/hue feedback loop
  flowfield   noise-driven particle-ish point cloud (noise SOP on many points)
  instancing  a gem instanced over a noisy grid
  mosaic      webcam -> GLSL TOP hex mosaic

Parameter names follow TouchDesigner 2023+. Anything that does not exist in your build is skipped
and listed at the end instead of stopping the script.
"""

skipped = []


def setp(o, **pars):
    for k, v in pars.items():
        try:
            p = getattr(o.par, k)
            if isinstance(v, str) and v.startswith("="):
                p.expr = v[1:]
            else:
                p.val = v
        except Exception:
            skipped.append(f"{o.path}.par.{k}")


def make(parent, optype, name, x, y, **pars):
    o = parent.create(optype, name)
    o.nodeX, o.nodeY = x, y
    setp(o, **pars)
    return o


def wire(a, b, index=0):
    a.outputConnectors[0].connect(b.inputConnectors[index])


root = op("/project1")
old = root.op("site_pieces")
if old:
    old.destroy()
site = make(root, baseCOMP, "site_pieces", 0, 0)

# ---------------------------------------------------------------- shared inputs
inputs = make(site, baseCOMP, "inputs", -400, 0)
mouse = make(inputs, mouseinCHOP, "mouse1", 0, 0)
audio = make(inputs, audiodevinCHOP, "audiodevin1", 0, -150)
level = make(inputs, analyzeCHOP, "level", 150, -150, function="rmspower")
wire(audio, level)
lvl = make(inputs, nullCHOP, "audio_level", 300, -150)
wire(level, lvl)
LEVEL = "op('/project1/site_pieces/inputs/audio_level')[0]"
MX = "op('/project1/site_pieces/inputs/mouse1')['tx']"
MY = "op('/project1/site_pieces/inputs/mouse1')['ty']"


def render_rig(comp, geo, x=600):
    cam = make(comp, cameraCOMP, "cam1", x, 0, tx=0, ty=14, tz=24, rx=-28)
    light = make(comp, lightCOMP, "light1", x, -150, tx=6, ty=12, tz=4)
    r = make(comp, renderTOP, "render1", x + 200, 0, resolutionw=1280, resolutionh=720)
    setp(r, camera=cam.name, geometry=geo.name, lights=light.name)
    out = make(comp, nullTOP, "out1", x + 400, 0)
    wire(r, out)
    return out


# ---------------------------------------------------------------- 1. terrain
t = make(site, baseCOMP, "terrain", 0, 200)
geo = make(t, geometryCOMP, "geo1", 300, 0)
for c in list(geo.children):
    c.destroy()
grid = make(geo, gridSOP, "grid1", 0, 0, rows=46, cols=46, sizex=60, sizey=60, orient="zx")
noise = make(geo, noiseSOP, "noise1", 150, 0, period=14, amp=f"=4 * (1 + {LEVEL} * 2.5)", tz="=absTime.seconds * 0.15")
facet = make(geo, facetSOP, "facet1", 300, 0, unique=True, compute=True)
wire(grid, noise)
wire(noise, facet)
facet.render = True
facet.display = True
mat = make(t, phongMAT, "flat1", 300, -150, diffr=0.36, diffg=0.9, diffb=0.88)
setp(geo, material=mat.name)
render_rig(t, geo)

# ---------------------------------------------------------------- 2. feedback
f = make(site, baseCOMP, "feedback", 0, 400)
brush = make(f, circleTOP, "brush", 0, 0, resolutionw=1280, resolutionh=720, radiusx=0.06, radiusy=0.06,
             centerx=f"={MX}", centery=f"={MY}", fillcolorr=0.36, fillcolorg=0.25, fillcolorb=0.85)
fb = make(f, feedbackTOP, "feedback1", 0, -150)
xf = make(f, transformTOP, "zoomrot", 150, -150, sx=1.012, sy=1.012, rotate=0.5)
decay = make(f, levelTOP, "decay", 300, -150, opacity=0.975)
hue = make(f, hsvadjustTOP, "hue", 450, -150, hueoffset=2)
comp = make(f, compositeTOP, "comp1", 300, 0, operand="maximum")
wire(brush, fb)
wire(fb, xf)
wire(xf, decay)
wire(decay, hue)
wire(brush, comp, 0)
hue.outputConnectors[0].connect(comp.inputConnectors[1]) if len(comp.inputConnectors) > 1 else wire(hue, comp)
setp(fb, top=comp.name)
out = make(f, nullTOP, "out1", 450, 0)
wire(comp, out)

# ---------------------------------------------------------------- 3. flow field (points pushed by noise)
p = make(site, baseCOMP, "flowfield", 0, 600)
pg = make(p, geometryCOMP, "geo1", 300, 0)
for c in list(pg.children):
    c.destroy()
pts = make(pg, gridSOP, "points", 0, 0, rows=140, cols=140, sizex=20, sizey=12, surftype="points")
pn = make(pg, noiseSOP, "flow", 150, 0, period=3, amp=f"=1.5 + {LEVEL} * 4", tz="=absTime.seconds * 0.08", type="sparse")
wire(pts, pn)
pn.render = pn.display = True
render_rig(p, pg)

# ---------------------------------------------------------------- 4. instancing
i = make(site, baseCOMP, "instancing", 0, 800)
src = make(i, gridSOP, "grid_pts", 0, 0, rows=22, cols=22, sizex=22, sizey=22, orient="zx")
ns = make(i, noiseSOP, "heights", 150, 0, period=8, amp=f"=2.5 * (1 + {LEVEL} * 3)", tz="=absTime.seconds * 0.2")
wire(src, ns)
ig = make(i, geometryCOMP, "geo1", 300, 0)
for c in list(ig.children):
    c.destroy()
gem = make(ig, sphereSOP, "gem", 0, 0, type="polysphere", freq=1, radx=0.42, rady=0.42, radz=0.42)
gem.render = gem.display = True
setp(ig, instancing=True, instanceop=ns.path, instancetx="P(0)", instancety="P(1)", instancetz="P(2)")
setp(ig, material=make(i, phongMAT, "flat1", 300, -150, diffr=1, diffg=0.31, diffb=0.64).name)
render_rig(i, ig)

# ---------------------------------------------------------------- 5. hex mosaic
m = make(site, baseCOMP, "mosaic", 0, 1000)
cam_in = make(m, videodevinTOP, "videodevin1", 0, 0)
shader = make(m, textDAT, "hex_pixel", 0, -150)
shader.text = """
uniform float uCells;
uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2;
out vec4 fragColor;
vec3 pal(float t){ t = fract(t) * 3.0; vec3 a = t < 1.0 ? uC0 : t < 2.0 ? uC1 : uC2; vec3 b = t < 1.0 ? uC1 : t < 2.0 ? uC2 : uC0; return mix(a, b, smoothstep(0.0, 1.0, fract(t))); }
vec4 hexCoords(vec2 uv){ const vec2 r = vec2(1.0, 1.732); vec2 h = r * 0.5; vec2 a = mod(uv, r) - h; vec2 b = mod(uv - h, r) - h; vec2 gv = dot(a,a) < dot(b,b) ? a : b; return vec4(gv, uv - gv); }
void main(){
  vec2 res = uTD2DInfos[0].res.zw; vec2 asp = vec2(res.x / res.y, 1.0);
  vec2 uv = vUV.st * asp * uCells / asp.x; vec4 hc = hexCoords(uv);
  vec2 c = hc.zw / (uCells / asp.x) / asp;
  float lum = dot(texture(sTD2DInputs[0], vec2(1.0 - c.x, c.y)).rgb, vec3(0.299, 0.587, 0.114));
  vec2 p = abs(hc.xy); float d = max(dot(p, normalize(vec2(1.0, 1.732))), p.x);
  vec3 col = pal(lum * 0.8) * (0.75 + 0.35 * smoothstep(0.5, 0.0, d));
  fragColor = TDOutputSwizzle(vec4(mix(col, vec3(0.086, 0.071, 0.169), smoothstep(0.42, 0.44, d)), 1.0));
}
"""
g = make(m, glslTOP, "glsl1", 200, 0, pixeldat=shader.name, resolutionw=1280, resolutionh=720, outputresolution="custom")
wire(cam_in, g)
setp(g, vec0name="uCells", vec0valuex=48,
     vec1name="uC0", vec1valuex=0.17, vec1valuey=0.13, vec1valuez=0.09,
     vec2name="uC1", vec2valuex=0.95, vec2valuey=0.66, vec2valuez=0.0,
     vec3name="uC2", vec3valuex=1.0, vec3valuey=0.96, vec3valuez=0.84)
out = make(m, nullTOP, "out1", 400, 0)
wire(g, out)

print("site_pieces built in /project1/site_pieces")
if skipped:
    print("Skipped parameters not found in this TouchDesigner build:")
    for s in skipped:
        print("  ", s)
