// Nav, tweak windows, draggable windows, storage, toast. Shared by every page.
import "./style.css";

export const PAGES = [
  { href: "/", label: "Planet", color: "#7FB069" },
  { href: "/about.html", label: "About", color: "#3A86FF" },
  { href: "/blender.html", label: "Blender", color: "#FF7B54" },
  { href: "/touch.html", label: "TouchDesigner", short: "TD", color: "#5B3FD9" },
  { href: "/bees.html", label: "Bees", color: "#F2A900" },
];

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: ignore */ }
  },
};

const HEX_LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="#FFC53D" stroke="#1D2433" stroke-width="2.5" stroke-linejoin="round"/><polygon points="16,2 28,9 16,16 4,9" fill="#FFE08A"/><polygon points="16,16 28,9 28,23 16,30" fill="#F2A900"/><polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="none" stroke="#1D2433" stroke-width="2.5" stroke-linejoin="round"/></svg>`;

// Page transition: a field of hexagons grows from the click point, then shrinks away on the next page.
function hexField(color) {
  const el = document.createElement("div");
  el.className = "wipe";
  el.style.setProperty("--wipe", color);
  const size = 90, cols = Math.ceil(innerWidth / (size * 0.75)) + 2, rows = Math.ceil(innerHeight / (size * 0.866)) + 2;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const h = document.createElement("i");
    const x = c * size * 0.75 - size / 2, y = r * size * 0.866 + (c % 2) * size * 0.433 - size / 2;
    h.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size * 0.866}px`;
    h.dataset.x = x + size / 2; h.dataset.y = y + size / 2;
    el.append(h);
  }
  document.body.append(el);
  return el;
}
function stagger(el, ox, oy, out) {
  el.querySelectorAll("i").forEach(h => {
    const d = Math.hypot(h.dataset.x - ox, h.dataset.y - oy);
    h.style.transitionDelay = `${d * 0.45}ms`;
    h.classList.toggle("on", !out);
  });
}
function setupTransitions() {
  if (reducedMotion) return;
  let pending = null;
  try { pending = JSON.parse(sessionStorage.getItem("wipe") || "null"); sessionStorage.removeItem("wipe"); } catch { /* ignore */ }
  if (pending) {
    const el = hexField(pending.color);
    el.querySelectorAll("i").forEach(h => h.classList.add("on", "instant"));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.querySelectorAll("i").forEach(h => h.classList.remove("instant"));
      stagger(el, innerWidth / 2, innerHeight / 2, true);
      setTimeout(() => el.remove(), 1400);
    }));
  }
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.hasAttribute("download")) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/\.html$|\/$/.test(url.pathname) || url.pathname === location.pathname) return;
    e.preventDefault();
    go(url.href, PAGES.find(p => url.pathname === p.href)?.color ?? "#FFC53D", e.clientX, e.clientY);
  });
}
/** Navigate with the hex wipe. Pages with their own fly-to animation call this when done. */
export function go(href, color = "#FFC53D", x = innerWidth / 2, y = innerHeight / 2) {
  if (reducedMotion) { location.href = href; return; }
  const el = hexField(color);
  requestAnimationFrame(() => requestAnimationFrame(() => stagger(el, x, y, false)));
  try { sessionStorage.setItem("wipe", JSON.stringify({ color })); } catch { /* ignore */ }
  setTimeout(() => { location.href = href; }, 650);
}
addEventListener("pageshow", e => { if (e.persisted) document.querySelectorAll(".wipe").forEach(w => w.remove()); });

export function mountNav() {
  setupTransitions();
  const path = location.pathname.replace(/index\.html$/, "");
  const nav = document.createElement("nav");
  nav.className = "nav";
  nav.setAttribute("aria-label", "Main");
  nav.innerHTML = `
    <a class="nav-logo" href="/">${HEX_LOGO}<span>Daniel</span></a>
    <div class="nav-links">
      ${PAGES.map(p => `<a href="${p.href}" ${p.href === path ? 'aria-current="page"' : ""}><span class="dot" style="background:${p.color}"></span>${p.short ? `<span class="long">${p.label}</span><span class="short" aria-hidden="true">${p.short}</span>` : p.label}</a>`).join("")}
    </div>`;
  document.body.prepend(nav);
}

export function makeDraggable(win, handle) {
  let sx, sy, ox, oy, dragging = false;
  handle.addEventListener("pointerdown", e => {
    if (e.target.closest("button")) return;
    dragging = true;
    const r = win.getBoundingClientRect();
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    handle.setPointerCapture(e.pointerId);
    handle.style.cursor = "grabbing";
  });
  handle.addEventListener("pointermove", e => {
    if (!dragging) return;
    const x = Math.min(Math.max(0, ox + e.clientX - sx), innerWidth - 60);
    const y = Math.min(Math.max(0, oy + e.clientY - sy), innerHeight - 40);
    Object.assign(win.style, { left: x + "px", top: y + "px", right: "auto", bottom: "auto" });
  });
  handle.addEventListener("pointerup", () => { dragging = false; handle.style.cursor = ""; });
}

