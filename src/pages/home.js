// Home: a big low-poly planet. Landmarks on it are the navigation.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat, tween, lathePot } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { SimplexNoise } from "three/addons/math/SimplexNoise.js";
import { mountNav, reducedMotion, go as navigate, pageColor } from "../shared/ui.js";

mountNav();

const R = 10;
const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const renderer = setupRenderer(canvas, { alpha: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
camera.position.set(0, 9, 30);

const labels = new CSS2DRenderer();
labels.domElement.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:4";
stage.append(labels.domElement);


const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = R * 1.45;
controls.maxDistance = 60;
controls.autoRotate = !reducedMotion;
controls.autoRotateSpeed = 0.4;
controls.rotateSpeed = 0.5;
let flying = false;
autoResize(renderer, camera, (w, h) => {
  labels.setSize(w, h);
  // Keep the planet huge: on narrow screens pull the camera back so it still mostly fits.
  const wide = w / h > 1.1;
  const fitDist = wide ? 39 : 52;
  if (!flying) camera.position.setLength(fitDist);
  // Push the planet right on wide screens so the headline sits on sky, not land.
  if (wide) camera.setViewOffset(w, h, -w * 0.1, 0, w, h);
  else camera.setViewOffset(w, h, 0, h * 0.14, w, h); // phones: lift the planet above the headline
  controls.maxDistance = fitDist * 1.4;
});

// ---------------------------------------------------------------- light + sky
const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1.2);
const sun = new THREE.DirectionalLight(0xffffff, 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 80 });
sun.shadow.normalBias = 0.03;
scene.add(hemi, sun, sun.target);

const starGeo = new THREE.BufferGeometry();
{
  const p = [];
  for (let i = 0; i < 900; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(150 + Math.random() * 60);
    p.push(v.x, v.y, v.z);
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: true, transparent: true, opacity: 0 }));
scene.add(stars);

// ---------------------------------------------------------------- palettes
const PALETTES = {
  earth: { deep: "#2F6690", shallow: "#3A86C8", sand: "#E6C79C", grass: "#7FB069", forest: "#4F8A4B", rock: "#8A817C", snow: "#F4F4F4" },
};

// ---------------------------------------------------------------- planet
const planet = new THREE.Group();
scene.add(planet);
let planetMesh, oceanMesh, scatter = new THREE.Group(), landmarkGroup = new THREE.Group();
planet.add(scatter, landmarkGroup);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let noise, P, terrain;
function elevation(n) {
  // fbm on the unit sphere, roughly in [-1, 1]
  let e = 0, amp = 1, f = 1.1, norm = 0;
  for (let i = 0; i < 4; i++) {
    e += amp * noise.noise3d(n.x * f, n.y * f, n.z * f);
    norm += amp; amp *= 0.5; f *= 2.1;
  }
  return e / norm;
}

function radiusAt(e) {
  const { sea, height } = terrain;
  return e < sea ? R : R + (e - sea) * height * 4.2;
}

function biome(e) {
  const s = terrain.sea;
  if (e < s - 0.18) return "deep";
  if (e < s) return "shallow";
  if (e < s + 0.04) return "sand";
  if (e < s + 0.2) return "grass";
  if (e < s + 0.34) return "forest";
  if (e < s + 0.46) return "rock";
  return "snow";
}

