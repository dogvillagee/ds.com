// About: a low-poly room. Every prop is clickable and opens a note.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat, tween } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mountNav, createTweak, makeWindow, reducedMotion, toast } from "../shared/ui.js";
import { ROOM_NOTES, ABOUT_SECTIONS, ME } from "../content.js";

mountNav();

const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const renderer = setupRenderer(canvas, { alpha: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
camera.position.set(13, 10, 13);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.6, 0);
controls.enablePan = false;
controls.enableDamping = true;
controls.minAzimuthAngle = -0.15;
controls.maxAzimuthAngle = Math.PI / 2 + 0.15;
controls.minPolarAngle = 0.5;
controls.maxPolarAngle = 1.35;
controls.minDistance = 9;
controls.maxDistance = 24;
autoResize(renderer, camera, (w, h) => {
  camera.position.setLength(w / h < 1 ? 26 : 19);
  if (w / h > 1.1) camera.setViewOffset(w, h, -w * 0.12, 0, w, h); else camera.clearViewOffset();
});

const hemi = new THREE.HemisphereLight(0xfff4e6, 0xb08a70, 1.7);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(8, 12, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
sun.shadow.normalBias = 0.02;
scene.add(hemi, sun);

const clickables = [];
const props = {};
function prop(key, obj) {
  obj.userData.key = key;
  obj.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.key = key; clickables.push(o); } });
  props[key] = obj;
  scene.add(obj);
  return obj;
}
const box = (w, h, d, color, extra) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flatMat(color, extra));
const cyl = (r1, r2, h, n, color, extra) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), flatMat(color, extra));
const at = (m, x, y, z) => (m.position.set(x, y, z), m);

// ---------------------------------------------------------------- shell
const wallMat = flatMat("#F6EBDD");
const floorMat = flatMat("#B5651D");
const room = new THREE.Group();
const floor = at(new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8), floorMat), 0, -0.2, 0);
const backWall = at(new THREE.Mesh(new THREE.BoxGeometry(8, 5.5, 0.3), wallMat), 0, 2.75, -4.15);
const sideWall = at(new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.5, 8.3), wallMat), -4.15, 2.75, -0.15);
const skirting = at(box(8, 0.25, 0.1, "#E3D2BD"), 0, 0.12, -3.95);
const skirting2 = at(box(0.1, 0.25, 8, "#E3D2BD"), -3.95, 0.12, 0);
[floor, backWall, sideWall, skirting, skirting2].forEach(m => { m.receiveShadow = true; m.castShadow = true; room.add(m); });
// floor boards
for (let i = -3; i <= 3; i++) room.add(at(box(0.03, 0.01, 8, "#8F4E16"), i, 0.005, 0));
scene.add(room);

const rug = at(cyl(2.2, 2.2, 0.05, 6, "#FFC53D"), 0.8, 0.03, 0.8);
const rugIn = at(cyl(1.6, 1.6, 0.06, 6, "#F2A900"), 0.8, 0.035, 0.8);
rug.receiveShadow = rugIn.receiveShadow = true;
scene.add(rug, rugIn);

// ---------------------------------------------------------------- window (shows the sky)
const skyMat = flatMat("#BFD7EA", { emissive: "#BFD7EA", emissiveIntensity: 0.6 });
{
  const g = new THREE.Group();
  g.add(at(box(2.4, 2, 0.1, "#FFFFFF"), 0, 0, 0));
  const glass = at(new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 0.12), skyMat), 0, 0, 0.02);
  g.add(glass);
  g.add(at(box(0.08, 1.7, 0.16, "#FFFFFF"), 0, 0, 0.04), at(box(2.1, 0.08, 0.16, "#FFFFFF"), 0, 0, 0.04));
  g.add(at(box(2.6, 0.12, 0.35, "#FFFFFF"), 0, -1.05, 0.12));
  // tiny low-poly planet hanging in the window
  const ball = at(new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), flatMat("#7FB069")), 0.5, 0.35, 0.12);
  g.add(ball);
  g.position.set(-4, 3.2, 0.6);
  g.rotation.y = Math.PI / 2;
  prop("window", g);
  g.userData.ball = ball;
}

