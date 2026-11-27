// Small Three.js helpers: renderer setup, GLB loading with flat shading, low-poly bee builder.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export { THREE };

export function setupRenderer(canvas, { alpha = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

/** Calls cb(w, h) now and whenever the canvas' box changes. */
export function autoResize(renderer, camera, cb) {
  const el = renderer.domElement;
  const fit = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    if (camera.isPerspectiveCamera) camera.aspect = w / h;
    camera.updateProjectionMatrix();
    cb?.(w, h);
  };
  new ResizeObserver(fit).observe(el);
  fit();
}

const loader = new GLTFLoader();
const cache = new Map();

/** Loads a GLB once; returns a fresh clone each call (materials shared, flat-shaded). */
export async function loadModel(name) {
  if (!cache.has(name)) {
    cache.set(name, loader.loadAsync(`models/${name}.glb`).then(gltf => {
      gltf.scene.traverse(o => {
        if (o.isMesh) {
          o.castShadow = o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(m => { m.flatShading = true; m.needsUpdate = true; });
        }
      });
      return gltf;
    }));
  }
  const gltf = await cache.get(name);
  const scene = gltf.scene.clone(true);
  scene.userData.animations = gltf.animations;
  return scene;
}

/** Bee wings live in the GLB as bee_wing_L / bee_wing_R. Flap them procedurally (cheaper than mixers). */
export function flapWings(bee, t, speed = 40) {
  if (!bee.userData.wings) {
    bee.userData.wings = [];
    bee.traverse(o => { if (o.name.startsWith("bee_wing")) bee.userData.wings.push(o); });
  }
  const a = Math.sin(t * speed) * 0.45 + 0.3;
  for (const w of bee.userData.wings) {
    const side = w.name.endsWith("L") ? -1 : 1;
    // Blender Y-rotation of the wing becomes a rotation about the bee's long axis in Y-up space.
    w.rotation.z = side * a;
  }
}

export function flatMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0, ...extra });
}

/** Shared sky + sun + hemisphere setup. */
export function addLights(scene, { sky = 0xbfd7ea, ground = 0x7fb069, sun = 0xffffff, intensity = 2.6 } = {}) {
  const hemi = new THREE.HemisphereLight(sky, ground, 1.1);
  const dir = new THREE.DirectionalLight(sun, intensity);
  dir.position.set(6, 10, 6);
  dir.castShadow = true;
  dir.shadow.mapSize.set(2048, 2048);
  const s = dir.shadow.camera;
  s.left = s.bottom = -12; s.right = s.top = 12; s.near = 0.5; s.far = 60;
  dir.shadow.bias = -0.0005;
  dir.shadow.normalBias = 0.02;
  scene.add(hemi, dir);
  return { hemi, dir };
}

export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Tween helper on rAF. Returns a promise. */
export function tween(ms, fn) {
  return new Promise(res => {
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms);
      fn(easeInOut(k));
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}

// Pottery profiles as [radius, height] points from foot to rim, roughly 1 unit tall.
export const POT_SHAPES = {
  vase: [[0, 0], [0.28, 0], [0.32, 0.08], [0.42, 0.35], [0.38, 0.6], [0.2, 0.82], [0.17, 0.95], [0.22, 1.05]],
  bowl: [[0, 0], [0.22, 0], [0.25, 0.05], [0.45, 0.22], [0.56, 0.42], [0.6, 0.5]],
  jar: [[0, 0], [0.3, 0], [0.38, 0.1], [0.42, 0.4], [0.36, 0.62], [0.24, 0.7], [0.24, 0.78]],
  mug: [[0, 0], [0.3, 0], [0.32, 0.05], [0.33, 0.7], [0.34, 0.75]],
  bud: [[0, 0], [0.2, 0], [0.26, 0.15], [0.24, 0.35], [0.1, 0.55], [0.08, 0.7], [0.12, 0.76]],
};

/** A thrown pot: a lathe with few segments so it reads as low-poly. Mugs get a handle. */
export function lathePot(shape, glaze, scale = 1, segments = 9) {
  const pts = POT_SHAPES[shape].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, segments), flatMat(glaze, { side: THREE.DoubleSide, roughness: 0.35 }));
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  if (shape === "mug") {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 4, 8, Math.PI), flatMat(glaze, { roughness: 0.35 }));
    h.rotation.z = -Math.PI / 2;
    h.position.set(0.33, 0.38, 0);
    g.add(h);
  }
  g.scale.setScalar(scale);
  g.userData.shape = shape;
  return g;
}
