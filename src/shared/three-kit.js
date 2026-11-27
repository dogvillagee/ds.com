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
    cache.set(name, loader.loadAsync(`/models/${name}.glb`).then(gltf => {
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
