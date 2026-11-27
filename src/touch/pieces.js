// TouchDesigner-style generative pieces. Each piece owns its scene and draws with the shared renderer.
// Interface: { key, name, op, family, uses, controls, create(renderer) -> { render(t, dt, input, p), resize(w, h), dispose() } }
import * as THREE from "three";
import { SimplexNoise } from "three/addons/math/SimplexNoise.js";
import { SNOISE, HSV, PALETTES, PALETTE_GLSL } from "./glsl.js";

const paletteControl = (value = "signal") => ({
  type: "choice", key: "palette", label: "Palette", value,
  options: Object.entries(PALETTES).map(([k, v]) => ({ value: k, label: k[0].toUpperCase() + k.slice(1), colors: v.swatch })),
});
const palUniforms = () => ({ uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() } });
// Raw ShaderMaterials skip colour management, so feed them sRGB values directly.
function setPal(u, key) { PALETTES[key].swatch.forEach((hex, i) => u["uC" + i].value.set(hex).convertLinearToSRGB()); }
// CPU twin of the GLSL pal(): cycle through the swatch colours.
const _pc = {};
function palColor(key, t, out) {
  const sw = _pc[key] ??= PALETTES[key].swatch.map(h => new THREE.Color(h));
  t = (((t % 1) + 1) % 1) * 3;
  const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f);
  return out.copy(sw[i % 3]).lerp(sw[(i + 1) % 3], k);
}

const FULLSCREEN_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
function fullscreen(material) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  return { scene, camera: new THREE.Camera() };
}

// ---------------------------------------------------------------- 1. noise terrain (SOP)
const terrain = {
  key: "terrain", name: "Noise terrain", op: "noise1", family: "SOP", uses: ["mouse", "audio"],
  blurb: "A grid pushed up by layered simplex noise. Low-poly because every triangle gets one flat normal. Your cursor raises a hill, sound makes the whole thing breathe.",
  controls: [
    { type: "range", key: "amp", label: "Amplitude", min: 0, max: 8, step: 0.1, value: 4 },
    { type: "range", key: "freq", label: "Period", min: 0.02, max: 0.2, step: 0.005, value: 0.07 },
    { type: "range", key: "speed", label: "Speed", min: 0, max: 1, step: 0.01, value: 0.15 },
    { type: "range", key: "res", label: "Resolution", min: 10, max: 90, step: 1, value: 46 },
    { type: "toggle", key: "wire", label: "Wireframe", value: true },
    paletteControl("signal"),
  ],
  create(renderer) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#16122B");
    scene.fog = new THREE.Fog("#16122B", 30, 70);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    camera.position.set(0, 16, 26);
    camera.lookAt(0, 0, 0);
    const uniforms = { uTime: { value: 0 }, uAmp: { value: 4 }, uFreq: { value: 0.07 }, uLevel: { value: 0 }, uMouse: { value: new THREE.Vector3(0, 0, 999) }, uWire: { value: 0 }, uFogColor: { value: new THREE.Color("#16122B") }, ...palUniforms() };
    const vertexShader = SNOISE + /* glsl */ `
      uniform float uTime, uAmp, uFreq, uLevel; uniform vec3 uMouse;
      varying vec3 vW; varying float vH;
      void main(){
        vec3 p = position;
        float h = fbm(vec3(p.x*uFreq, p.z*uFreq, uTime)) * uAmp * (1.0 + uLevel*2.5);
        float d = distance(p.xz, uMouse.xz);
        h += exp(-d*d*0.02) * 5.0 * step(uMouse.z, 900.0);
        p.y += h;
        vH = h / max(uAmp, 0.01);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`;
    const fragmentShader = PALETTE_GLSL + /* glsl */ `
      uniform float uTime, uWire; uniform vec3 uFogColor;
      varying vec3 vW; varying float vH;
      void main(){
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        float diff = clamp(dot(n, normalize(vec3(0.4, 1.0, 0.3))), 0.0, 1.0);
        vec3 col = pal(vH*0.35 + 0.5 + uTime*0.05) * (0.3 + 0.8*diff);
        if (uWire > 0.5) col = mix(pal(vH*0.35 + 0.8), vec3(1.0), 0.4);
        float fog = smoothstep(28.0, 60.0, length(vW - cameraPosition));
        gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
      }`;
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
    const wireMat = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uWire: { value: 1 } }, vertexShader, fragmentShader, wireframe: true, transparent: true, depthTest: true });
    let mesh, wire, res = 0;
    const build = n => {
      if (mesh) { scene.remove(mesh, wire); mesh.geometry.dispose(); }
      const g = new THREE.PlaneGeometry(60, 60, n, n).rotateX(-Math.PI / 2).toNonIndexed();
      mesh = new THREE.Mesh(g, mat);
      wire = new THREE.Mesh(g, wireMat);
      wire.position.y = 0.03;
      scene.add(mesh, wire);
      res = n;
    };
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
    return {
      render(t, dt, input, p) {
        if (p.res !== res) build(p.res);
        wire.visible = p.wire;
        setPal(uniforms, p.palette);
        uniforms.uTime.value += dt * p.speed;
        uniforms.uAmp.value = p.amp;
        uniforms.uFreq.value = p.freq;
        uniforms.uLevel.value = THREE.MathUtils.lerp(uniforms.uLevel.value, input.level, 0.2);
        if (input.inside) {
          ray.setFromCamera({ x: input.mx, y: input.my }, camera);
          if (ray.ray.intersectPlane(plane, hitP)) uniforms.uMouse.value.copy(hitP);
        } else uniforms.uMouse.value.set(0, 0, 999);
        camera.position.x = Math.sin(t * 0.05) * 6;
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      },
      resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); },
      dispose() { mesh.geometry.dispose(); mat.dispose(); wireMat.dispose(); },
    };
  },
};

