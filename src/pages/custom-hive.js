// The custom hive design: a brood box with an observation window. A clear plastic panel sits over the
// frames, and a hinged wooden cover closes over that. Click the model (or the button) to open/close it.
import { THREE, setupRenderer, autoResize, loadModel, flapWings, flatMat, tween } from "../shared/three-kit.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { reducedMotion } from "../shared/ui.js";

export function customHive(root) {
  if (!root) return;
  const canvas = root.querySelector("canvas");
  const btn = root.querySelector("button");
  const renderer = setupRenderer(canvas, { alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(4.2, 3.2, 6.2);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.enableZoom = false; // page scroll wins over zoom here
  controls.target.set(0, 1.1, 0);
  autoResize(renderer, camera);

  scene.add(new THREE.HemisphereLight(0xfff6d8, 0xc77d0a, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(4, 8, 6);
  sun.castShadow = true;
  scene.add(sun);

  const box = (w, h, d, c, x, y, z, extra) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flatMat(c, extra));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const hive = new THREE.Group();
  scene.add(hive);
  const W = 2.0, D = 1.7, H = 1.2, wall = 0.1, base = 0.35;
  // stand + floor
  hive.add(box(2.3, 0.12, 2.0, "#7A4E2D", 0, 0.06, 0));
  for (const [x, z] of [[-1, -0.85], [1, -0.85], [-1, 0.85], [1, 0.85]]) hive.add(box(0.14, 0.3, 0.14, "#5C3A22", x, -0.1, z));
  // brood box: back, sides and a front with a big window cut-out (front = +z)
  const wood = "#F2C14E";
  hive.add(box(W, H, wall, wood, 0, base + H / 2, -D / 2));
  hive.add(box(wall, H, D, wood, -W / 2, base + H / 2, 0));
  hive.add(box(wall, H, D, wood, W / 2, base + H / 2, 0));
  hive.add(box(W, 0.2, wall, wood, 0, base + 0.1, D / 2));            // below the window
  hive.add(box(W, 0.2, wall, wood, 0, base + H - 0.1, D / 2));        // above the window
  hive.add(box(0.22, H - 0.4, wall, wood, -W / 2 + 0.11, base + H / 2, D / 2));
  hive.add(box(0.22, H - 0.4, wall, wood, W / 2 - 0.11, base + H / 2, D / 2));
  hive.add(box(0.5, 0.05, 0.02, "#2B2118", 0, base + 0.04, D / 2 + 0.06)); // entrance
  // frames of comb, seen through the window
  for (let i = 0; i < 8; i++) {
    const x = -W / 2 + 0.25 + i * ((W - 0.5) / 7);
    hive.add(box(0.05, H - 0.2, D - 0.3, i % 2 ? "#E9A100" : "#F7C948", x, base + H / 2, 0));
    hive.add(box(0.08, 0.05, D - 0.15, "#C98E5A", x, base + H - 0.08, 0));
  }
  // second box (super) + roof
  hive.add(box(W, 0.6, D, "#FFE08A", 0, base + H + 0.3, 0));
  hive.add(box(0.7, 0.07, 0.04, "#C77D0A", 0, base + H + 0.35, D / 2 + 0.02));
  hive.add(box(W + 0.15, 0.1, D + 0.15, "#EDEDED", 0, base + H + 0.65, 0));
  hive.add(box(W + 0.05, 0.06, D + 0.05, "#BDBDBD", 0, base + H + 0.73, 0));
  // clear plastic panel over the window
  const plastic = box(W - 0.4, H - 0.38, 0.03, "#CFE8FF", 0, base + H / 2, D / 2 + 0.07,
    { transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1 });
  hive.add(plastic);
  // hinged cover: pivot along the bottom edge of the window, swings down to open
  const hinge = new THREE.Group();
  hinge.position.set(0, base + 0.2, D / 2 + 0.11);
  const cover = box(W - 0.3, H - 0.32, 0.06, "#C98E5A", 0, (H - 0.32) / 2, 0.03);
  const knob = box(0.16, 0.08, 0.08, "#5C3A22", 0, H - 0.45, 0.09);
  hinge.add(cover, knob);
  hive.add(hinge);

  // a few bees on the frames, visible when the cover is open
  const bees = [];
  for (let i = 0; i < 5; i++) {
    loadModel("bee").then(b => {
      b.scale.setScalar(0.22);
      b.userData.home = new THREE.Vector3(-0.7 + i * 0.35, base + 0.4 + (i % 3) * 0.25, D / 2 - 0.05);
      b.position.copy(b.userData.home);
      hive.add(b);
      bees.push(b);
    });
  }

  let open = false;
  const setOpen = async want => {
    open = want;
    btn.textContent = open ? "Close the cover" : "Open the cover";
    btn.setAttribute("aria-pressed", open);
    const from = hinge.rotation.x, to = open ? Math.PI / 2 * 0.98 : 0;
    await tween(reducedMotion ? 1 : 700, k => { hinge.rotation.x = from + (to - from) * k; });
  };
  btn.addEventListener("click", () => setOpen(!open));
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let down;
  canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    if (ray.intersectObject(hive, true).length) setOpen(!open);
  });
  canvas.addEventListener("pointermove", e => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    canvas.style.cursor = ray.intersectObject(hive, true).length ? "pointer" : "";
  });

  // only render while on screen
  let visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  let t = 0;
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    t += 0.016;
    controls.update();
    bees.forEach((b, i) => {
      const h = b.userData.home;
      b.position.set(h.x + Math.sin(t * 0.8 + i) * 0.12, h.y + Math.cos(t * 1.1 + i * 2) * 0.06, h.z);
      b.rotation.set(-Math.PI / 2, 0, t * 0.5 + i);  // crawling on the comb, facing the window
      flapWings(b, t + i, 12);
    });
    renderer.render(scene, camera);
  });
}
