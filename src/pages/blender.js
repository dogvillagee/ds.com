// Blender: a meadow sandbox built from the Blender assets, a gallery, an inspector and turntable videos.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat, tween } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mountNav, createTweak, makeWindow, reducedMotion, toast } from "../shared/ui.js";

mountNav();

export const ASSETS = [
  { key: "diorama", name: "Meadow island", note: "Everything below, arranged on one floating hex.", video: true },
  { key: "fox", name: "Fox", note: "Twelve-ish shapes and a very proud tail.", video: true, place: true },
  { key: "deer", name: "Deer", note: "Antlers are eight cylinders. Spots are optional.", video: true, place: true },
  { key: "bee", name: "Honeybee", note: "Five abdomen bands and wings that flap in the browser.", video: true, place: true },
  { key: "hive", name: "Langstroth hive", note: "Two brood boxes, two supers, one roof.", video: true, place: true },
  { key: "skep", name: "Straw skep", note: "Seven stacked rings, old-school.", video: true, place: true },
  { key: "rabbit", name: "Rabbit", note: "Ears are squashed cones with a pink cone inside.", video: true, place: true },
  { key: "hedgehog", name: "Hedgehog", note: "Seventy spines, each pointed along the body's normal.", video: true, place: true },
  { key: "owl", name: "Owl", note: "Eyes are three stacked discs. Comes with its own branch.", video: true, place: true },
  { key: "frog", name: "Frog", note: "Sits on a ten-sided lily pad.", video: true, place: true },
  { key: "pine", name: "Pine", note: "Three cones and a trunk.", place: true },
  { key: "oak", name: "Oak", note: "Four jittered icospheres.", place: true },
  { key: "birch", name: "Birch", note: "White bark, black patches.", place: true },
  { key: "rock", name: "Rocks", note: "Icospheres pushed around until they look heavy.", place: true },
  { key: "mushroom", name: "Toadstool", note: "Red cap, white dots.", place: true },
  { key: "flower", name: "Flower", note: "Five petals around a pollen centre.", place: true },
  { key: "honeycomb", name: "Honeycomb", note: "Hex prisms at random heights.", place: false },
];

// ---------------------------------------------------------------- sandbox
const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const renderer = setupRenderer(canvas, { alpha: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
camera.position.set(9, 7, 9);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.target.set(0, 0.6, 0);
controls.maxPolarAngle = 1.45;
controls.minDistance = 5;
controls.maxDistance = 22;
controls.autoRotateSpeed = 0.6;
autoResize(renderer, camera, (w, h) => {
  camera.position.setLength(w / h < 1 ? 18 : 12.5);
  if (w / h > 1.1) camera.setViewOffset(w, h, -w * 0.12, 0, w, h); else camera.clearViewOffset();
});

const hemi = new THREE.HemisphereLight(0xeaf3ff, 0x6fa34f, 1.2);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
sun.shadow.normalBias = 0.02;
scene.add(hemi, sun);

const world = new THREE.Group();
scene.add(world);
let ground; // raycast target
const placed = [];
const critters = []; // things that idle-animate
const clayMat = flatMat("#E9E6DF");

loadModel("diorama").then(d => {
  world.add(d);
  d.traverse(o => {
    if (o.name === "island_ground") ground = o;
    if (/^(fox|deer)$/.test(o.name)) critters.push({ obj: o, kind: o.name, base: o.position.clone(), phase: Math.random() * 9 });
    if (o.name === "bee") critters.push({ obj: o, kind: "bee", base: o.position.clone(), phase: 0 });
  });
  remember(d);
  applyLook();
});

// Remember original materials so clay / wire modes can be toggled off.
function remember(root) {
  root.traverse(o => { if (o.isMesh && !o.userData.orig) o.userData.orig = o.material; });
}

// palette toolbar
const bar = document.querySelector("[data-palette]");
let tool = "fox";
for (const a of ASSETS.filter(a => a.place)) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "tool";
  b.setAttribute("aria-pressed", a.key === tool);
  b.title = `Place ${a.name.toLowerCase()}`;
  b.innerHTML = `<img src="/renders/${a.key}.png" alt="" width="44" height="44"><span>${a.name}</span>`;
  b.addEventListener("click", () => {
    tool = a.key;
    bar.querySelectorAll(".tool").forEach(x => x.setAttribute("aria-pressed", x === b));
  });
  bar.append(b);
}

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function hit(e, objs) {
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  return ray.intersectObjects(objs, true)[0];
}
const ghost = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.02, 6), new THREE.MeshBasicMaterial({ color: 0xff7b54, transparent: true, opacity: 0.6 }));
ghost.visible = false;
scene.add(ghost);