// ---------------------------------------------------------------- desk + computer
{
  const g = new THREE.Group();
  const wood = "#7A4E2D";
  g.add(at(box(3.4, 0.14, 1.4, "#C98E5A"), 0, 1.5, 0));
  for (const [x, z] of [[-1.55, -0.55], [1.55, -0.55], [-1.55, 0.55], [1.55, 0.55]]) g.add(at(box(0.12, 1.5, 0.12, wood), x, 0.75, z));
  g.add(at(box(0.9, 1.0, 1.2, "#B07A4A"), 1.05, 0.95, 0)); // drawers
  g.add(at(box(0.3, 0.06, 0.02, "#5C3A22"), 1.05, 1.15, 0.61), at(box(0.3, 0.06, 0.02, "#5C3A22"), 1.05, 0.8, 0.61));
  // monitor with a "Blender" screen drawn on a canvas
  const screen = document.createElement("canvas");
  screen.width = 512; screen.height = 300;
  const sx = screen.getContext("2d");
  sx.fillStyle = "#2B2B2B"; sx.fillRect(0, 0, 512, 300);
  sx.fillStyle = "#3D3D3D"; sx.fillRect(0, 0, 512, 22); sx.fillRect(400, 22, 112, 278);
  sx.fillStyle = "#FF7B54"; sx.fillRect(8, 6, 40, 10);
  sx.fillStyle = "#4A4A4A"; for (let i = 0; i < 8; i++) sx.fillRect(410, 34 + i * 26, 92, 16);
  sx.fillStyle = "#3A3A3A"; sx.fillRect(0, 262, 400, 38);
  sx.fillStyle = "#5BA4CF"; sx.fillRect(10, 272, 380 * 0.63, 10);
  const tex = new THREE.CanvasTexture(screen);
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => { sx.drawImage(img, 40, 22, 330, 240); tex.needsUpdate = true; };
  img.src = "/renders/diorama.png";
  const mon = new THREE.Group();
  mon.add(at(box(1.9, 1.15, 0.1, "#1D2433"), 0, 0, 0));
  const scr = at(new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.04), new THREE.MeshBasicMaterial({ map: tex })), 0, 0, 0.052);
  mon.add(scr);
  mon.add(at(box(0.12, 0.5, 0.12, "#1D2433"), 0, -0.75, -0.05), at(box(0.6, 0.05, 0.35, "#1D2433"), 0, -0.98, 0));
  mon.position.set(-0.4, 2.55, -0.25);
  g.add(mon);
  g.add(at(box(1.1, 0.05, 0.36, "#E8E4FF"), -0.4, 1.6, 0.3)); // keyboard
  g.add(at(box(0.18, 0.05, 0.26, "#E8E4FF"), 0.5, 1.6, 0.35)); // mouse
  // mug
  const mug = at(cyl(0.12, 0.11, 0.26, 7, "#3A86FF"), -1.4, 1.7, 0.2);
  g.add(mug);
  g.position.set(0.2, 0, -3.1);
  prop("computer", g);
}

// chair
{
  const g = new THREE.Group();
  g.add(at(box(1, 0.12, 1, "#3A86FF"), 0, 1.0, 0), at(box(1, 1.1, 0.12, "#3A86FF"), 0, 1.6, 0.48));
  g.add(at(cyl(0.06, 0.06, 0.9, 5, "#1D2433"), 0, 0.5, 0));
  for (let i = 0; i < 5; i++) {
    const leg = at(box(0.5, 0.06, 0.08, "#1D2433"), Math.cos(i * 1.256) * 0.25, 0.08, Math.sin(i * 1.256) * 0.25);
    leg.rotation.y = -i * 1.256; g.add(leg);
  }
  g.position.set(-0.2, 0, -1.6);
  g.rotation.y = 0.25;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
}

// ---------------------------------------------------------------- shelf + books
{
  const g = new THREE.Group();
  const wood = "#8F4E16";
  g.add(at(box(0.5, 4, 0.1, wood), 0, 2, -1.25), at(box(0.5, 4, 0.1, wood), 0, 2, 1.25));
  const cols = ["#3A86FF", "#FF7B54", "#FFC53D", "#5B3FD9", "#3E6B48", "#D94A38", "#F6EBDD", "#1D2433"];
  const books = [];
  [0.15, 1.35, 2.55, 3.75].forEach((y, row) => {
    g.add(at(box(0.5, 0.1, 2.5, wood), 0, y, 0));
    if (row === 3) return;
    let z = -1.1;
    while (z < 1.05) {
      const w = 0.12 + Math.random() * 0.1, h = 0.6 + Math.random() * 0.4;
      const b = at(box(0.36, h, w, cols[Math.floor(Math.random() * cols.length)]), 0, y + 0.05 + h / 2, z + w / 2);
      if (Math.random() < 0.12) { b.rotation.x = 0.25; b.position.z += 0.08; }
      g.add(b); books.push(b);
      z += w + 0.015;
    }
  });
  g.position.set(-3.7, 0, -1.3);
  prop("books", g);
  g.userData.books = books;
}

