// Bees: a honeycomb field, a hive and a swarm that follows the cursor. Click cells to fill them with honey.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat, tween } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mountNav, createTweak, reducedMotion, toast } from "../shared/ui.js";
import { HIVES, SEASONS, FACTS } from "../bees-content.js";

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
let honey = new THREE.Color("#F2A900");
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
const goal = new THREE.Vector3(0, 2.5, 0);
let follow = true, calm = 0.5, smoke = 0;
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
  const speed = (1 - smoke * 0.75) * (reducedMotion ? 0.2 : 1);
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
    if (b.v.lengthSq() > 0.01) { ahead.copy(p).add(b.v); b.obj.lookAt(ahead); }
    flapWings(b.obj, t + b.seed, 50);
  });
}

// smoke puffs
const puffs = [];
function puffSmoke() {
  smoke = 1;
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 + Math.random() * 0.4, 0), flatMat("#EDE7DA", { transparent: true, opacity: 0.85 }));
    m.position.set(-2 + Math.random() * 0.6, 1 + Math.random(), 1.5 + Math.random() * 0.6);
    m.userData.v = new THREE.Vector3(1.5 + Math.random(), 0.8 + Math.random(), -0.5 + Math.random());
    m.userData.life = 1;
    scene.add(m); puffs.push(m);
  }
  toast("Smoke on. The bees calm down for a bit.");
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
    if (follow) goal.set(gp.x, 2.2, gp.z);
    cells.forEach(c => { const d = Math.hypot(c.x - gp.x, c.z - gp.z); if (d < 1.6) c.target = Math.max(c.target, (1.6 - d) * 0.35); });
  }
  canvas.style.cursor = pickCell() >= 0 ? "pointer" : "";
});
canvas.addEventListener("pointerleave", () => goal.set(0, 2.5, 0));
function pickCell() {
  const hit = ray.intersectObject(wax, false)[0];
  return hit ? hit.instanceId : -1;
}
let down;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  aim(e);
  if (hive && ray.intersectObject(hive, true).length) { tweak.set("swarm", Math.min(60, tweak.state.swarm + 6)); return toast("You knocked on the hive. More bees came out."); }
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

// ---------------------------------------------------------------- tweak
const HONEY = { clover: "#F7D774", wildflower: "#F2A900", heather: "#C46A1B", buckwheat: "#6E3410" };
const tweak = createTweak({
  id: "bees",
  title: "Tweak the hive",
  controls: [
    { type: "range", key: "swarm", label: "Bees", min: 0, max: 60, step: 1, value: 24 },
    { type: "range", key: "calm", label: "Wander", min: 0, max: 1, step: 0.05, value: 0.5 },
    { type: "choice", key: "honey", label: "Honey", value: "wildflower", options: Object.entries(HONEY).map(([k, v]) => ({ value: k, label: k[0].toUpperCase() + k.slice(1), colors: [v] })) },
    { type: "toggle", key: "follow", label: "Bees follow the cursor", value: true },
    { type: "button", label: "Smoke the hive", action: () => puffSmoke() },
    { type: "button", label: "Harvest", ghost: true, action: () => {
      const n = cells.filter(c => c.filled).length;
      if (!n) return toast("Nothing capped yet. Click some cells first.");
      cells.forEach(c => { if (c.filled) { c.filled = false; tween(400, f => { c.fill = 1 - f; }); } });
      jars += Math.max(1, Math.round(n / 12));
      document.querySelector("[data-jars]").textContent = `${jars} jar${jars === 1 ? "" : "s"} harvested`;
      updateCount();
      toast(`Harvested ${n} cells.`);
    } },
  ],
  onChange: s => {
    setSwarm(s.swarm);
    calm = s.calm;
    follow = s.follow;
    if (!follow) goal.set(0, 2.5, 0);
    honey = new THREE.Color(HONEY[s.honey]);
  },
});
let jars = 0;

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  controls.update();
  drawCells(t);
  moveSwarm(t, dt);
  smoke = Math.max(0, smoke - dt * 0.12);
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.position.addScaledVector(p.userData.v, dt);
    p.userData.life -= dt * 0.35;
    p.scale.setScalar(1 + (1 - p.userData.life) * 2.5);
    p.material.opacity = Math.max(0, p.userData.life * 0.85);
    if (p.userData.life <= 0) { scene.remove(p); puffs.splice(i, 1); }
  }
  renderer.render(scene, camera);
});
updateCount();

// ---------------------------------------------------------------- page sections
const hivesEl = document.querySelector("[data-hives]");
HIVES.forEach(h => {
  const el = document.createElement("article");
  el.className = "hive-card";
  el.innerHTML = `<img src="/renders/${h.model}.png" alt="" width="120" height="120"><div><h3></h3><p class="hive-kind"></p><p></p></div>`;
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
