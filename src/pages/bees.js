// Bees: a honeycomb field, a hive and a swarm that follows the cursor. Click cells to fill them with honey.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat, tween } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mountNav, reducedMotion, toast, mountPhotos } from "../shared/ui.js";
import { HIVES, SEASONS, FACTS, HIVE_PHOTOS, HIVE_CAD } from "../bees-content.js";
import { customHive } from "./custom-hive.js";

mountNav();

const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const renderer = setupRenderer(canvas, { alpha: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
camera.position.set(0, 16, 18);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.maxPolarAngle = 1.2;
controls.minDistance = 10;
controls.maxDistance = 36;
controls.target.set(0, 0, 0);
autoResize(renderer, camera, (w, h) => {
  camera.position.setLength(w / h < 1 ? 34 : 22);
  if (w / h > 1.1) camera.setViewOffset(w, h, -w * 0.13, 0, w, h); else camera.clearViewOffset();
});

scene.add(new THREE.HemisphereLight(0xfff6d8, 0xc77d0a, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(-6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 });
sun.shadow.normalBias = 0.02;
scene.add(sun);

// ---------------------------------------------------------------- honeycomb field
const R = 0.62;                        // cell radius
const HEX = new THREE.CylinderGeometry(R * 0.96, R * 0.96, 1, 6).translate(0, -0.5, 0);
const CAP = new THREE.CylinderGeometry(R * 0.78, R * 0.7, 0.12, 6);
const cells = [];
const RINGS = 11;
for (let q = -RINGS; q <= RINGS; q++) for (let r = -RINGS; r <= RINGS; r++) {
  const s = -q - r;
  if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) > RINGS) continue;
  const x = R * Math.sqrt(3) * (q + r / 2), z = R * 1.5 * r;
  if (Math.hypot(x, z) < 2.2) continue; // clearing for the hive
  cells.push({ x, z, h: 0, target: 0, fill: 0, filled: false, d: Math.hypot(x, z) });
}
const wax = new THREE.InstancedMesh(HEX, flatMat("#ffffff"), cells.length);
const caps = new THREE.InstancedMesh(CAP, flatMat("#ffffff", { roughness: 0.25, metalness: 0.05 }), cells.length);
wax.receiveShadow = wax.castShadow = caps.receiveShadow = true;
scene.add(wax, caps);
const WAX = [new THREE.Color("#F2C14E"), new THREE.Color("#E9B03A"), new THREE.Color("#F7D774")];
const honey = new THREE.Color("#F2A900");
const dummy = new THREE.Object3D(), tmpC = new THREE.Color();
cells.forEach((c, i) => {
  c.base = 0.25 + Math.sin(c.x * 0.7) * Math.cos(c.z * 0.6) * 0.18 + Math.random() * 0.08 - c.d * 0.02;
  c.wax = WAX[i % 3];
});

function drawCells(t) {
  cells.forEach((c, i) => {
    c.h += (c.target - c.h) * 0.15;
    const y = c.base + c.h + (reducedMotion ? 0 : Math.sin(t * 1.2 + c.d * 0.8) * 0.03);
    dummy.position.set(c.x, y, c.z);
    dummy.rotation.set(0, Math.PI / 6, 0);
    dummy.scale.set(1, 3, 1);
    dummy.updateMatrix();
    wax.setMatrixAt(i, dummy.matrix);
    wax.setColorAt(i, tmpC.copy(c.wax).lerp(honey, c.fill * 0.25));
    // capped honey: a glossy lid that rises out of the cell
    dummy.position.y = y - 0.12 + c.fill * 0.14;
    dummy.scale.set(c.fill || 0.0001, 1, c.fill || 0.0001);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);
    caps.setColorAt(i, honey);
    c.target *= 0.92; // hover lift relaxes
  });
  wax.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
  wax.instanceColor.needsUpdate = caps.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------- hive + swarm
let hive;
loadModel("hive").then(h => { hive = h; h.scale.setScalar(1.6); h.position.y = 0; scene.add(h); });
const hivePad = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.3, 6), flatMat("#C77D0A"));
hivePad.position.y = -0.1; hivePad.receiveShadow = true;
scene.add(hivePad);

