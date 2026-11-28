// Blender: three project islands (nature, architecture, next) you can land on and add models to, a gallery (Gothic, nature, islands), an inspector, turntables and Daniel's own renders.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat, tween } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { mountNav, makeWindow, reducedMotion, mountPhotos } from "../shared/ui.js";
import { BLENDER_PHOTOS } from "../content.js";

mountNav();

// group: which gallery shelf it sits on. place: offered in the meadow toolbar (value = placing scale).
export const ASSETS = [
  { key: "cathedral", group: "gothic", name: "Cathedral", note: "Work in progress: twin west towers, a rose window, flying buttresses and a crossing spire.", video: true, place: 0.2 },
  { key: "gothic_portal", group: "gothic", name: "Gothic portal", note: "Clustered columns under three stepped pointed arches.", video: true, place: 0.35 },
  { key: "gargoyle", group: "gothic", name: "Gargoyle", note: "Crouched on its plinth: horns, fangs and folded wings.", video: true, place: 0.5 },
  { key: "diorama", group: "islands", name: "Nature island", note: "Every animal and plant on one floating hex.", video: true },
  { key: "gothic_island", group: "islands", name: "Architecture island", note: "The cathedral, the portal and a gargoyle.", video: true },
  { key: "apiary", group: "islands", name: "Apiary island", note: "Two hives, a skep and a lot of lavender.", video: true },
  { key: "fox", group: "nature", name: "Fox", note: "Twelve-ish shapes and a very proud tail.", video: true, place: 0.55 },
  { key: "deer", group: "nature", name: "Deer", note: "Antlers are eight cylinders. Spots are optional.", video: true, place: 0.55 },
  { key: "rabbit", group: "nature", name: "Rabbit", note: "Ears are squashed cones with a pink cone inside.", video: true, place: 0.5 },
  { key: "hedgehog", group: "nature", name: "Hedgehog", note: "Seventy spines, each pointed along the body normal.", video: true, place: 0.5 },
  { key: "owl", group: "nature", name: "Owl", note: "Eyes are three stacked discs. Comes with its own branch.", video: true, place: 0.45 },
  { key: "frog", group: "nature", name: "Frog", note: "Sits on a ten-sided lily pad.", video: true, place: 0.4 },
  { key: "bee", group: "nature", name: "Honeybee", note: "Five abdomen bands and wings that flap in the browser.", video: true, place: 0.5 },
  { key: "hive", group: "nature", name: "Langstroth hive", note: "Two brood boxes, two supers, one roof.", video: true, place: 0.55 },
  { key: "skep", group: "nature", name: "Straw skep", note: "Seven stacked rings, old-school.", video: true, place: 0.6 },
  { key: "pine", group: "nature", name: "Pine", note: "Three cones and a trunk.", place: 1 },
  { key: "oak", group: "nature", name: "Oak", note: "Four jittered icospheres.", place: 1 },
  { key: "birch", group: "nature", name: "Birch", note: "White bark, black patches.", place: 1 },
  { key: "rock", group: "nature", name: "Rocks", note: "Icospheres pushed around until they look heavy.", place: 1 },
  { key: "mushroom", group: "nature", name: "Toadstool", note: "Red cap, white dots.", place: 1 },
  { key: "flower", group: "nature", name: "Flower", note: "Five petals around a pollen centre.", place: 1 },
  { key: "honeycomb", group: "nature", name: "Honeycomb", note: "Hex prisms at random heights." },
];
let inspector;
const GROUPS = { gothic: "Gothic architecture", nature: "Nature and animals", islands: "Islands" };
const ANIMALS = ["fox", "deer", "bee", "rabbit", "hedgehog", "owl", "frog"];