function buildPlanet() {
  if (planetMesh) { planet.remove(planetMesh, oceanMesh); planetMesh.geometry.dispose(); oceanMesh.geometry.dispose(); }
  const geo = new THREE.IcosahedronGeometry(1, 22);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3(), c = new THREE.Color();
  const elev = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    elev[i] = elevation(v);
    v.multiplyScalar(radiusAt(elev[i]));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  for (let i = 0; i < pos.count; i += 3) {
    const e = (elev[i] + elev[i + 1] + elev[i + 2]) / 3;
    c.set(P[biome(e)]);
    // tiny per-face value jitter makes facets read without lighting
    const j = 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.06;
    for (let k = 0; k < 3; k++) { colors[(i + k) * 3] = c.r * j; colors[(i + k) * 3 + 1] = c.g * j; colors[(i + k) * 3 + 2] = c.b * j; }
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  planetMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
  planetMesh.receiveShadow = true;
  planetMesh.castShadow = true;
  planetMesh.userData.elev = elev;

  // animated water shell just above sea level
  const og = new THREE.IcosahedronGeometry(R + 0.08, 14);
  og.userData.base = og.attributes.position.array.slice();
  oceanMesh = new THREE.Mesh(og, new THREE.MeshStandardMaterial({
    color: P.shallow, flatShading: true, transparent: true, opacity: 0.55, roughness: 0.3, metalness: 0.1,
  }));
  planet.add(planetMesh, oceanMesh);
}

function animateOcean(t) {
  const g = oceanMesh.geometry, a = g.attributes.position, b = g.userData.base;
  for (let i = 0; i < a.count; i++) {
    const x = b[i * 3], y = b[i * 3 + 1], z = b[i * 3 + 2];
    const k = 1 + Math.sin(t * 1.2 + x * 0.9 + y * 0.7) * 0.004 + Math.cos(t * 0.9 + z * 1.1) * 0.004;
    a.setXYZ(i, x * k, y * k, z * k);
  }
  a.needsUpdate = true;
  g.computeVertexNormals();
}

// ---------------------------------------------------------------- scatter (instanced Blender trees/rocks)
const up = new THREE.Vector3(0, 1, 0);
function surfacePoint(dir) {
  const e = elevation(dir);
  return { e, p: dir.clone().multiplyScalar(radiusAt(e)), b: biome(e) };
}

function orientOn(obj, dir, p, scale, spin) {
  obj.position.copy(p);
  obj.quaternion.setFromUnitVectors(up, dir);
  obj.rotateY(spin);
  obj.scale.setScalar(scale);
}

async function instanced(name, transforms) {
  const src = await loadModel(name);
  src.updateMatrixWorld(true);
  const out = new THREE.Group();
  const m = new THREE.Matrix4(), base = new THREE.Object3D();
  src.traverse(o => {
    if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, transforms.length);
    im.castShadow = true; im.receiveShadow = true;
    transforms.forEach((t, i) => {
      orientOn(base, t.dir, t.p, t.s, t.spin);
      base.updateMatrix();
      m.multiplyMatrices(base.matrix, o.matrixWorld);
      im.setMatrixAt(i, m);
    });
    out.add(im);
  });
  return out;
}

async function buildScatter(seed) {
  planet.remove(scatter);
  scatter = new THREE.Group();
  planet.add(scatter);
  const rand = rng(seed * 7 + 1);
  const sets = { pine: [], oak: [], birch: [], rock: [], flower: [] };
  const dir = new THREE.Vector3();
  for (let i = 0; i < 1400; i++) {
    dir.randomDirection();
    dir.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    const s = surfacePoint(dir);
    if (landmarkDirs.some(d => d.angleTo(dir) < 0.16)) continue;
    const t = { dir: dir.clone(), p: s.p, spin: rand() * 6.28 };
    const r = rand();
    if (s.b === "forest" && r < 0.55) sets[r < 0.35 ? "pine" : "oak"].push({ ...t, s: 0.32 + rand() * 0.2 });
    else if (s.b === "grass" && r < 0.14) sets[r < 0.05 ? "birch" : r < 0.1 ? "oak" : "flower"].push({ ...t, s: r < 0.1 ? 0.3 + rand() * 0.12 : 0.6 });
    else if (s.b === "rock" && r < 0.22) sets[r < 0.12 ? "rock" : "pine"].push({ ...t, s: 0.32 + rand() * 0.25 });
  }
  const groups = await Promise.all(Object.entries(sets).filter(([, v]) => v.length).map(([k, v]) => instanced(k, v)));
  groups.forEach(g => scatter.add(g));
}

// ---------------------------------------------------------------- landmarks
const LANDMARKS = [
  { key: "about", label: "About me", href: "about.html", pref: new THREE.Vector3(0.3, 0.6, 1) },
  { key: "blender", label: "Blender work", href: "blender.html", pref: new THREE.Vector3(1, 0.2, 0.2) },
  { key: "touch", label: "TouchDesigner", href: "touch.html", pref: new THREE.Vector3(-1, 0.3, 0.1) },
  { key: "bees", label: "Beekeeping", href: "bees.html", pref: new THREE.Vector3(0.1, -0.2, -1) },
  { key: "ceramics", label: "Ceramics", href: "ceramics.html", pref: new THREE.Vector3(-0.5, 0.45, -0.75) },
];
let landmarkDirs = [];
const clickables = [];
const animated = []; // {obj, fn(t)}

