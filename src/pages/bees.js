// Bees: something to look at, not to play with. A honeycomb field that fills and empties in slow waves,
// a hive in the middle and a swarm circling it. Below: the hives, photos, the custom hive design and the year.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mountNav, reducedMotion, mountPhotos } from "../shared/ui.js";
import { HIVES, SEASONS, FACTS, HIVE_PHOTOS, HIVE_CAD } from "../bees-content.js";
import { customHive } from "./custom-hive.js";

mountNav();

const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
canvas.style.touchAction = "auto"; // nothing to drag here, so let phones scroll past it
const renderer = setupRenderer(canvas, { alpha: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
camera.position.set(0, 16, 18);
const controls = new OrbitControls(camera, canvas);
controls.enabled = false;              // look only: the camera drifts round on its own
controls.autoRotate = !reducedMotion;
controls.autoRotateSpeed = 0.4;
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
  cells.push({ x, z, d: Math.hypot(x, z), a: Math.atan2(z, x) });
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
    // honey fills the comb in a slow spiral wave, then drains again
    const w = Math.sin(t * 0.45 - c.d * 0.32 + c.a * 1.0);
    const fill = reducedMotion ? (i % 3 === 0 ? 1 : 0) : THREE.MathUtils.smoothstep(w, 0.1, 0.7);
    const y = c.base + (reducedMotion ? 0 : Math.sin(t * 1.2 + c.d * 0.8) * 0.03);
    dummy.position.set(c.x, y, c.z);
    dummy.rotation.set(0, Math.PI / 6, 0);
    dummy.scale.set(1, 3, 1);
    dummy.updateMatrix();
    wax.setMatrixAt(i, dummy.matrix);
    wax.setColorAt(i, tmpC.copy(c.wax).lerp(honey, fill * 0.25));
    dummy.position.y = y - 0.12 + fill * 0.14; // capped honey: a glossy lid rising out of the cell
    dummy.scale.set(fill || 0.0001, 1, fill || 0.0001);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);
    caps.setColorAt(i, honey);
  });
  wax.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
  wax.instanceColor.needsUpdate = caps.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------- hive + swarm
loadModel("hive").then(h => { h.scale.setScalar(1.6); scene.add(h); });
const hivePad = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.3, 6), flatMat("#C77D0A"));
hivePad.position.y = -0.1; hivePad.receiveShadow = true;
scene.add(hivePad);

const swarm = [];
const goal = new THREE.Vector3();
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
for (let i = 0; i < 28; i++) {
  loadModel("bee").then(obj => {
    obj.scale.setScalar(0.45);
    const a = Math.random() * Math.PI * 2;
    obj.position.set(Math.cos(a) * 5, 2 + Math.random() * 2, Math.sin(a) * 5);
    scene.add(obj);
    swarm.push({ obj, v: new THREE.Vector3(), seed: Math.random() * 100, lane: 3.5 + Math.random() * 4 });
  });
}
const steer = new THREE.Vector3(), away = new THREE.Vector3(), ahead = new THREE.Vector3();
function moveSwarm(t, dt) {
  const speed = reducedMotion ? 0.2 : 1;
  swarm.forEach((b, i) => {
    const p = b.obj.position;
    // each bee circles the hive in its own lane, weaving up and down
    const a = t * 0.35 + b.seed;
    goal.set(Math.cos(a) * b.lane, 2.6 + Math.sin(t * 0.8 + b.seed) * 1.2, Math.sin(a) * b.lane);
    steer.copy(goal).sub(p).multiplyScalar(1.2);
    steer.x += Math.sin(t * 1.7 + b.seed) * 1.5;
    steer.y += Math.cos(t * 2.3 + b.seed * 1.3) * 1.5;
    steer.z += Math.cos(t * 1.3 + b.seed * 0.7) * 1.5;
    for (let j = 0; j < swarm.length; j += 3) {
      if (j === i) continue;
      away.copy(p).sub(swarm[j].obj.position);
      const d = away.length();
      if (d < 0.7 && d > 0) steer.addScaledVector(away, (0.7 - d) * 12 / d);
    }
    b.v.addScaledVector(steer, dt * speed).multiplyScalar(0.96);
    b.v.clampLength(0, 5 * speed + 0.2);
    p.addScaledVector(b.v, dt);
    p.y = Math.max(p.y, 0.9);
    keepOutOfHive(p, b.v);
    if (b.v.lengthSq() > 0.01) { ahead.copy(p).add(b.v); b.obj.lookAt(ahead); }
    flapWings(b.obj, t + b.seed, 50);
  });
}

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0, visible = true;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (!visible) return;
  t += dt;
  controls.update();
  drawCells(t);
  moveSwarm(t, dt);
  renderer.render(scene, camera);
});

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
SEASONS.forEach(s => {
  const el = document.createElement("article");
  el.className = "season-card";
  el.style.setProperty("--c", s.color);
  el.innerHTML = `<span class="season-hex" aria-hidden="true"></span><h3></h3><p class="season-months"></p><p></p><ul></ul>`;
  el.querySelector("h3").textContent = s.name;
  el.querySelector(".season-months").textContent = s.months;
  el.querySelector("p:not(.season-months)").textContent = s.summary;
  s.jobs.forEach(j => { const li = document.createElement("li"); li.textContent = j; el.querySelector("ul").append(li); });
  yearEl.append(el);
});

const factsEl = document.querySelector("[data-facts]");
FACTS.forEach(f => {
  const el = document.createElement("article");
  el.className = "fact";
  el.innerHTML = `<h3></h3><p></p>`;
  el.querySelector("h3").textContent = f.q;
  el.querySelector("p").textContent = f.a;
  factsEl.append(el);
});

mountPhotos(document.querySelector("[data-hive-photos]"), HIVE_PHOTOS);
mountPhotos(document.querySelector("[data-hive-cad]"), HIVE_CAD);
customHive(document.querySelector("[data-custom-hive]"));