canvas.addEventListener("pointermove", e => {
  const g = ground && hit(e, [ground]);
  ghost.visible = !!g && g.face.normal.y > 0.5;
  if (ghost.visible) ghost.position.copy(g.point).add(new THREE.Vector3(0, 0.02, 0));
  const c = hit(e, critters.map(c => c.obj));
  canvas.style.cursor = c ? "pointer" : ghost.visible ? "copy" : "";
});
let down;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", async e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  // Click an animal: it hops. Click grass: place the selected asset.
  const c = hit(e, critters.map(c => c.obj));
  if (c) {
    let o = c.object;
    const cr = critters.find(cr => { let p = o; while (p) { if (p === cr.obj) return true; p = p.parent; } return false; });
    if (cr) return hop(cr);
  }
  const g = ground && hit(e, [ground]);
  if (!g || g.face.normal.y < 0.5) return;
  const m = await loadModel(tool);
  const s = { fox: 0.55, deer: 0.55, bee: 0.5, hive: 0.55, skep: 0.6, rabbit: 0.5, hedgehog: 0.5, owl: 0.5, frog: 0.45 }[tool] ?? 1;
  m.position.copy(g.point);
  if (tool === "bee") m.position.y += 1 + Math.random() * 0.6;
  m.rotation.y = Math.random() * Math.PI * 2;
  world.add(m);
  remember(m);
  applyLook();
  placed.push(m);
  if (["fox", "deer", "bee", "rabbit", "hedgehog", "owl", "frog"].includes(tool)) critters.push({ obj: m, kind: tool, base: m.position.clone(), phase: Math.random() * 9 });
  await tween(reducedMotion ? 1 : 350, k => m.scale.setScalar(s * (k < 0.7 ? k / 0.7 * 1.15 : 1.15 - (k - 0.7) / 0.3 * 0.15)));
  document.querySelector("[data-count]").textContent = `${placed.length} placed`;
});

function hop(cr) {
  if (cr.hopping) return;
  cr.hopping = true;
  const y0 = cr.obj.position.y, r0 = cr.obj.rotation.y;
  tween(reducedMotion ? 1 : 600, k => {
    cr.obj.position.y = y0 + Math.sin(k * Math.PI) * 0.6;
    cr.obj.rotation.y = r0 + k * Math.PI * 2;
  }).then(() => { cr.hopping = false; });
}

function undo() {
  const m = placed.pop();
  if (!m) return toast("Nothing left to undo.");
  world.remove(m);
  const i = critters.findIndex(c => c.obj === m);
  if (i >= 0) critters.splice(i, 1);
  document.querySelector("[data-count]").textContent = `${placed.length} placed`;
}

// ---------------------------------------------------------------- look modes
let look = { mode: "color", wire: false };
function applyLook() {
  world.traverse(o => {
    if (!o.isMesh || !o.userData.orig) return;
    const orig = o.userData.orig;
    if (look.mode === "clay") o.material = orig.transparent ? orig : clayMat;
    else o.material = orig;
  });
  wireOverlay(look.wire);
}
const wires = [];
function wireOverlay(on) {
  wires.forEach(w => w.parent?.remove(w));
  wires.length = 0;
  if (!on) return;
  const mat = new THREE.LineBasicMaterial({ color: 0x1d2433, transparent: true, opacity: 0.35 });
  world.traverse(o => {
    if (!o.isMesh || o.userData.isWire) return;
    const w = new THREE.LineSegments(new THREE.WireframeGeometry(o.geometry), mat);
    w.userData.isWire = true;
    o.add(w);
    wires.push(w);
  });
}