// honey jar on the shelf top
{
  const g = new THREE.Group();
  g.add(at(cyl(0.28, 0.28, 0.5, 8, "#F2A900", { transparent: true, opacity: 0.9, roughness: 0.25, emissive: "#C77D0A", emissiveIntensity: 0.25 }), 0, 0.25, 0));
  g.add(at(cyl(0.3, 0.3, 0.1, 8, "#FFFFFF"), 0, 0.55, 0));
  g.add(at(box(0.32, 0.18, 0.02, "#FFF4D6"), 0, 0.25, 0.27));
  g.position.set(-3.7, 3.8, -2.0);
  prop("jar", g);
}

// ---------------------------------------------------------------- plant
const plant = new THREE.Group();
{
  plant.add(at(cyl(0.45, 0.32, 0.7, 7, "#D94A38"), 0, 0.35, 0));
  plant.add(at(cyl(0.42, 0.42, 0.06, 7, "#5C3A22"), 0, 0.68, 0));
  const leaves = new THREE.Group();
  const leafMat = ["#3E6B48", "#4F8A4B", "#6FA34F"];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, tilt = 0.4 + (i % 3) * 0.25;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.2 + (i % 4) * 0.25, 4), flatMat(leafMat[i % 3]));
    leaf.geometry.translate(0, 0.6, 0);
    leaf.scale.set(1, 1, 0.35);
    leaf.rotation.set(Math.cos(a) * tilt, a, Math.sin(a) * tilt);
    leaves.add(leaf);
  }
  leaves.position.y = 0.7;
  plant.add(leaves);
  plant.userData.leaves = leaves;
  plant.position.set(2.8, 0, -3.2);
  prop("plant", plant);
}

// ---------------------------------------------------------------- lamp
const lampLight = new THREE.SpotLight(0xffc56b, 0, 10, 0.6, 0.6, 1.2);
const lampCone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.2, 7, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
{
  const g = new THREE.Group();
  g.add(at(cyl(0.4, 0.45, 0.08, 7, "#1D2433"), 0, 0.04, 0));
  g.add(at(cyl(0.04, 0.04, 3.4, 5, "#1D2433"), 0, 1.7, 0));
  const shade = at(new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.6, 7, 1, true), flatMat("#FFC53D", { side: THREE.DoubleSide })), 0, 3.4, 0);
  g.add(shade);
  const bulb = at(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), flatMat("#FFF4D6", { emissive: "#FFC53D", emissiveIntensity: 0 })), 0, 3.25, 0);
  g.add(bulb);
  lampLight.position.set(0, 3.3, 0);
  lampLight.target.position.set(0, 0, 0);
  lampLight.castShadow = true;
  g.add(lampLight, lampLight.target);
  lampCone.position.set(0, 1.65, 0);
  g.add(lampCone);
  g.position.set(3.1, 0, -0.9);
  prop("lamp", g);
  g.userData.bulb = bulb;
  clickables.splice(clickables.indexOf(lampCone), 1);
}

