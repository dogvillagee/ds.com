# Claude.md

Instructions for Claude working on this repo. Read this and `Design.md` before every change.

## What this is

Daniel's personal "about me" site: a low-poly 3D world. Pages: Home (planet), About, Blender, TouchDesigner, Beekeeping, Ceramics.

Live at https://dogvillagee.github.io/ds.com/ (repo `dogvillagee/ds.com`). Every push to `main` deploys via `.github/workflows/deploy.yml`.

## Stack

- Vite (multi-page) + Three.js. Plain JS modules, no framework.
- `npm run dev` for local dev, `npm run build` outputs `dist/`.
- Shared code in `src/shared/`. Each page has `src/pages/<page>.js` and an HTML entry at the repo root.

## Asset pipeline

- Blender 5.3: `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P blender/build_assets.py -- [export] [stills] [turntables] [only=<name>]...`. No mode args = everything.
- Then `sh blender/encode_videos.sh` turns `blender/_frames/<name>/` into `public/videos/<name>.mp4`.
- ffmpeg: use `node_modules/ffmpeg-static/ffmpeg.exe` (TouchDesigner's bundled ffmpeg has no libx264 or lavfi).
- TD reel: open `/touch.html?capture`, call `__capture.select(key)` then `__capture.frame(dt, mx, my, down)` per frame, screenshot the canvas, encode at 30 fps. Don't edit files while capturing: Vite hot reload kills the run.
- Personal copy lives in `src/content.js` (About + Ceramics + photo lists) and `src/bees-content.js` (Bees + hive photos + CAD drawings). Edit there, not in page code.
- Owner photos: put files in `public/photos/<blender|bees|ceramics>/`, add `{ src: "photos/...", caption }` to `BLENDER_PHOTOS`, `CERAMICS_PHOTOS`, `HIVE_PHOTOS` or `HIVE_CAD`. Empty list = section hidden. Shrink big phone photos to about 2000 px wide before committing.
- Keep GLBs small (Draco not used; low-poly keeps them tiny anyway).

## Rules

- Follow `Design.md`. If a change breaks a rule there, update `Design.md` in the same change and log it.
- Every 3D material: `flatShading: true`.
- No customisation UI (no Tweak panels, sliders). The owner wants the world to be a portrait, not a toy. Exception: the Blender page placing toolbar, which the owner asked to keep.
- Navigation goes through the home planet. Subpages show only a Home button; never add links from one subpage to another.
- The Bees page is look-only: no click or hover interactions there.
- All URLs relative (`models/x.glb`, `about.html`), never `/x`: the site lives under `/ds.com/` on GitHub Pages. Vite `base` is `./`.
- New page = HTML entry at repo root + `src/pages/<page>.js` + entry in `vite.config.js` inputs + `PAGES` in `src/shared/ui.js` + a landmark in `src/pages/home.js`.
- New Blender project = a builder in `blender/build_assets.py` that returns an island (use `island_base`), exported as a GLB; then replace the empty `island` entry in `ISLANDS` in `src/pages/blender.js` (or add one).
- Wrap all `localStorage` access in try/catch.
- Check changes visually (Playwright screenshot) before calling them done.
- Iterate only when the owner asks; log big decisions in `Design.md`.