const BGS = { meadow: "#DDE8C9", dusk: "#F3C6A8", studio: "#E9E6DF", night: "#1E2A3A" };
createTweak({
  id: "blender",
  title: "Tweak the meadow",
  controls: [
    { type: "choice", key: "mode", label: "Viewport shading", value: "color", options: [
      { value: "color", label: "Material" }, { value: "clay", label: "Clay" },
    ] },
    { type: "toggle", key: "wire", label: "Show wireframe", value: false },
    { type: "range", key: "sun", label: "Sun angle", min: 0, max: 360, step: 1, value: 40, unit: "°" },
    { type: "range", key: "height", label: "Sun height", min: 10, max: 85, step: 1, value: 50, unit: "°" },
    { type: "choice", key: "bg", label: "Backdrop", value: "meadow", options: Object.entries(BGS).map(([k, v]) => ({ value: k, label: k[0].toUpperCase() + k.slice(1), colors: [v] })) },
    { type: "toggle", key: "spin", label: "Turntable", value: false },
    { type: "button", label: "Undo last", action: () => undo() },
  ],
  onChange: s => {
    look = { mode: s.mode, wire: s.wire };
    applyLook();
    const a = THREE.MathUtils.degToRad(s.sun), h = THREE.MathUtils.degToRad(s.height);
    sun.position.set(Math.cos(a) * Math.cos(h) * 12, Math.sin(h) * 12, Math.sin(a) * Math.cos(h) * 12);
    stage.style.background = BGS[s.bg];
    document.body.classList.toggle("dark-stage", s.bg === "night");
    hemi.intensity = s.bg === "night" ? 0.5 : 1.2;
    sun.intensity = s.bg === "night" ? 1.0 : 2.6;
    sun.color.set(s.bg === "dusk" ? "#FFC09A" : s.bg === "night" ? "#9DB4FF" : "#FFFFFF");
    controls.autoRotate = s.spin && !reducedMotion;
  },
});

let last = performance.now(), t = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  controls.update();
  const m = reducedMotion ? 0 : 1;
  for (const c of critters) {
    if (c.kind === "bee") {
      flapWings(c.obj, t + c.phase);
      if (!c.hopping) c.obj.position.y = c.base.y + Math.sin(t * 2 + c.phase) * 0.15 * m;
    } else if (!c.hopping) {
      // idle: little breathing bob
      c.obj.scale.y = c.obj.scale.x * (1 + Math.sin(t * 3 + c.phase) * 0.015 * m);
    }
  }
  renderer.render(scene, camera);
});

// ---------------------------------------------------------------- gallery + inspector
const grid = document.querySelector("[data-gallery]");
for (const a of ASSETS) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "asset-card";
  card.innerHTML = `
    <span class="asset-media">
      <img src="/renders/${a.key}.png" alt="" loading="lazy">
      ${a.video ? `<video src="/videos/${a.key}.mp4" muted loop playsinline preload="none"></video>` : ""}
    </span>
    <span class="asset-meta"><strong></strong><span></span></span>`;
  card.querySelector("strong").textContent = a.name;
  card.querySelector(".asset-meta span").textContent = a.note;
  const v = card.querySelector("video");
  if (v) {
    card.addEventListener("pointerenter", () => { v.play().catch(() => {}); card.classList.add("playing"); });
    card.addEventListener("pointerleave", () => { v.pause(); card.classList.remove("playing"); });
  }
  card.addEventListener("click", () => inspect(a));
  grid.append(card);
}

