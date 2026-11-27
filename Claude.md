# Claude.md

Instructions for Claude working on this repo. Read this and `Design.md` before every change.

## What this is

Daniel's personal "about me" site: a low-poly 3D world. Pages: Home (planet), About, Blender, TouchDesigner, Beekeeping.

## Stack

- Vite (multi-page) + Three.js. Plain JS modules, no framework.
- `npm run dev` for local dev, `npm run build` outputs `dist/`.
- Shared code in `src/shared/`. Each page has `src/pages/<page>.js` and an HTML entry at the repo root.

## Asset pipeline

- Blender 5.3: `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P blender/build_assets.py` generates GLBs + stills. `blender/render_turntables.py` renders turntable videos.
- ffmpeg ships with TouchDesigner: `C:\Program Files\Derivative\TouchDesigner\bin\ffmpeg.exe`.
- Keep GLBs small (Draco not used; low-poly keeps them tiny anyway).

## Rules

- Follow `Design.md`. If a change breaks a rule there, update `Design.md` in the same change and log it.
- Every 3D material: `flatShading: true`.
- Every page gets a Tweak window built with `src/shared/tweak.js`. Don't hand-roll a new one.
- Wrap all `localStorage` access in try/catch.
- Check changes visually (Playwright screenshot) before calling them done.
- Iterate only when the owner asks; log big decisions in `Design.md`.