const swarm = [];
const REST = new THREE.Vector3(0, 4, 0);       // above the roof, not inside the boxes
const goal = REST.clone();
// Hive is scaled 1.6: footprint about 1.8 x 1.5, roof at about 2.8. Padded so wings don't clip.
const HIVE_BOX = { x: 1.25, z: 1.1, top: 3.3 };
function keepOutOfHive(p, v) {
  if (Math.abs(p.x) > HIVE_BOX.x || Math.abs(p.z) > HIVE_BOX.z || p.y > HIVE_BOX.top) return;
  // push out through the nearest face (left/right, front/back or the roof)
  const dx = HIVE_BOX.x - Math.abs(p.x), dz = HIVE_BOX.z - Math.abs(p.z), dy = HIVE_BOX.top - p.y;
  if (dy < dx && dy < dz) { p.y = HIVE_BOX.top; v.y = Math.abs(v.y); }
  else if (dx < dz) { p.x = Math.sign(p.x || 1) * HIVE_BOX.x; v.x *= -0.5; }
  else { p.z = Math.sign(p.z || 1) * HIVE_BOX.z; v.z *= -0.5; }
}
const calm = 0.5;
let swarmSize = 24;
async function setSwarm(n) {
  while (swarm.length > n) scene.remove(swarm.pop().obj);
  while (swarm.length < n) {
    const obj = await loadModel("bee");
    obj.scale.setScalar(0.45);
    obj.position.set((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3);
    scene.add(obj);
    swarm.push({ obj, v: new THREE.Vector3(), seed: Math.random() * 100 });
    if (swarm.length > n) break;
  }
}
const steer = new THREE.Vector3(), away = new THREE.Vector3(), ahead = new THREE.Vector3();
function moveSwarm(t, dt) {
  const speed = reducedMotion ? 0.2 : 1;
  swarm.forEach((b, i) => {
    const p = b.obj.position;
    // seek the goal, wander with a little per-bee noise, keep apart from neighbours
    steer.copy(goal).sub(p).multiplyScalar(0.9 + (1 - calm) * 1.2);
    steer.x += Math.sin(t * 1.7 + b.seed) * 3 * (0.4 + calm);
    steer.y += Math.cos(t * 2.3 + b.seed * 1.3) * 2;
    steer.z += Math.cos(t * 1.3 + b.seed * 0.7) * 3 * (0.4 + calm);
    for (let j = 0; j < swarm.length; j += 3) {
      if (j === i) continue;
      away.copy(p).sub(swarm[j].obj.position);
      const d = away.length();
      if (d < 0.7 && d > 0) steer.addScaledVector(away, (0.7 - d) * 12 / d);
    }
    b.v.addScaledVector(steer, dt * speed).multiplyScalar(0.96);
    b.v.clampLength(0, 6 * speed + 0.2);
    p.addScaledVector(b.v, dt);
    p.y = Math.max(p.y, 0.9);
    keepOutOfHive(p, b.v);
    if (b.v.lengthSq() > 0.01) { ahead.copy(p).add(b.v); b.obj.lookAt(ahead); }
    flapWings(b.obj, t + b.seed, 50);
  });
}

// ---------------------------------------------------------------- picking
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5), gp = new THREE.Vector3();
function aim(e) {
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
}
canvas.addEventListener("pointermove", e => {
  aim(e);
  if (ray.ray.intersectPlane(ground, gp)) {
    goal.set(gp.x, 2.2, gp.z);
    if (Math.abs(gp.x) < HIVE_BOX.x && Math.abs(gp.z) < HIVE_BOX.z) goal.y = HIVE_BOX.top + 0.6; // cursor on the hive: hover over the roof
    cells.forEach(c => { const d = Math.hypot(c.x - gp.x, c.z - gp.z); if (d < 1.6) c.target = Math.max(c.target, (1.6 - d) * 0.35); });
  }
  canvas.style.cursor = pickCell() >= 0 ? "pointer" : "";
});
canvas.addEventListener("pointerleave", () => goal.copy(REST));
function pickCell() {
  const hit = ray.intersectObject(wax, false)[0];
  return hit ? hit.instanceId : -1;
}
let down;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  aim(e);
  if (hive && ray.intersectObject(hive, true).length) {
    swarmSize = Math.min(60, swarmSize + 6);
    setSwarm(swarmSize);
    return toast(swarmSize === 60 ? "That's the whole colony out." : "You knocked on the hive. More bees came out.");
  }
  const i = pickCell();
  if (i < 0) return;
  // fill the clicked cell and its neighbours, like bees capping a patch of comb
  const c0 = cells[i];
  cells.filter(c => Math.hypot(c.x - c0.x, c.z - c0.z) < R * 2.1).forEach((c, k) => {
    if (c.filled) return;
    c.filled = true;
    setTimeout(() => tween(reducedMotion ? 1 : 500, f => { c.fill = f; }), k * 60);
  });
  updateCount();
});
const countEl = document.querySelector("[data-capped]");
function updateCount() {
  const n = cells.filter(c => c.filled).length;
  countEl.textContent = `${n} of ${cells.length} cells capped`;
  if (n === cells.length) toast("Every cell capped. Time to harvest.");
}