let inspector;
function inspect(a) {
  inspector?.close();
  const body = document.createElement("div");
  body.className = "inspector";
  body.innerHTML = `
    <canvas aria-label="3D view of ${a.name}. Drag to rotate."></canvas>
    <div class="inspector-side">
      <p class="stat"><strong data-tris>…</strong> triangles</p>
      <p class="stat"><strong data-mats>…</strong> materials</p>
      <label class="toggle-row"><input type="checkbox" data-wire> Wireframe</label>
      <label class="toggle-row"><input type="checkbox" data-clay> Clay</label>
      <label class="toggle-row"><input type="checkbox" data-spin checked> Spin</label>
      <label>Tint<input type="color" value="#ffffff" data-tint></label>
      <a class="btn ghost" href="/models/${a.key}.glb" download>Download .glb</a>
    </div>`;
  const w = makeWindow({ title: a.name, body });
  w.win.classList.add("inspector-win");
  w.win.setAttribute("role", "dialog");
  w.win.setAttribute("aria-label", `${a.name} inspector`);
  const backdrop = document.createElement("div");
  backdrop.className = "backdrop";
  document.body.append(backdrop);
  w.min.textContent = "×";
  w.min.setAttribute("aria-label", "Close");
  document.body.append(w.win);

  const cv = body.querySelector("canvas");
  const r = setupRenderer(cv, { alpha: true });
  const sc = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  const ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true;
  ctl.autoRotate = !reducedMotion;
  ctl.autoRotateSpeed = 2;
  sc.add(new THREE.HemisphereLight(0xffffff, 0x8a9a7a, 1.4));
  const d = new THREE.DirectionalLight(0xffffff, 2.4);
  d.position.set(4, 6, 3);
  sc.add(d);
  autoResize(r, cam);
  let model, wire = [], tris = 0;
  const mats = new Set();
  loadModel(a.key).then(m => {
    model = m;
    sc.add(m);
    const box = new THREE.Box3().setFromObject(m);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    m.position.sub(c);
    cam.position.set(size * 0.9, size * 0.5, size * 0.9);
    ctl.update();
    m.traverse(o => {
      if (!o.isMesh) return;
      o.userData.orig = o.material;
      o.material = o.material.clone(); // tint per inspector without touching the shared one
      o.userData.own = o.material;
      mats.add(o.userData.orig);
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    });
    body.querySelector("[data-tris]").textContent = Math.round(tris).toLocaleString();
    body.querySelector("[data-mats]").textContent = mats.size;
  });
  const q = s => body.querySelector(s);
  q("[data-spin]").addEventListener("change", e => { ctl.autoRotate = e.target.checked; });
  q("[data-wire]").addEventListener("change", e => {
    wire.forEach(x => x.parent.remove(x)); wire = [];
    if (e.target.checked && model) model.traverse(o => {
      if (o.isMesh) { const l = new THREE.LineSegments(new THREE.WireframeGeometry(o.geometry), new THREE.LineBasicMaterial({ color: 0x1d2433 })); o.add(l); wire.push(l); }
    });
  });
  const clay = flatMat("#E9E6DF");
  q("[data-clay]").addEventListener("change", e => model?.traverse(o => { if (o.isMesh) o.material = e.target.checked ? clay : o.userData.own; }));
  q("[data-tint]").addEventListener("input", e => model?.traverse(o => {
    if (o.isMesh && o.userData.own) o.userData.own.color.copy(o.userData.orig.color).multiply(new THREE.Color(e.target.value));
  }));
  let tt = 0;
  r.setAnimationLoop(() => { ctl.update(); if (a.key === "bee" && model) flapWings(model, (tt += 0.016)); r.render(sc, cam); });
  const close = () => { r.setAnimationLoop(null); r.dispose(); w.win.remove(); backdrop.remove(); inspector = null; removeEventListener("keydown", esc); };
  backdrop.addEventListener("click", () => close());
  const esc = e => { if (e.key === "Escape") close(); };
  addEventListener("keydown", esc);
  w.min.onclick = close;
  w.min.focus();
  inspector = { close };
}

// turntable reel
const reel = document.querySelector("[data-reel]");
for (const a of ASSETS.filter(a => a.video)) {
  const fig = document.createElement("figure");
  fig.innerHTML = `<video src="/videos/${a.key}.mp4" muted loop playsinline autoplay preload="metadata"></video><figcaption></figcaption>`;
  fig.querySelector("figcaption").textContent = a.name;
  if (reducedMotion) fig.querySelector("video").removeAttribute("autoplay");
  reel.append(fig);
}
