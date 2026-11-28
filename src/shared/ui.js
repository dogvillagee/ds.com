// Nav, page transitions, draggable windows, storage, toast. Shared by every page.
// All URLs are relative so the site works under a GitHub Pages sub-path (user.github.io/repo/).
import "./style.css";

export const PAGES = [
  { file: "index.html", href: "./", label: "Planet", color: "#7FB069" },
  { file: "about.html", href: "about.html", label: "About", color: "#3A86FF" },
  { file: "blender.html", href: "blender.html", label: "Blender", color: "#FF7B54" },
  { file: "touch.html", href: "touch.html", label: "TouchDesigner", short: "TD", color: "#5B3FD9" },
  { file: "bees.html", href: "bees.html", label: "Bees", color: "#F2A900" },
  { file: "ceramics.html", href: "ceramics.html", label: "Ceramics", short: "Clay", color: "#4F9DA6" },
];
const fileOf = pathname => pathname.split("/").pop() || "index.html";
export const pageColor = href => PAGES.find(p => p.file === fileOf(new URL(href, location.href).pathname))?.color ?? "#FFC53D";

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
    go(url.href, pageColor(url.href), e.clientX, e.clientY);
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
  const here = fileOf(location.pathname);
  const nav = document.createElement("nav");
  nav.className = "nav";
  nav.setAttribute("aria-label", "Main");
  nav.innerHTML = `
    <a class="nav-logo" href="./">${HEX_LOGO}<span>Daniel</span></a>
    <div class="nav-links">
      ${PAGES.map(p => `<a href="${p.href}" ${p.file === here ? 'aria-current="page"' : ""}><span class="dot" style="background:${p.color}"></span>${p.short ? `<span class="long">${p.label}</span><span class="short" aria-hidden="true">${p.short}</span>` : p.label}</a>`).join("")}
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
 * Photo grid + lightbox for Daniel's own pictures. photos: [{ src, caption, alt? }].
 * The whole <section> hides itself while the list is empty, so nothing half-finished goes live.
 */
export function mountPhotos(container, photos) {
  const section = container.closest("section");
  if (!photos?.length) { if (section) section.hidden = true; return; }
  let dialog = document.querySelector("dialog.lightbox");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "lightbox";
    dialog.innerHTML = `<form method="dialog"><button class="btn ghost" aria-label="Close">Close</button></form><img alt=""><p></p>`;
    dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); }); // click outside closes
    document.body.append(dialog);
  }
  container.classList.add("photos");
  for (const ph of photos) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "photo";
    b.innerHTML = `<img loading="lazy"><span></span>`;
    b.querySelector("img").src = ph.src;
    b.querySelector("img").alt = ph.alt ?? ph.caption ?? "";
    b.querySelector("span").textContent = ph.caption ?? "";
    b.addEventListener("click", () => {
      dialog.querySelector("img").src = ph.src;
      dialog.querySelector("img").alt = ph.alt ?? ph.caption ?? "";
      dialog.querySelector("p").textContent = ph.caption ?? "";
      dialog.showModal();
    });
    container.append(b);
  }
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
