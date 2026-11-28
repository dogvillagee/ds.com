// Ceramics: a pottery wheel with a pot on it, a shelf of finished pieces and a kiln. Click a piece to throw it on the wheel.
import { THREE, setupRenderer, autoResize, flatMat, tween, lathePot, POT_SHAPES } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mountNav, reducedMotion, mountPhotos } from "../shared/ui.js";
import { CERAMICS, CERAMICS_PHOTOS } from "../content.js";

mountNav();

const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const renderer = setupRenderer(canvas, { alpha: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
camera.position.set(6, 6, 10);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.target.set(0, 1.4, 0);
controls.minDistance = 7;
controls.maxDistance = 22;
controls.maxPolarAngle = 1.4;
autoResize(renderer, camera, (w, h) => {
  camera.position.setLength(w / h < 1 ? 19 : 12.5);
  if (w / h > 1.1) camera.setViewOffset(w, h, -w * 0.13, 0, w, h); else camera.clearViewOffset();
});

scene.add(new THREE.HemisphereLight(0xf2f6f4, 0x8a6a50, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(-5, 10, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
sun.shadow.normalBias = 0.02;
scene.add(sun);

const at = (m, x, y, z) => (m.position.set(x, y, z), m.castShadow = m.receiveShadow = true, m);
const box = (w, h, d, c) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flatMat(c));
const cyl = (r1, r2, h, n, c) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), flatMat(c));

// ---------------------------------------------------------------- studio floor
scene.add(at(cyl(5.2, 5.4, 0.3, 8, "#9C8C7C"), 0, -0.15, 0));
scene.add(at(cyl(2.2, 2.2, 0.02, 8, "#B5A58F"), 0, 0.01, 0)); // clay-dusted patch

// ---------------------------------------------------------------- the wheel
const wheel = new THREE.Group();
wheel.add(at(box(1.6, 0.9, 1.4, "#3A5A8C"), 0, 0.45, 0));
wheel.add(at(cyl(0.95, 0.85, 0.35, 10, "#2E4870"), 0, 1.05, 0));      // splash pan
const head = at(cyl(0.7, 0.7, 0.1, 10, "#8A817C"), 0, 1.12, 0);         // wheel head (spins)
wheel.add(head);
wheel.add(at(box(0.5, 0.08, 0.3, "#1D2433"), 0.7, 0.05, 0.9));         // pedal
// stool + a bucket of slip
wheel.add(at(cyl(0.45, 0.4, 0.12, 7, "#B07A4A"), 0, 0.85, 1.9));
for (const [x, z] of [[-0.25, 1.7], [0.25, 1.7], [0, 2.15]]) wheel.add(at(cyl(0.05, 0.05, 0.8, 5, "#7A4E2D"), x, 0.4, z));
wheel.add(at(cyl(0.3, 0.25, 0.45, 8, "#D9D2C5"), -1.25, 0.22, 0.6));
wheel.add(at(cyl(0.27, 0.27, 0.05, 8, "#9C8C7C"), -1.25, 0.43, 0.6));
scene.add(wheel);

let onWheel = null;
const wheelPot = new THREE.Group();
wheelPot.position.y = 1.17;
scene.add(wheelPot);

// ---------------------------------------------------------------- shelf of finished work
const shelf = new THREE.Group();
const wood = "#7A4E2D";
shelf.add(at(box(0.15, 3.2, 0.9, wood), -2.2, 1.6, 0), at(box(0.15, 3.2, 0.9, wood), 2.2, 1.6, 0));
const boardYs = [0.3, 1.45, 2.6];
boardYs.forEach(y => shelf.add(at(box(4.55, 0.12, 0.9, wood), 0, y, 0)));
shelf.position.set(0, 0, -3.2);
scene.add(shelf);

const pieces = [];
CERAMICS.forEach((c, i) => {
  const pot = lathePot(c.shape, c.glaze, 0.85);
  const row = i < 3 ? 1 : 2;
  const slots = row === 1 ? 3 : CERAMICS.length - 3;
  const k = row === 1 ? i : i - 3;
  pot.position.set((k - (slots - 1) / 2) * 1.4, boardYs[row - 1] + 0.06, 0);
  pot.rotation.y = i;
  pot.userData.piece = c;
  pot.traverse(o => { if (o.isMesh) o.userData.piece = c; });
  shelf.add(pot);
  pieces.push(pot);
});

// ---------------------------------------------------------------- kiln (glows a little)
const kiln = new THREE.Group();
kiln.add(at(cyl(0.6, 1.1, 2.2, 8, "#B5532A"), 0, 1.1, 0));
kiln.add(at(cyl(0.3, 0.6, 0.9, 8, "#9C4524"), 0, 2.65, 0));
kiln.add(at(box(0.6, 0.75, 0.2, "#2B2118"), 0, 0.45, 0.95));
const glowMat = flatMat("#FF9E3D", { emissive: "#FF7B1A", emissiveIntensity: 1 });
kiln.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.05), glowMat), 0, 0.42, 1.05));
const kilnLight = new THREE.PointLight(0xff8a3d, 6, 5);
kilnLight.position.set(0, 0.5, 1.6);
kiln.add(kilnLight);
kiln.position.set(-3.3, 0, -1.6);
kiln.rotation.y = 0.5;
scene.add(kiln);