// ---------------------------------------------------------------- poster (Blender render) + controller
{
  const tex = new THREE.TextureLoader().load("/renders/fox.png");
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  g.add(at(box(1.7, 2.2, 0.06, "#1D2433"), 0, 0, 0));
  g.add(at(box(1.55, 2.05, 0.07, "#DDE8C9"), 0, 0, 0.01));
  g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: tex, transparent: true })), 0, 0.2, 0.05));
  g.add(at(box(1.1, 0.12, 0.02, "#FF7B54"), 0, -0.75, 0.05));
  g.position.set(2.3, 3.4, -3.95);
  g.rotation.z = -0.04;
  prop("poster", g);
}
{
  const g = new THREE.Group();
  g.add(at(box(1.2, 0.12, 0.6, "#2B2B2B"), 0, 0, 0));
  const knobs = [];
  for (let i = 0; i < 4; i++) {
    const k = at(cyl(0.07, 0.08, 0.1, 6, ["#3EE6E0", "#FF4FA3", "#FFC53D", "#5B3FD9"][i]), -0.42 + i * 0.28, 0.1, -0.12);
    g.add(k); knobs.push(k);
  }
  for (let i = 0; i < 8; i++) g.add(at(box(0.11, 0.05, 0.11, "#E8E4FF"), -0.49 + i * 0.14, 0.08, 0.15));
  g.position.set(1.0, 1.64, -2.6);
  g.rotation.y = -0.2;
  prop("synth", g);
  g.userData.knobs = knobs;
}

// a bee that wanders around the lamp
let roomBees = [];
async function addBee() {
  const b = await loadModel("bee");
  b.scale.setScalar(0.45);
  b.userData.phase = Math.random() * 10;
  scene.add(b);
  roomBees.push(b);
}

// ---------------------------------------------------------------- picking + notes
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let hovered = null;
const tip = document.createElement("div");
tip.className = "pin";
tip.style.cssText = "position:absolute;z-index:6;pointer-events:none;opacity:0;transition:opacity .15s";
stage.append(tip);

function pick(e) {
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  return ray.intersectObjects(clickables, false)[0]?.object.userData.key ?? null;
}
canvas.addEventListener("pointermove", e => {
  const k = pick(e);
  if (k !== hovered) {
    if (hovered) props[hovered].scale.setScalar(1);
    hovered = k;
    if (k) props[k].scale.setScalar(1.04);
  }
  canvas.style.cursor = k ? "pointer" : "";
  tip.style.opacity = k ? 1 : 0;
  if (k) {
    tip.textContent = ROOM_NOTES[k].title;
    const r = stage.getBoundingClientRect();
    tip.style.left = e.clientX - r.left + 16 + "px";
    tip.style.top = e.clientY - r.top - 40 + "px";
  }
});
let down;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const k = pick(e);
  if (k) openNote(k, e);
});

let note;
const seen = new Set();
function openNote(key, e) {
  react(key);
  seen.add(key);
  const n = ROOM_NOTES[key];
  note?.win.remove();
  const body = document.createElement("div");
  body.innerHTML = `<p style="margin:0 0 10px;max-width:34ch"></p>`;
  body.querySelector("p").textContent = n.body;
  if (n.link) {
    const a = document.createElement("a");
    a.className = "btn"; a.href = n.link.href; a.textContent = n.link.label;
    body.append(a);
  }
  const foot = document.createElement("p");
  foot.style.cssText = "margin:10px 0 0;font-size:.85rem;color:var(--muted)";
  foot.textContent = `${seen.size} of ${Object.keys(ROOM_NOTES).length} things found`;
  body.append(foot);
  note = makeWindow({ title: n.title, body });
  note.win.style.cssText = `position:fixed;z-index:45;width:300px;left:${Math.min(e.clientX + 12, innerWidth - 316)}px;top:${Math.min(Math.max(e.clientY - 60, 90), innerHeight - 260)}px`;
  note.min.textContent = "×";
  note.min.setAttribute("aria-label", "Close");
  note.min.onclick = () => note.win.remove();
  document.body.append(note.win);
  if (seen.size === Object.keys(ROOM_NOTES).length) toast("You found everything in the room.");
}

// Each prop does a little something when clicked.
function react(key) {
  const p = props[key];
  if (key === "lamp") tweak.set("lamp", !tweak.state.lamp);
  if (key === "books") p.userData.books.forEach((b, i) => {
    const y0 = b.position.y;
    setTimeout(() => tween(300, k => { b.position.y = y0 + Math.sin(k * Math.PI) * 0.2; }), i * 18);
  });
  if (key === "synth") p.userData.knobs.forEach((k, i) => tween(600, t => { k.rotation.y = t * Math.PI * (2 + i); }));
  if (key === "jar") { const y0 = p.position.y; tween(500, k => { p.position.y = y0 + Math.sin(k * Math.PI) * 0.4; p.rotation.y = k * Math.PI * 2; }); addBee(); }
  if (key === "plant") waterPlant();
  if (key === "computer") toast("Render at 63%. Still.");
  if (key === "window") tweak.set("night", !tweak.state.night);
}