setSwarm(swarmSize);

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  controls.update();
  drawCells(t);
  moveSwarm(t, dt);
  renderer.render(scene, camera);
});
updateCount();

// ---------------------------------------------------------------- page sections
const hivesEl = document.querySelector("[data-hives]");
HIVES.forEach(h => {
  const el = document.createElement("article");
  el.className = "hive-card";
  el.innerHTML = `<img src="renders/${h.model}.png" alt="" width="120" height="120"><div><h3></h3><p class="hive-kind"></p><p></p></div>`;
  el.querySelector("h3").textContent = h.name;
  el.querySelector(".hive-kind").textContent = h.kind;
  el.querySelector("div p:last-child").textContent = h.note;
  hivesEl.append(el);
});

const yearEl = document.querySelector("[data-year]");
const yearOut = document.querySelector("[data-season]");
SEASONS.forEach((s, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "season";
  b.style.setProperty("--c", s.color);
  b.innerHTML = `<span class="season-hex" aria-hidden="true"></span><span></span>`;
  b.lastChild.textContent = s.name;
  b.addEventListener("click", () => showSeason(i));
  yearEl.append(b);
});
function showSeason(i) {
  yearEl.querySelectorAll(".season").forEach((b, k) => b.setAttribute("aria-pressed", k === i));
  const s = SEASONS[i];
  yearOut.innerHTML = `<h3></h3><p></p><ul></ul>`;
  yearOut.querySelector("h3").textContent = `${s.name}: ${s.months}`;
  yearOut.querySelector("p").textContent = s.summary;
  s.jobs.forEach(j => { const li = document.createElement("li"); li.textContent = j; yearOut.querySelector("ul").append(li); });
}
showSeason(Math.floor(((new Date().getMonth() + 10) % 12) / 3)); // start on the current season (northern hemisphere)

const factsEl = document.querySelector("[data-facts]");
FACTS.forEach(f => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fact";
  b.setAttribute("aria-pressed", "false");
  b.innerHTML = `<span class="fact-front"></span><span class="fact-back"></span>`;
  b.querySelector(".fact-front").textContent = f.q;
  b.querySelector(".fact-back").textContent = f.a;
  b.addEventListener("click", () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"));
  factsEl.append(b);
});

mountPhotos(document.querySelector("[data-hive-photos]"), HIVE_PHOTOS);
mountPhotos(document.querySelector("[data-hive-cad]"), HIVE_CAD);
customHive(document.querySelector("[data-custom-hive]"));