// ---------------------------------------------------------------- three project islands
// Overview shows every island. Click one to land on it; there you can place models on the grass.
const ISLANDS = [
  // wide screens: a triangle; tall phone screens: a column, front to back
  { key: "diorama", name: "Nature", wide: [-5, 0, 1.6], tall: [0, 0, -8] },
  { key: "gothic_island", name: "Architecture", wide: [5, 0, 1.6], tall: [0, 0, 0] },
  { key: "island", name: "Next project", wide: [0, 0, -5.2], tall: [0, 0, 8] },
];
const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const renderer = setupRenderer(canvas, { alpha: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.maxPolarAngle = 1.45;
controls.minDistance = 5;
controls.maxDistance = 48;
controls.autoRotateSpeed = 0.35;
const labels = new CSS2DRenderer();
labels.domElement.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:4";
stage.append(labels.domElement);
let narrow = false;
autoResize(renderer, camera, (w, h) => {
  narrow = w / h < 1;
  labels.setSize(w, h);
  ISLANDS.forEach(i => i.group?.position.fromArray(narrow ? i.tall : i.wide));
  if (w / h > 1.1) camera.setViewOffset(w, h, -w * 0.12, 0, w, h); else camera.clearViewOffset();
});

const hemi = new THREE.HemisphereLight(0xeaf3ff, 0x6fa34f, 1.2);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.position.set(9, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
sun.shadow.normalBias = 0.02;
scene.add(hemi, sun);

const world = new THREE.Group();
scene.add(world);
const critters = []; // animals: idle bob, hop when clicked
const grounds = []; // island grass, for placing

for (const isl of ISLANDS) {
  isl.group = new THREE.Group();
  isl.group.position.fromArray(narrow ? isl.tall : isl.wide);
  world.add(isl.group);
  loadModel(isl.key).then(d => {
    isl.group.add(d);
    d.traverse(o => {
      if (o.name === "island_ground") grounds.push(o);
      if (ANIMALS.includes(o.name)) critters.push({ obj: o, kind: o.name, base: o.position.clone(), phase: Math.random() * 9 });
    });
  });
  const el = document.createElement("button");
  el.type = "button";
  el.className = "pin";
  el.textContent = isl.name;
  el.style.pointerEvents = "auto";
  el.addEventListener("click", () => focus(isl));
  isl.el = el;
  const pin = new CSS2DObject(el);
  pin.position.set(0, 4.2, 0);
  isl.group.add(pin);
}

// camera: overview of all three, or landed on one
const backBtn = document.querySelector("[data-back]");
let focused = null, flying = false;
const overview = () => {
  if (narrow) {
    const target = new THREE.Vector3(0, 0, -4);
    return { target, pos: new THREE.Vector3(0, 24, 13).setLength(52).add(target) };
  }
  const target = new THREE.Vector3(-1.2, 0.5, -1);
  return { target, pos: new THREE.Vector3(0, 13, 19).setLength(33).add(target) };
};
const closeup = isl => {
  const target = isl.group.position.clone().add(new THREE.Vector3(0, 0.8, 0));
  return { target, pos: new THREE.Vector3(6, 5, 8).setLength(narrow ? 17 : 12).add(target) };
};
async function flyTo({ target, pos }) {
  flying = true;
  controls.enabled = false;
  const t0 = controls.target.clone(), p0 = camera.position.clone();
  await tween(reducedMotion ? 1 : 900, k => {
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    controls.target.lerpVectors(t0, target, e);
    camera.position.lerpVectors(p0, pos, e);
  });
  controls.enabled = true;
  flying = false;
}
function focus(isl) {
  focused = isl;
  stage.classList.toggle("focused", !!isl);
  ISLANDS.forEach(i => i.el.classList.toggle("hidden", !!isl));
  controls.autoRotate = !!isl && !reducedMotion;
  backBtn.hidden = !isl;
  ghost.visible = false;
  flyTo(isl ? closeup(isl) : overview());
}
backBtn.addEventListener("click", () => focus(null));
addEventListener("keydown", e => { if (e.key === "Escape" && focused && !inspector) focus(null); });
requestAnimationFrame(() => { const o = overview(); controls.target.copy(o.target); camera.position.copy(o.pos); });

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function aim(e) {
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
}
const owner = (hit, list, get) => hit && list.find(x => { for (let p = hit.object; p; p = p.parent) if (p === get(x)) return true; return false; });
const pickIsland = () => owner(ray.intersectObjects(ISLANDS.map(i => i.group), true)[0], ISLANDS, i => i.group);
const pickCritter = () => owner(ray.intersectObjects(critters.map(c => c.obj), true)[0], critters, c => c.obj);
function pickGround() {
  const g = ray.intersectObjects(grounds, true)[0];
  return g && g.face.normal.y > 0.5 ? g : null;
}

// ---------------------------------------------------------------- placing: pick a model, click the grass
const bar = document.querySelector("[data-palette]");
let tool = "fox";
for (const a of ASSETS.filter(a => a.place)) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "tool";
  b.setAttribute("aria-pressed", a.key === tool);
  b.title = `Place ${a.name.toLowerCase()}`;
  b.innerHTML = `<img src="renders/${a.key}.png" alt="" width="44" height="44"><span></span>`;
  b.querySelector("span").textContent = a.name;
  b.addEventListener("click", () => {
    tool = a.key;
    bar.querySelectorAll(".tool").forEach(x => x.setAttribute("aria-pressed", x === b));
  });
  bar.append(b);
}
const placed = [];
const countEl = document.querySelector("[data-count]");
const showCount = () => { countEl.textContent = placed.length ? `${placed.length} placed` : "Click the grass"; };
function unplace(m) {
  world.remove(m);
  const i = critters.findIndex(c => c.obj === m);
  if (i >= 0) critters.splice(i, 1);
}
document.querySelector("[data-undo]").addEventListener("click", () => { const m = placed.pop(); if (m) unplace(m); showCount(); });
document.querySelector("[data-clear]").addEventListener("click", () => { placed.splice(0).forEach(unplace); showCount(); });
showCount();

const ghost = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.02, 6), new THREE.MeshBasicMaterial({ color: 0xff7b54, transparent: true, opacity: 0.6 }));
ghost.visible = false;
scene.add(ghost);