function findLand(pref, taken) {
  // Search around the preferred direction for flat grass, away from other landmarks.
  const want = pref.clone().normalize();
  let best = null, bestScore = -Infinity;
  const d = new THREE.Vector3();
  for (let i = 0; i < 2500; i++) {
    d.randomDirection();
    const s = surfacePoint(d);
    if (s.b !== "grass" && s.b !== "sand" && s.b !== "forest") continue;
    if (taken.some(t => t.angleTo(d) < 0.7)) continue;
    if (d.y < -0.15) continue; // keep every landmark on the visible upper half
    const score = d.dot(want) * 2 - Math.abs(s.e - terrain.sea - 0.1) * 4;
    if (score > bestScore) { bestScore = score; best = d.clone(); }
  }
  return best ?? want;
}

function cabin() {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 1), flatMat("#B5651D"));
  wall.position.y = 0.4;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 3), flatMat("#D94A38"));
  roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
  roof.position.y = 1.1; roof.scale.set(1, 1, 1.1);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, 0.05), flatMat("#5C3A22"));
  door.position.set(0, 0.23, 0.51);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.22, 0.05), flatMat("#FFE08A", { emissive: "#FFC53D", emissiveIntensity: 0.6 }));
  win.position.set(-0.38, 0.5, 0.51);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.18), flatMat("#8A817C"));
  chim.position.set(0.32, 1.3, -0.15);
  g.add(wall, roof, door, win, chim);
  const puffs = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), flatMat("#FFFFFF", { transparent: true }));
    g.add(p); puffs.push(p);
  }
  animated.push({ obj: g, fn: t => puffs.forEach((p, i) => {
    const k = (t * 0.35 + i / 4) % 1;
    p.position.set(0.32 + Math.sin(k * 6 + i) * 0.1, 1.6 + k * 1.2, -0.15);
    p.scale.setScalar(0.6 + k * 1.4);
    p.material.opacity = 1 - k;
  }) });
  return g;
}

function screen() {
  const g = new THREE.Group();
  const frame = flatMat("#2A2547");
  for (const x of [-0.8, 0.8]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), frame);
    leg.position.set(x, 0.65, 0);
    g.add(leg);
  }
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 0.12), frame);
  bezel.position.y = 1.75;
  // the picture: a little live shader, like a TouchDesigner output
  const uniforms = { uTime: { value: 0 } };
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.05, 1, 1), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5) * vec2(1.7, 1.0) * 6.0;
        float v = sin(p.x + uTime) + sin(p.y * 1.3 - uTime * 1.2) + sin(length(p) * 1.5 - uTime * 2.0);
        vec3 a = vec3(0.36, 0.25, 0.85), b = vec3(0.24, 0.9, 0.88), c = vec3(1.0, 0.31, 0.64);
        float k = fract(v * 0.25 + uTime * 0.05) * 3.0;
        vec3 col = k < 1.0 ? mix(a, b, k) : k < 2.0 ? mix(b, c, k - 1.0) : mix(c, a, k - 2.0);
        col *= 0.85 + 0.15 * step(0.5, fract(vUv.y * 60.0)); // scanlines
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  pic.position.set(0, 1.75, 0.065);
  g.add(bezel, pic);
  animated.push({ obj: g, fn: t => { uniforms.uTime.value = t; } });
  return g;
}

