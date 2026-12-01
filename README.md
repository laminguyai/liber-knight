# Liber Knight

3D pose preview for **Liber Knight** — Stand / Crouch toggle with OrbitControls (Vite + Three.js).

## Live preview

GitHub Pages: https://laminguyai.github.io/liber-knight/

Query shortcuts: `?pose=stand` · `?pose=crouch`

## Local preview

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5176/liber-knight/`.

## Build

```bash
npm run build
npm run preview
```

`vite.config.js` sets `base: '/liber-knight/'` for project GitHub Pages.

## Assets

- `public/knight-pose-stand.glb` — standing pose
- `public/knight-pose-crouch.glb` — crouch pose
- `public/knight-v3.glb` / `knight-v3-shaded.glb` — earlier material showcase (not in UI)
