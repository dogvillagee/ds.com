// TouchDesigner page: one canvas, five live pieces, a network editor to switch between them.
import * as THREE from "three";
import { mountNav, makeWindow, reducedMotion, toast, store } from "../shared/ui.js";
import { PIECES } from "../touch/pieces.js";

mountNav();

const stage = document.querySelector(".stage");
const canvas = stage.querySelector("canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

// ---------------------------------------------------------------- inputs (mouse CHOP, audio CHOP, video TOP)
const input = { mx: 0, my: 0, inside: false, down: false, level: 0, bass: 0 };
const ctx = { video: null };
canvas.addEventListener("pointermove", e => {
  const r = canvas.getBoundingClientRect();
  input.mx = ((e.clientX - r.left) / r.width) * 2 - 1;
  input.my = -((e.clientY - r.top) / r.height) * 2 + 1;
  input.inside = true;
});
canvas.addEventListener("pointerleave", () => { input.inside = false; input.down = false; });
canvas.addEventListener("pointerdown", e => { input.down = true; input.inside = true; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointerup", () => { input.down = false; });

let analyser, bins;
async function useMic() {
  if (analyser) return toast("Microphone is already on.");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ac = new AudioContext();
    analyser = ac.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.7;
    ac.createMediaStreamSource(stream).connect(analyser);
    bins = new Uint8Array(analyser.frequencyBinCount);
    setLive("audio", true);
    toast("Microphone on. Make some noise.");
  } catch {
    toast("No microphone access. Allow it in the address bar to use sound.");
  }
}
async function useCam() {
  if (ctx.video) return toast("Camera is already on.");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.srcObject = stream;
    await v.play();
    ctx.video = v;
    setLive("video", true);
    toast("Camera on. It stays in your browser.");
  } catch {
    toast("No camera access. Allow it in the address bar to use the webcam.");
  }
}
function readAudio() {
  if (!analyser) { input.level = 0; return; }
  analyser.getByteFrequencyData(bins);
  let s = 0, b = 0;
  for (let i = 0; i < bins.length; i++) { s += bins[i]; if (i < 8) b += bins[i]; }
  input.level = THREE.MathUtils.lerp(input.level, s / bins.length / 255 * 2, 0.3);
  input.bass = b / 8 / 255;
}

// ---------------------------------------------------------------- network editor
const FAMILY = { TOP: "#8A6BEA", SOP: "#4C8DF6", POP: "#3EE6E0", COMP: "#B5B5C8", CHOP: "#6FCF97" };
const INPUTS = [
  { key: "mouse", op: "mouse1", family: "CHOP", label: "Mouse In" },
  { key: "audio", op: "audiodevin1", family: "CHOP", label: "Audio In" },
  { key: "video", op: "videodevin1", family: "TOP", label: "Video In" },
];
const net = document.createElement("div");
net.className = "network";
net.innerHTML = `<svg class="wires" aria-hidden="true"></svg>`;
const nodeEls = {};
let current = null;
function node({ key, op, family, label }, col, row, onClick) {
  const b = document.createElement(onClick ? "button" : "div");
  if (onClick) b.type = "button";
  b.className = "op";
  b.style.setProperty("--fam", FAMILY[family]);
  b.style.gridColumn = col; b.style.gridRow = row;
  b.innerHTML = `<span class="op-tile"></span><span class="op-name"></span><span class="op-fam">${family}</span>`;
  b.querySelector(".op-name").textContent = op;
  b.title = label;
  if (onClick) b.addEventListener("click", onClick);
  net.append(b);
  nodeEls[key] = b;
  return b;
}
INPUTS.forEach((n, i) => node(n, 1, i * 2 + 1));
PIECES.forEach((p, i) => node({ ...p, label: p.name }, 2, i + 1, () => select(p.key)));
node({ key: "out", op: "out1", family: "TOP", label: "Output" }, 3, 3);
const netWin = makeWindow({ title: "Network /project1", body: net, className: "net-win" });
document.body.append(netWin.win);
new IntersectionObserver(([e]) => netWin.win.classList.toggle("away", !e.isIntersecting), { threshold: 0.25 }).observe(stage);
const setCollapsed = on => { netWin.win.classList.toggle("collapsed", on); netWin.min.textContent = on ? "+" : "–"; };
netWin.min.addEventListener("click", () => setCollapsed(!netWin.win.classList.contains("collapsed")));
if (innerWidth < 720) setCollapsed(true); // phones: keep the visual visible, network one tap away

function setLive(key, on) { nodeEls[key]?.classList.toggle("live", on); drawWires(); }
setLive("mouse", true);

function drawWires() {
  const svg = net.querySelector("svg");
  const box = net.getBoundingClientRect();
  const pt = (el, side) => {
    const r = el.querySelector(".op-tile").getBoundingClientRect();
    return [side === "out" ? r.right - box.left : r.left - box.left, r.top + r.height / 2 - box.top];
  };
  const curve = ([x1, y1], [x2, y2]) => { const dx = (x2 - x1) * 0.5; return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`; };
  let d = "";
  for (const p of PIECES) {
    const on = p.key === current?.def.key;
    for (const u of p.uses) d += `<path class="${on ? "on" : ""}" d="${curve(pt(nodeEls[u], "out"), pt(nodeEls[p.key], "in"))}"/>`;
    d += `<path class="${on ? "on" : ""}" d="${curve(pt(nodeEls[p.key], "out"), pt(nodeEls.out, "in"))}"/>`;
  }
  svg.innerHTML = d;
}
new ResizeObserver(drawWires).observe(net);

// ---------------------------------------------------------------- switching pieces
// Each piece runs with the parameter values it was tuned to.
const params = Object.fromEntries(PIECES.map(p => [p.key, Object.fromEntries(p.controls.map(c => [c.key, c.value]))]));
const inputBtns = document.querySelector("[data-inputs]");
function select(key) {
  const def = PIECES.find(p => p.key === key);
  if (current?.def === def) return;
  current?.inst.dispose();
  const inst = def.create(renderer, ctx);
  current = { def, inst };
  store.set("touch:piece", key);
  Object.values(nodeEls).forEach(el => el.classList.remove("active"));
  nodeEls[key].classList.add("active");
  document.querySelector("[data-piece-name]").textContent = def.name;
  document.querySelector("[data-piece-blurb]").textContent = def.blurb;
  inputBtns.replaceChildren();
  const addBtn = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = label; b.onclick = fn; inputBtns.append(b); };
  if (def.uses.includes("audio")) addBtn("Use microphone", useMic);
  if (def.uses.includes("video")) addBtn("Use camera", useCam);
  resize();
  drawWires();
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  current?.inst.resize(w, h);
}
new ResizeObserver(resize).observe(canvas);

// keyboard: 1-5 switch pieces, like flipping between TOPs
addEventListener("keydown", e => {
  if (e.target.closest?.("input, textarea")) return;
  const i = +e.key - 1;
  if (PIECES[i]) select(PIECES[i].key);
});

select(store.get("touch:piece", "terrain"));

// ---------------------------------------------------------------- loop (+ a tiny perform-mode FPS readout, very TD)
const fpsEl = document.querySelector("[data-fps]");
let last = performance.now(), t = 0, frames = 0, acc = 0;
// ?capture: freeze the live loop and expose a fixed-step frame function, used to render the reel videos.
const capture = new URLSearchParams(location.search).has("capture");
if (capture) window.__capture = {
  select,
  frame(dt, mx, my, down) {
    Object.assign(input, { mx, my, down, inside: true });
    t += dt;
    current.inst.render(t, dt, input, params[current.def.key]);
  },
};
let onScreen = !capture;
if (!capture) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(stage);
renderer.setAnimationLoop(() => {
  if (!onScreen) { last = performance.now(); return; }
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now;
  t += reducedMotion ? dt * 0.25 : dt;
  readAudio();
  current.inst.render(t, reducedMotion ? dt * 0.25 : dt, input, params[current.def.key]);
  frames++; acc += dt;
  if (acc > 0.5) { fpsEl.textContent = `${Math.round(frames / acc)} fps`; frames = 0; acc = 0; }
  nodeEls.audio.style.setProperty("--lvl", input.level.toFixed(2));
});