// Blender: the logo, extruded and faceted. Orange ring with three arms, white eye, blue pupil.
function blenderSpot() {
  const g = new THREE.Group();
  const glow = c => flatMat(c, { emissive: c, emissiveIntensity: 0.45 }); // faces the camera, so keep it lit from any side
  const orange = glow("#E87D0D"), extrude = (shape, depth, m) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 });
    geo.translate(0, 0, -depth / 2);
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    return mesh;
  };
  const ring = new THREE.Shape().absarc(0, 0, 1, 0, Math.PI * 2);
  ring.holes.push(new THREE.Path().absarc(0, 0, 0.62, 0, Math.PI * 2, true));
  const logo = new THREE.Group();
  logo.add(extrude(ring, 0.36, orange));
  // arms: parallel bars leaving the ring to the upper left, rounded tips
  const ang = Math.PI - 0.38, dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  for (const [y, len, w] of [[0.5, 2.0, 0.27], [-0.05, 1.45, 0.23], [-0.55, 0.95, 0.19]]) {
    const sx = -Math.sqrt(Math.max(0, 0.66 - y * y)), sy = y; // start inside the orange ring
    const arm = new THREE.Shape();
    arm.moveTo(sx + nx * w, sy + ny * w);
    arm.lineTo(sx + nx * w + dx * len, sy + ny * w + dy * len);
    arm.absarc(sx + dx * len, sy + dy * len, w, ang + Math.PI / 2, ang - Math.PI / 2, true);
    arm.lineTo(sx - nx * w, sy - ny * w);
    logo.add(extrude(arm, 0.34, orange));
  }
  logo.add(extrude(new THREE.Shape().absarc(0, 0, 0.62, 0, Math.PI * 2), 0.28, glow("#FFFFFF")));
  logo.add(extrude(new THREE.Shape().absarc(0.04, -0.02, 0.36, 0, Math.PI * 2), 0.4, glow("#265787")));
  logo.scale.setScalar(0.85);
  logo.position.y = 2.0;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.2, 6), flatMat("#7A4E2D"));
  post.position.y = 0.6;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.2, 6), flatMat("#8A817C"));
  plinth.position.y = 0.1;
  g.add(logo, post, plinth);
  animated.push({ obj: g, fn: t => { logo.position.y = 2.0 + Math.sin(t * 1.5) * 0.06; logo.lookAt(camera.position); } }); // logo always faces the viewer
  return g;
}

async function beeSpot() {
  const g = new THREE.Group();
  const hive = await loadModel("hive"); hive.scale.setScalar(0.7);
  const skep = await loadModel("skep"); skep.scale.setScalar(0.55); skep.position.set(0.85, 0, 0.35);
  g.add(hive, skep);
  const bees = [];
  for (let i = 0; i < 4; i++) {
    const b = await loadModel("bee"); b.scale.setScalar(0.28); g.add(b); bees.push(b);
  }
  animated.push({ obj: g, fn: t => bees.forEach((b, i) => {
    const a = t * (0.9 + i * 0.2) + i * 1.7;
    b.position.set(Math.cos(a) * (0.9 + i * 0.15), 1.1 + Math.sin(a * 2.3) * 0.25 + i * 0.12, Math.sin(a) * (0.9 + i * 0.15));
    b.rotation.y = -a; // face along the loop (bee model looks down +Z)
    flapWings(b, t + i);
  }) });
  return g;
}

function kilnSpot() {
  // bottle kiln, a wheel and a few pots drying in the sun
  const g = new THREE.Group();
  const kiln = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.75, 1.5, 8), flatMat("#B5532A"));
  kiln.position.y = 0.75;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 0.6, 8), flatMat("#9C4524"));
  neck.position.y = 1.8;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 0.1), flatMat("#2B2118"));
  door.position.set(0, 0.3, 0.62);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.05), flatMat("#FF9E3D", { emissive: "#FF7B1A", emissiveIntensity: 1.2 }));
  glow.position.set(0, 0.28, 0.67);
  g.add(kiln, neck, door, glow);
  const pots = [["vase", "#4F9DA6", 0.85, 0.3], ["bowl", "#E8E2D4", 0.75, 0.75], ["jar", "#F2A900", -0.8, 0.5], ["bud", "#C96A4A", -0.65, 0.95]];
  for (const [shape, c, x, z] of pots) { const p = lathePot(shape, c, 0.5); p.position.set(x, 0, z); g.add(p); }
  const smoke = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), flatMat("#DDD6CC", { transparent: true }));
    g.add(p); smoke.push(p);
  }
  animated.push({ obj: g, fn: t => smoke.forEach((p, i) => {
    const k = (t * 0.3 + i / 3) % 1;
    p.position.set(Math.sin(k * 5 + i) * 0.12, 2.15 + k * 1.3, 0);
    p.scale.setScalar(0.6 + k * 1.6);
    p.material.opacity = 1 - k;
  }) });
  return g;
}