// ---------------------------------------------------------------- 2. feedback loop (TOP)
const feedback = {
  key: "feedback", name: "Feedback loop", op: "feedback1", family: "TOP", uses: ["mouse", "audio"],
  blurb: "The last frame is fed back in, zoomed, rotated and hue-shifted a little, then your cursor paints on top. The classic TouchDesigner feedback TOP, in one shader.",
  controls: [
    { type: "range", key: "zoom", label: "Zoom", min: 0.97, max: 1.04, step: 0.001, value: 1.012 },
    { type: "range", key: "rotate", label: "Rotate", min: -0.05, max: 0.05, step: 0.001, value: 0.008 },
    { type: "range", key: "decay", label: "Decay", min: 0.85, max: 0.999, step: 0.001, value: 0.975 },
    { type: "range", key: "hue", label: "Hue shift", min: 0, max: 0.05, step: 0.001, value: 0.006 },
    { type: "range", key: "brush", label: "Brush size", min: 0.01, max: 0.2, step: 0.005, value: 0.06 },
    { type: "choice", key: "shape", label: "Brush", value: "hex", options: [{ value: "hex", label: "Hexagon" }, { value: "circle", label: "Circle" }, { value: "tri", label: "Triangle" }] },
    paletteControl("signal"),
  ],
  create(renderer) {
    const rtOpts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    let a = new THREE.WebGLRenderTarget(4, 4, rtOpts), b = a.clone();
    const u = { uPrev: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2(0.5, 0.5) }, uTime: { value: 0 }, uZoom: { value: 1 }, uRot: { value: 0 }, uDecay: { value: 0.97 }, uHue: { value: 0 }, uBrush: { value: 0.05 }, uShape: { value: 0 }, uLevel: { value: 0 }, uDraw: { value: 1 }, ...palUniforms() };
    const step = new THREE.ShaderMaterial({
      uniforms: u, vertexShader: FULLSCREEN_VERT,
      fragmentShader: SNOISE + HSV + PALETTE_GLSL + /* glsl */ `
        uniform sampler2D uPrev; uniform vec2 uRes, uMouse; uniform float uTime, uZoom, uRot, uDecay, uHue, uBrush, uShape, uLevel, uDraw;
        varying vec2 vUv;
        float sdHex(vec2 p, float r){ p = abs(p); return max(dot(p, normalize(vec2(1.0, 1.732))), p.x) - r; }
        float sdTri(vec2 p, float r){ const float k = sqrt(3.0); p.x = abs(p.x) - r; p.y = p.y + r/k; if(p.x + k*p.y > 0.0) p = vec2(p.x - k*p.y, -k*p.x - p.y)/2.0; p.x -= clamp(p.x, -2.0*r, 0.0); return -length(p)*sign(p.y); }
        void main(){
          vec2 asp = vec2(uRes.x/uRes.y, 1.0);
          vec2 c = (vUv - 0.5) * asp;
          float s = sin(uRot), co = cos(uRot);
          c = mat2(co, -s, s, co) * c / (uZoom + uLevel*0.02);
          // a little noise warp keeps it alive
          c += vec2(snoise(vec3(c*3.0, uTime*0.2)), snoise(vec3(c*3.0 + 7.0, uTime*0.2))) * 0.002;
          vec3 prev = texture2D(uPrev, c / asp + 0.5).rgb;
          vec3 hsv = rgb2hsv(prev); hsv.x = fract(hsv.x + uHue); prev = hsv2rgb(hsv) * uDecay;
          vec2 m = (vUv - uMouse) * asp;
          float r = uBrush * (1.0 + uLevel*3.0);
          float d = uShape < 0.5 ? sdHex(m, r) : uShape < 1.5 ? length(m) - r : sdTri(m, r);
          float ink = (1.0 - smoothstep(0.0, 0.004, abs(d) - 0.004)) * uDraw;
          vec3 col = max(prev, pal(uTime*0.15) * ink);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const show = new THREE.ShaderMaterial({ uniforms: { uTex: { value: null } }, vertexShader: FULLSCREEN_VERT, fragmentShader: `uniform sampler2D uTex; varying vec2 vUv; void main(){ vec3 c = texture2D(uTex, vUv).rgb; gl_FragColor = vec4(c + vec3(0.086,0.071,0.169)*(1.0-length(c)), 1.0); }` });
    const stepQ = fullscreen(step), showQ = fullscreen(show);
    const shapes = { hex: 0, circle: 1, tri: 2 };
    return {
      render(t, dt, input, p) {
        setPal(u, p.palette);
        Object.assign(u.uZoom, { value: p.zoom }); u.uRot.value = p.rotate; u.uDecay.value = p.decay; u.uHue.value = p.hue; u.uBrush.value = p.brush;
        u.uShape.value = shapes[p.shape]; u.uTime.value = t; u.uLevel.value = input.level;
        // no cursor: draw a slow lissajous so the piece is never empty
        if (input.inside) u.uMouse.value.set(input.mx * 0.5 + 0.5, input.my * 0.5 + 0.5);
        else u.uMouse.value.set(0.5 + Math.sin(t * 0.7) * 0.25, 0.5 + Math.sin(t * 1.1) * 0.2);
        u.uPrev.value = a.texture;
        renderer.setRenderTarget(b);
        renderer.render(stepQ.scene, stepQ.camera);
        renderer.setRenderTarget(null);
        show.uniforms.uTex.value = b.texture;
        renderer.render(showQ.scene, showQ.camera);
        [a, b] = [b, a];
      },
      resize(w, h) { const pr = renderer.getPixelRatio(); a.setSize(w * pr, h * pr); b.setSize(w * pr, h * pr); u.uRes.value.set(w, h); },
      dispose() { a.dispose(); b.dispose(); step.dispose(); show.dispose(); },
    };
  },
};

// ---------------------------------------------------------------- 3. particle flow (POP)
const particles = {
  key: "particles", name: "Flow field", op: "particle1", family: "POP", uses: ["mouse", "audio"],
  blurb: "Thousands of points follow a noise-driven vector field and leave fading trails. Hold the mouse down to pull them in.",
  controls: [
    { type: "range", key: "count", label: "Particles", min: 2000, max: 40000, step: 1000, value: 18000 },
    { type: "range", key: "speed", label: "Speed", min: 0.1, max: 3, step: 0.05, value: 1 },
    { type: "range", key: "scale", label: "Field scale", min: 0.3, max: 4, step: 0.05, value: 1.4 },
    { type: "range", key: "trail", label: "Trails", min: 0, max: 0.98, step: 0.01, value: 0.9 },
    { type: "range", key: "size", label: "Point size", min: 1, max: 4, step: 0.1, value: 1.6 },
    paletteControl("ember"),
  ],
  create(renderer) {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    const noise = new SimplexNoise();
    const MAX = 40000;
    const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), life = new Float32Array(MAX);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: 1.6, vertexColors: true, sizeAttenuation: false, transparent: true, opacity: 0.9 });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    const fade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: "#16122B", transparent: true, opacity: 0.1, depthTest: false }));
    const fadeScene = new THREE.Scene(); fadeScene.add(fade);
    let aspect = 1, palKey = "";
    const c = new THREE.Color();
    const spawn = (i, k) => {
      pos[i * 3] = (Math.random() * 2 - 1) * aspect; pos[i * 3 + 1] = Math.random() * 2 - 1;
      life[i] = Math.random() * 4;
      palColor(k, Math.random(), c).toArray(col, i * 3);
    };
    for (let i = 0; i < MAX; i++) spawn(i, "ember");
    let first = true;
    return {
      render(t, dt, input, p) {
        const n = p.count;
        if (p.palette !== palKey) { palKey = p.palette; for (let i = 0; i < MAX; i++) palColor(palKey, Math.random(), c).toArray(col, i * 3); geo.attributes.color.needsUpdate = true; }
        geo.setDrawRange(0, n);
        mat.size = p.size * renderer.getPixelRatio();
        const sp = p.speed * dt * 0.35 * (1 + input.level * 4), sc = p.scale, tt = t * 0.08;
        const mx = input.mx * aspect, my = input.my;
        for (let i = 0; i < n; i++) {
          const x = pos[i * 3], y = pos[i * 3 + 1];
          const a = noise.noise3d(x * sc, y * sc, tt) * Math.PI * 2;
          let vx = Math.cos(a), vy = Math.sin(a);
          if (input.inside && input.down) { const dx = mx - x, dy = my - y, d = Math.hypot(dx, dy) + 0.05; vx += dx / d * 1.6; vy += dy / d * 1.6; }
          pos[i * 3] = x + vx * sp; pos[i * 3 + 1] = y + vy * sp;
          life[i] -= dt;
          if (life[i] < 0 || Math.abs(pos[i * 3]) > aspect || Math.abs(pos[i * 3 + 1]) > 1) { spawn(i, palKey); }
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        renderer.autoClear = false;
        if (first) { renderer.setClearColor("#16122B", 1); renderer.clear(); first = false; }
        fade.material.opacity = 1 - p.trail;
        renderer.render(fadeScene, camera);
        renderer.render(scene, camera);
        renderer.autoClear = true;
      },
      resize(w, h) { aspect = w / h; camera.left = -aspect; camera.right = aspect; camera.updateProjectionMatrix(); first = true; },
      dispose() { geo.dispose(); mat.dispose(); },
    };
  },
};

// ---------------------------------------------------------------- 4. instancing (Geometry COMP)
const instancing = {
  key: "instancing", name: "Instance field", op: "geo1", family: "COMP", uses: ["mouse", "audio"],
  blurb: "One low-poly shape copied hundreds of times. Noise and sound drive each copy's height, spin and colour. Move the cursor to send ripples through the grid.",
  controls: [
    { type: "range", key: "grid", label: "Grid size", min: 6, max: 40, step: 1, value: 22 },
    { type: "range", key: "height", label: "Height", min: 0, max: 6, step: 0.1, value: 2.5 },
    { type: "range", key: "speed", label: "Speed", min: 0, max: 2, step: 0.05, value: 0.5 },
    { type: "range", key: "twist", label: "Twist", min: 0, max: 3, step: 0.05, value: 0.8 },
    { type: "choice", key: "shape", label: "Shape", value: "ico", options: [{ value: "ico", label: "Gem" }, { value: "box", label: "Box" }, { value: "cone", label: "Cone" }, { value: "hex", label: "Hex" }] },
    paletteControl("signal"),
  ],
  create(renderer) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#16122B");
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight("#B48CF2", "#16122B", 1.2));
    const d = new THREE.DirectionalLight("#ffffff", 2.4); d.position.set(5, 10, 3); scene.add(d);
    const pl = new THREE.PointLight("#FF4FA3", 60, 30); pl.position.set(0, 4, 0); scene.add(pl);
    const geos = {
      ico: new THREE.IcosahedronGeometry(0.42, 0), box: new THREE.BoxGeometry(0.6, 0.6, 0.6),
      cone: new THREE.ConeGeometry(0.4, 0.9, 5), hex: new THREE.CylinderGeometry(0.45, 0.45, 0.5, 6),
    };
    const mat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.5, metalness: 0.1 });
    const noise = new SimplexNoise();
    let mesh, key = "";
    const o = new THREE.Object3D(), c = new THREE.Color(), mouse = new THREE.Vector3(999, 0, 999);
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let ripple = 0;
    return {
      render(t, dt, input, p) {
        const k = p.grid + p.shape;
        if (k !== key) {
          if (mesh) scene.remove(mesh);
          mesh = new THREE.InstancedMesh(geos[p.shape], mat, p.grid * p.grid);
          scene.add(mesh); key = k;
        }
        if (input.inside) { ray.setFromCamera({ x: input.mx, y: input.my }, camera); ray.ray.intersectPlane(plane, mouse); }
        ripple += dt;
        const n = p.grid, half = (n - 1) / 2;
        let i = 0;
        for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
          const px = x - half, pz = z - half;
          const nz = noise.noise3d(px * 0.12, pz * 0.12, t * p.speed * 0.4);
          const dm = Math.hypot(px - mouse.x, pz - mouse.z);
          const wave = Math.sin(dm * 0.9 - ripple * 5) * Math.exp(-dm * 0.18) * (input.inside ? 1 : 0);
          const h = (nz * 0.5 + 0.5) * p.height * (1 + input.level * 3) + wave * 1.2;
          o.position.set(px, h, pz);
          o.rotation.set(0, nz * p.twist * Math.PI + t * p.twist * 0.3, h * 0.2 * p.twist);
          o.scale.setScalar(0.6 + (nz * 0.5 + 0.5) * 0.6);
          o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix);
          const ct = nz * 0.5 + 0.5 + t * 0.03;
          mesh.setColorAt(i, palColor(p.palette, ct, c));
          i++;
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
        const r = n * 0.95;
        camera.position.set(Math.sin(t * 0.08) * r, r * 0.75, Math.cos(t * 0.08) * r);
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      },
      resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); },
      dispose() { Object.values(geos).forEach(g => g.dispose()); mat.dispose(); },
    };
  },
};

// ---------------------------------------------------------------- 5. webcam hex mosaic (TOP)
const mosaic = {
  key: "mosaic", name: "Hex mosaic", op: "glsl1", family: "TOP", uses: ["video", "mouse"],
  blurb: "Your webcam, rebuilt from hexagons and mapped through a palette. Without a camera it chews on noise instead. Nothing leaves your browser.",
  controls: [
    { type: "range", key: "cells", label: "Cells across", min: 12, max: 120, step: 1, value: 48 },
    { type: "range", key: "contrast", label: "Contrast", min: 0.5, max: 3, step: 0.05, value: 1.4 },
    { type: "range", key: "gap", label: "Gap", min: 0, max: 0.3, step: 0.01, value: 0.08 },
    { type: "range", key: "cycle", label: "Colour cycle", min: 0, max: 1, step: 0.01, value: 0.15 },
    { type: "toggle", key: "mirror", label: "Mirror", value: true },
    paletteControl("honey"),
  ],
  create(renderer, ctx) {
    const u = { uTex: { value: null }, uHasCam: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uCells: { value: 48 }, uContrast: { value: 1.4 }, uGap: { value: 0.08 }, uTime: { value: 0 }, uCycle: { value: 0.15 }, uMirror: { value: 1 }, uMouse: { value: new THREE.Vector2() }, uCamAspect: { value: 4 / 3 }, ...palUniforms() };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, vertexShader: FULLSCREEN_VERT,
      fragmentShader: SNOISE + PALETTE_GLSL + /* glsl */ `
        uniform sampler2D uTex; uniform float uHasCam, uCells, uContrast, uGap, uTime, uCycle, uMirror, uCamAspect; uniform vec2 uRes, uMouse;
        varying vec2 vUv;
        vec4 hexCoords(vec2 uv){
          const vec2 r = vec2(1.0, 1.732); vec2 h = r*0.5;
          vec2 a = mod(uv, r) - h; vec2 b = mod(uv - h, r) - h;
          vec2 gv = dot(a,a) < dot(b,b) ? a : b;
          return vec4(gv, uv - gv);
        }
        float hexDist(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.0,1.732))), p.x); }
        void main(){
          vec2 asp = vec2(uRes.x/uRes.y, 1.0);
          vec2 uv = vUv * asp * uCells / asp.x;
          vec4 hc = hexCoords(uv);
          vec2 center = hc.zw / (uCells / asp.x) / asp;   // back to 0..1
          float lum;
          if (uHasCam > 0.5) {
            vec2 cu = center;
            if (uMirror > 0.5) cu.x = 1.0 - cu.x;
            // cover-fit the camera frame
            float s = (uRes.x/uRes.y) / uCamAspect;
            cu = s > 1.0 ? vec2(cu.x, (cu.y - 0.5)/s + 0.5) : vec2((cu.x - 0.5)*s + 0.5, cu.y);
            vec3 c = texture2D(uTex, cu).rgb;
            lum = dot(c, vec3(0.299, 0.587, 0.114));
          } else {
            lum = fbm(vec3(center*3.0, uTime*0.15)) * 0.5 + 0.5;
            lum += 0.35 * exp(-distance(center*asp, uMouse*asp) * 6.0);
          }
          lum = clamp((lum - 0.5) * uContrast + 0.5, 0.0, 1.0);
          float d = hexDist(hc.xy);
          float edge = smoothstep(0.5 - uGap, 0.5 - uGap + 0.02, d);
          vec3 col = pal(lum * 0.8 + uTime * uCycle * 0.2);
          col *= 0.75 + 0.35 * smoothstep(0.5, 0.0, d);   // fake bevel per cell
          gl_FragColor = vec4(mix(col, vec3(0.086,0.071,0.169), edge), 1.0);
        }`,
    });
    const q = fullscreen(mat);
    return {
      render(t, dt, input, p) {
        setPal(u, p.palette);
        u.uCells.value = p.cells; u.uContrast.value = p.contrast; u.uGap.value = p.gap; u.uCycle.value = p.cycle; u.uMirror.value = p.mirror ? 1 : 0;
        u.uTime.value = t;
        u.uMouse.value.set(input.mx * 0.5 + 0.5, input.my * 0.5 + 0.5);
        const v = ctx.video;
        if (v && v.readyState >= 2) {
          if (!u.uTex.value || u.uTex.value.image !== v) { u.uTex.value = new THREE.VideoTexture(v); u.uTex.value.colorSpace = THREE.SRGBColorSpace; }
          u.uHasCam.value = 1; u.uCamAspect.value = v.videoWidth / v.videoHeight;
        } else u.uHasCam.value = 0;
        renderer.render(q.scene, q.camera);
      },
      resize(w, h) { u.uRes.value.set(w, h); },
      dispose() { mat.dispose(); u.uTex.value?.dispose(); },
    };
  },
};

export const PIECES = [terrain, feedback, particles, instancing, mosaic];