canvas.addEventListener("pointermove", e => {
  if (flying) return;
  aim(e);
  if (!focused) {
    const isl = pickIsland();
    ISLANDS.forEach(i => i.el.classList.toggle("hot", i === isl));
    canvas.style.cursor = isl ? "pointer" : "";
    return;
  }
  const cr = pickCritter(), g = !cr && pickGround();
  ghost.visible = !!g;
  if (g) ghost.position.copy(g.point).add(new THREE.Vector3(0, 0.02, 0));
  canvas.style.cursor = cr ? "pointer" : g ? "copy" : "";
});
canvas.addEventListener("pointerleave", () => { ghost.visible = false; });
let down;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", async e => {
  if (flying || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  aim(e);
  if (!focused) { const isl = pickIsland(); if (isl) focus(isl); return; }
  const cr = pickCritter();
  if (cr) return hop(cr);
  const g = pickGround();
  if (!g) return;
  const a = ASSETS.find(x => x.key === tool);
  const m = await loadModel(tool);
  m.position.copy(g.point);
  if (tool === "bee") m.position.y += 1 + Math.random() * 0.6;
  m.rotation.y = Math.random() * Math.PI * 2;
  m.scale.setScalar(0.001);
  world.add(m);
  placed.push(m);
  showCount();
  if (ANIMALS.includes(tool)) critters.push({ obj: m, kind: tool, base: m.position.clone(), phase: Math.random() * 9 });
  tween(reducedMotion ? 1 : 350, k => m.scale.setScalar(a.place * (k < 0.7 ? k / 0.7 * 1.15 : 1.15 - (k - 0.7) / 0.3 * 0.15)));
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

let last = performance.now(), t = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  if (!flying) controls.update();
  const m = reducedMotion ? 0 : 1;
  for (const c of critters) {
    if (c.kind === "bee") {
      flapWings(c.obj, t + c.phase);
      if (!c.hopping) c.obj.position.y = c.base.y + Math.sin(t * 2 + c.phase) * 0.15 * m;
    } else if (!c.hopping) {
      c.obj.scale.y = c.obj.scale.x * (1 + Math.sin(t * 3 + c.phase) * 0.015 * m); // idle breathing
    }
  }
  renderer.render(scene, camera);
  labels.render(scene, camera);
});

// ---------------------------------------------------------------- gallery + inspector
const galleryRoot = document.querySelector("[data-gallery]");
const shelves = {};
for (const [g, title] of Object.entries(GROUPS)) {
  const h = document.createElement("h3");
  h.className = "gallery-title";
  h.textContent = title;
  const grid = document.createElement("div");
  grid.className = "gallery";
  galleryRoot.append(h, grid);
  shelves[g] = grid;
}
for (const a of ASSETS) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "asset-card";
  card.innerHTML = `
    <span class="asset-media">
      <img src="renders/${a.key}.png" alt="" loading="lazy">
      ${a.video ? `<video src="videos/${a.key}.mp4" muted loop playsinline preload="none"></video>` : ""}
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
  shelves[a.group].append(card);
}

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
      <label class="toggle-row"><input type="checkbox" data-spin checked> Spin</label>
      <a class="btn ghost" href="models/${a.key}.glb" download>Download .glb</a>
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
      mats.add(o.material);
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
  fig.innerHTML = `<video src="videos/${a.key}.mp4" muted loop playsinline autoplay preload="metadata"></video><figcaption></figcaption>`;
  fig.querySelector("figcaption").textContent = a.name;
  if (reducedMotion) fig.querySelector("video").removeAttribute("autoplay");
  reel.append(fig);
}

mountPhotos(document.querySelector("[data-photos]"), BLENDER_PHOTOS);