const pins = [];
async function buildLandmarks() {
  planet.remove(landmarkGroup);
  landmarkGroup = new THREE.Group();
  planet.add(landmarkGroup);
  clickables.length = 0; animated.length = 0; pins.length = 0; landmarkDirs = [];
  const builders = { about: cabin, blender: blenderSpot, touch: screen, bees: beeSpot, ceramics: kilnSpot };
  for (const L of LANDMARKS) {
    const dir = findLand(L.pref, landmarkDirs);
    landmarkDirs.push(dir);
    const obj = await builders[L.key]();
    const s = surfacePoint(dir);
    orientOn(obj, dir, s.p.clone().multiplyScalar(0.995), 1, 0);
    obj.userData.landmark = L;
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.landmark = L; clickables.push(o); } });
    // flatten a small plinth so it sits nicely on hills
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.5, 7), flatMat(P.grass));
    pad.position.y = -0.22; pad.receiveShadow = true; pad.userData.landmark = L;
    obj.add(pad); clickables.push(pad);
    landmarkGroup.add(obj);

    const el = document.createElement("button");
    el.className = "pin";
    el.textContent = L.label;
    el.style.pointerEvents = "auto";
    el.addEventListener("click", () => go(L, obj));
    el.addEventListener("pointerenter", () => hot(L));
    el.addEventListener("pointerleave", () => hot(null));
    const pin = new CSS2DObject(el);
    pin.position.set(0, 3.2, 0);
    obj.add(pin);
    pins.push({ el, obj, L });
  }
}

// ---------------------------------------------------------------- interaction
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let hovered = null;
function hot(L) {
  hovered = L;
  pins.forEach(p => p.el.classList.toggle("hot", p.L === L));
  canvas.style.cursor = L ? "pointer" : "";
}
function pick(e) {
  if (!planetMesh) return null;
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects([planetMesh, ...clickables], false)[0];
  return hit?.object.userData.landmark ?? null;
}
canvas.addEventListener("pointermove", e => { if (!flying) hot(pick(e)); });
let down;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const L = pick(e);
  if (L) go(L, landmarkGroup.children.find(o => o.userData.landmark === L));
});

async function go(L, obj) {
  if (flying) return;
  flying = true;
  controls.enabled = false;
  const target = new THREE.Vector3();
  obj.getWorldPosition(target);
  const from = camera.position.clone();
  const to = target.clone().normalize().multiplyScalar(R + 6);
  const look = new THREE.Vector3();
  await tween(reducedMotion ? 10 : 1300, k => {
    camera.position.lerpVectors(from, to, k).setLength(THREE.MathUtils.lerp(from.length(), R + 6, k));
    look.lerpVectors(controls.target, target, k);
    camera.lookAt(look);
  });
  navigate(L.href, pageColor(L.href));
}
addEventListener("pageshow", e => { if (e.persisted) { flying = false; controls.enabled = true; } });

// ---------------------------------------------------------------- the world (fixed: it's a portrait, not a toy)
const SEED = 4;
function applySky(hour) {
  // hour 0..24 → sun angle, sky colours, star opacity
  const a = ((hour - 6) / 24) * Math.PI * 2;
  sun.position.set(Math.cos(a) * 40, Math.sin(a) * 30 + 8, 25);
  const day = THREE.MathUtils.smoothstep(Math.sin(a), -0.25, 0.35);
  const dusk = 1 - Math.abs(Math.sin(a));
  const top = new THREE.Color("#0E1630").lerp(new THREE.Color("#BFD7EA"), day);
  const bottom = new THREE.Color("#2A2350").lerp(new THREE.Color("#F7E3C4"), day).lerp(new THREE.Color("#FF9E6B"), dusk * day * 0.6);
  stage.style.background = `linear-gradient(180deg, #${top.getHexString()}, #${bottom.getHexString()})`;
  sun.intensity = 0.4 + day * 2.6;
  sun.color.set("#ffffff").lerp(new THREE.Color("#FFB37A"), dusk * 0.7);
  hemi.intensity = 0.45 + day * 0.9;
  stars.material.opacity = 1 - day;
}

P = PALETTES.earth;
terrain = { sea: 0, height: 1.3 };
controls.autoRotate = !reducedMotion;
applySky(10.5);
noise = new SimplexNoise({ random: rng(SEED) });
buildPlanet();
buildLandmarks().then(() => buildScatter(SEED));

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0;
const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  if (!flying) controls.update();
  if (oceanMesh && !reducedMotion) animateOcean(t);
  animated.forEach(a => a.fn(reducedMotion ? 0 : t));
  // hide pins on the far side of the planet
  camDir.copy(camera.position).normalize();
  pins.forEach(p => {
    p.obj.getWorldPosition(tmp);
    p.el.classList.toggle("hidden", tmp.normalize().dot(camDir) < 0.15);
  });
  sun.target.position.set(0, 0, 0);
  renderer.render(scene, camera);
  labels.render(scene, camera);
});

setTimeout(() => document.querySelector(".hint")?.style.setProperty("opacity", "0"), 4000);