let growth = 1;
function waterPlant() {
  const from = growth;
  growth = Math.min(growth + 0.25, 2.5);
  tween(700, k => plant.userData.leaves.scale.setScalar(THREE.MathUtils.lerp(from, growth, k)));
  if (growth === 2.5) toast("That's as big as it gets.");
}

// ---------------------------------------------------------------- tweak
const WALLS = { peach: ["#F6EBDD", "#F3D9C9"], sage: ["#E3EAD5", "#DDE8C9"], sky: ["#E1ECF6", "#CFE0F0"], lilac: ["#ECE4F6", "#DCD0F0"] };
const FLOORS = { oak: "#B5651D", walnut: "#6B3E22", birch: "#D9B98C" };
const tweak = createTweak({
  id: "about",
  title: "Tweak the room",
  controls: [
    { type: "choice", key: "wall", label: "Walls", value: "peach", options: Object.entries(WALLS).map(([k, v]) => ({ value: k, label: k[0].toUpperCase() + k.slice(1), colors: v })) },
    { type: "choice", key: "floor", label: "Floor", value: "oak", options: Object.entries(FLOORS).map(([k, v]) => ({ value: k, label: k[0].toUpperCase() + k.slice(1), colors: [v] })) },
    { type: "toggle", key: "lamp", label: "Lamp on", value: false },
    { type: "toggle", key: "night", label: "Night outside", value: false },
    { type: "button", label: "Water the plant", action: () => waterPlant() },
    { type: "button", label: "Let a bee in", ghost: true, action: () => addBee() },
  ],
  onChange: s => {
    wallMat.color.set(WALLS[s.wall][0]);
    stage.style.background = WALLS[s.wall][1];
    floorMat.color.set(FLOORS[s.floor]);
    const on = s.lamp;
    lampLight.intensity = on ? 40 : 0;
    lampCone.material.opacity = on ? 0.16 : 0;
    props.lamp.userData.bulb.material.emissiveIntensity = on ? 2 : 0;
    skyMat.color.set(s.night ? "#1B2550" : "#BFD7EA");
    skyMat.emissive.set(s.night ? "#1B2550" : "#BFD7EA");
    sun.intensity = s.night ? 0.25 : 2.2;
    hemi.intensity = s.night ? 0.45 : 1.7;
    props.window.userData.ball.material.color.set(s.night ? "#2F6690" : "#7FB069");
  },
});

// ---------------------------------------------------------------- page copy
document.querySelector("[data-tagline]").textContent = ME.tagline;
const sections = document.querySelector("[data-sections]");
for (const s of ABOUT_SECTIONS) {
  const el = document.createElement("article");
  el.className = "about-card";
  el.innerHTML = `<h3></h3>`;
  el.querySelector("h3").textContent = s.title;
  if (s.body) { const p = document.createElement("p"); p.textContent = s.body; el.append(p); }
  if (s.list) {
    const ul = document.createElement("ul");
    ul.className = "tags";
    s.list.forEach(t => { const li = document.createElement("li"); li.textContent = t; ul.append(li); });
    el.append(ul);
  }
  sections.append(el);
}
const links = document.querySelector("[data-links]");
if (ME.email) { const a = document.createElement("a"); a.className = "btn"; a.href = `mailto:${ME.email}`; a.textContent = "Email me"; links.append(a); }
ME.links.forEach(l => { const a = document.createElement("a"); a.className = "btn ghost"; a.href = l.href; a.textContent = l.label; links.append(a); });
if (!links.children.length) links.closest("section").hidden = true;

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
  controls.update();
  const m = reducedMotion ? 0 : 1;
  plant.userData.leaves.rotation.y = Math.sin(t * 0.6) * 0.05 * m;
  roomBees.forEach(b => {
    const a = t * 0.9 * m + b.userData.phase;
    const prev = b.position.clone();
    b.position.set(1.2 + Math.cos(a) * 2.2, 2.6 + Math.sin(a * 2.1) * 0.6, 0.2 + Math.sin(a) * 2.2);
    if (m) b.lookAt(prev.lerp(b.position, 2)); // face direction of travel
    flapWings(b, t + b.userData.phase);
  });
  renderer.render(scene, camera);
});
addBee();