export function makeWindow({ title, body = "", className = "" }) {
  const win = document.createElement("div");
  win.className = `win ${className}`;
  win.innerHTML = `<div class="win-bar"><span class="lights"><i></i><i></i><i></i></span><span class="title"></span><button class="min" aria-label="Collapse">–</button></div><div class="win-body"></div>`;
  win.querySelector(".title").textContent = title;
  const bodyEl = win.querySelector(".win-body");
  if (typeof body === "string") bodyEl.innerHTML = body; else bodyEl.append(body);
  makeDraggable(win, win.querySelector(".win-bar"));
  return { win, body: bodyEl, bar: win.querySelector(".win-bar"), min: win.querySelector(".min") };
}

/**
 * Tweak window. controls: [{type, key, label, ...}]
 *  range:    {min, max, step, value, unit?}
 *  color:    {value}
 *  toggle:   {value}
 *  choice:   {options: [{value, label, colors?}], value}
 *  button:   {label, action}
 * onChange(state, key) fires on every change; also once at start with key = null.
 */
export function createTweak({ id, title = "Tweak", controls, onChange }) {
  const storeKey = `tweak:${id}`;
  const defaults = Object.fromEntries(controls.filter(c => c.key).map(c => [c.key, c.value]));
  const state = { ...defaults, ...store.get(storeKey, {}) };
  const { win, body, min } = makeWindow({ title, className: "tweak" });
  if (store.get(storeKey + ":collapsed", innerWidth < 720)) win.classList.add("collapsed");
  min.addEventListener("click", () => {
    win.classList.toggle("collapsed");
    store.set(storeKey + ":collapsed", win.classList.contains("collapsed"));
    min.textContent = win.classList.contains("collapsed") ? "+" : "–";
  });
  min.textContent = win.classList.contains("collapsed") ? "+" : "–";

  const setters = {};
  const fire = key => { store.set(storeKey, state); onChange(state, key); };
  const actions = document.createElement("div");
  actions.className = "actions";

  for (const c of controls) {
    if (c.type === "range") {
      const l = document.createElement("label");
      l.innerHTML = `<span class="row"><span>${c.label}</span><output></output></span><input type="range" min="${c.min}" max="${c.max}" step="${c.step ?? 0.01}">`;
      const input = l.querySelector("input"), out = l.querySelector("output");
      const show = v => { out.textContent = (+v).toFixed(c.step >= 1 ? 0 : (c.step >= 0.1 ? 1 : 2)) + (c.unit ?? ""); };
      input.value = state[c.key]; show(state[c.key]);
      input.addEventListener("input", () => { state[c.key] = +input.value; show(input.value); fire(c.key); });
      setters[c.key] = v => { input.value = v; show(v); };
      body.append(l);
    } else if (c.type === "color") {
      const l = document.createElement("label");
      l.innerHTML = `<span>${c.label}</span><input type="color">`;
      const input = l.querySelector("input");
      input.value = state[c.key];
      input.addEventListener("input", () => { state[c.key] = input.value; fire(c.key); });
      setters[c.key] = v => { input.value = v; };
      body.append(l);
    } else if (c.type === "toggle") {
      const l = document.createElement("label");
      l.className = "toggle";
      l.innerHTML = `<span>${c.label}</span><input type="checkbox">`;
      const input = l.querySelector("input");
      input.checked = state[c.key];
      input.addEventListener("change", () => { state[c.key] = input.checked; fire(c.key); });
      setters[c.key] = v => { input.checked = v; };
      body.append(l);
    } else if (c.type === "choice") {
      const wrap = document.createElement("div");
      wrap.innerHTML = `<label><span>${c.label}</span></label><div class="swatches" role="group" aria-label="${c.label}"></div>`;
      const sw = wrap.querySelector(".swatches");
      const btns = c.options.map(o => {
        const b = document.createElement("button");
        b.type = "button";
        b.innerHTML = (o.colors ? `<span class="chip">${o.colors.map(x => `<i style="background:${x}"></i>`).join("")}</span>` : "") + o.label;
        b.addEventListener("click", () => { state[c.key] = o.value; sync(); fire(c.key); });
        sw.append(b);
        return [o.value, b];
      });
      const sync = () => btns.forEach(([v, b]) => b.setAttribute("aria-pressed", v === state[c.key]));
      sync();
      setters[c.key] = v => { state[c.key] = v; sync(); };
      body.append(wrap);
    } else if (c.type === "button") {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn" + (c.ghost ? " ghost" : "");
      b.textContent = c.label;
      b.addEventListener("click", () => c.action(state));
      actions.append(b);
    }
  }
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "btn ghost";
  reset.textContent = "Reset";
  reset.addEventListener("click", () => {
    Object.assign(state, defaults);
    for (const k in setters) setters[k](state[k]);
    fire(null);
  });
  actions.append(reset);
  body.append(actions);
  document.body.append(win);
  // The tweak window belongs to the 3D scene: tuck it away once the scene scrolls out of view.
  const stageEl = document.querySelector(".stage");
  if (stageEl) new IntersectionObserver(([e]) => win.classList.toggle("away", !e.isIntersecting), { threshold: 0.25 }).observe(stageEl);
  onChange(state, null);
  return {
    state, win,
    set(key, v) { state[key] = v; setters[key]?.(v); fire(key); },
  };
}

let toastEl, toastT;
export function toast(msg) {
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.className = "toast";
    toastEl.setAttribute("role", "status");
    document.body.append(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove("show"), 2200);
}