// ---------------------------------------------------------------- throwing a piece on the wheel
const nameEl = document.querySelector("[data-piece]");
let busy = false;
async function throwPiece(c) {
  if (busy || onWheel === c) return;
  busy = true;
  const old = wheelPot.children[0];
  if (old) await tween(reducedMotion ? 1 : 350, k => old.scale.set(1 + k * 0.4, 1 - k * 0.9, 1 + k * 0.4)); // slump back into a lump
  wheelPot.clear();
  const pot = lathePot(c.shape, c.glaze, 1.3, 12);
  wheelPot.add(pot);
  onWheel = c;
  nameEl.textContent = `${c.name}: ${c.note}`;
  pieces.forEach(p => p.traverse(o => { if (o.isMesh) o.material.emissive?.set(p.userData.piece === c ? "#333333" : "#000000"); }));
  // rise up off the wheel, with a little wobble that settles
  await tween(reducedMotion ? 1 : 900, k => {
    const w = Math.sin(k * 18) * (1 - k) * 0.08;
    pot.scale.set(1.3 * (1 + w), 1.3 * k, 1.3 * (1 - w));
  });
  busy = false;
}

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function pick(e) {
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  return ray.intersectObjects(pieces, true)[0]?.object.userData.piece ?? null;
}
canvas.addEventListener("pointermove", e => { canvas.style.cursor = pick(e) ? "pointer" : ""; });
let down;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const c = pick(e);
  if (c) throwPiece(c);
});
throwPiece(CERAMICS[0]);

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  controls.update();
  const spin = reducedMotion ? 0.3 : 4;
  head.rotation.y += dt * spin;
  wheelPot.rotation.y += dt * spin;
  glowMat.emissiveIntensity = 0.9 + Math.sin(t * 2.3) * 0.25 + Math.sin(t * 7.1) * 0.08;
  kilnLight.intensity = 5 + glowMat.emissiveIntensity * 2;
  renderer.render(scene, camera);
});

// ---------------------------------------------------------------- piece cards with low-poly silhouettes
function silhouette(shape, glaze) {
  const pts = POT_SHAPES[shape];
  const H = 1.1, W = 1.4;
  const right = pts.map(([r, y]) => [W / 2 + r, H - y]);
  const left = pts.slice().reverse().map(([r, y]) => [W / 2 - r, H - y]);
  const d = [...right, ...left].map(p => p.map(v => (v * 100).toFixed(1)).join(",")).join(" ");
  return `<svg viewBox="0 -10 140 125" aria-hidden="true"><polygon points="${d}" fill="${glaze}" stroke="#1D2433" stroke-width="3" stroke-linejoin="round"/></svg>`;
}
const list = document.querySelector("[data-pieces]");
CERAMICS.forEach(c => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "piece-card";
  b.innerHTML = `${silhouette(c.shape, c.glaze)}<span><strong></strong><span></span></span>`;
  b.querySelector("strong").textContent = c.name;
  b.querySelector("span span").textContent = c.note;
  b.addEventListener("click", () => { throwPiece(c); stage.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" }); });
  list.append(b);
});

mountPhotos(document.querySelector("[data-photos]"), CERAMICS_PHOTOS);
