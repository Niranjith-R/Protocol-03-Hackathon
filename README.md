# PlanCraft 3D — Interactive Floor Plan to 3D Visualizer

An interactive, browser-based architectural visualization workspace that turns a 2D floor-plan image (or a built-in two-room apartment sample) into an editable geometry model and an interactive Three.js 3D interior with PBR materials, stylized shaders & HDRIs, 3D transform gizmos, first-person walkthrough with proximity auto-opening doors, and on-device webcam hand-gesture controls.

> **Disclaimer:** Visualization prototype only — not a certified architectural or construction-drawing tool.

---

## Table of Contents

- [Quick Start](#quick-start)
- [GitHub Pages Deployment](#github-pages-deployment)
- [End-to-End Workflow](#end-to-end-workflow)
- [3D Controls, Gizmos & Walkthrough](#3d-controls-gizmos--walkthrough)
- [Webcam Hand Gestures (MediaPipe)](#webcam-hand-gestures-mediapipe)
- [Lighting, Shaders & HDRI Overhaul](#lighting-shaders--hdri-overhaul)
- [Asset Library & On-Demand Streaming](#asset-library--on-demand-streaming)
- [Architecture & Coordinate System](#architecture--coordinate-system)
- [Persistence, Undo/Redo & Export](#persistence-undoredo--export)
- [Known Limitations](#known-limitations)

---

## Quick Start

**Prerequisites:** Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Vite serves the app under the configured base path (`/Protocol-03-Hackathon/` by default in `vite.config.ts`). Open the URL printed in the terminal (for example `http://localhost:5173/Protocol-03-Hackathon/`).

**Production build & preview:**

```bash
npx tsc --noEmit
npm run build
npm run preview
```

---

## GitHub Pages Deployment

The repository is pre-configured for **GitHub Pages** deployment via GitHub Actions:

- **Vite Base Path (`vite.config.ts`):** Uses `process.env.VITE_BASE_PATH || '/Protocol-03-Hackathon/'`.
- **Subpath-Safe Static URLs (`src/utils/assetUrl.ts`):** `withBaseUrl()` resolves all manifest paths (`/assets/...`) and local MediaPipe runtime files (`/mediapipe/...`) against `import.meta.env.BASE_URL` cleanly.
- **Static Serving Guard (`public/.nojekyll`):** Disables Jekyll processing so `.wasm`, `.task`, `.gltf`, `.bin`, `.glb`, and image assets are served directly.
- **Automated Workflow (`.github/workflows/deploy.yml`):** Builds `dist/` on push to `main` or `master` (or manual `workflow_dispatch`) and deploys using `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, and `actions/deploy-pages@v4`.

To enable live hosting on GitHub:
1. Open **Settings → Pages** in the GitHub repository and set **Source** to **GitHub Actions**.
2. Push to `master` (or `main`) — the workflow deploys to `https://<username>.github.io/<repo>/`.

---

## End-to-End Workflow

PlanCraft 3D opens with an interactive **Feature Tour** (`FeatureTourModal`, re-openable anytime from the **Tour** button in the top bar and exitable early via **End Tour**) and progresses across four stages:

1. **Upload Plan (`src/components/UploadStage.tsx`)**
   - Loads the built-in **Two-Room Modern Apartment** (`8.4 m × 5.2 m` living/dining + bedroom) complete with a generated 2D architectural blueprint overlay, PBR finishes, windows, doors, and furniture.
   - Accepts custom **PNG, JPG, and WebP** floor plans up to **16 MB** via drag-and-drop or file picker, plus **90° rotation**, real-world **Footprint / Set Width (m) / `1.5×`** rescaling, and `.json` project import.
   - Runs browser-side grayscale thresholding, horizontal/vertical wall-run detection, parallel-wall scale estimation, BSP room partitioning, varied room material assignment, and rule-based starter furnishing (`src/utils/imageDetection.ts`, `src/utils/autoFurnish.ts`).
2. **Review Plan (`src/components/PlanEditor2D.tsx`)**
   - Interactive SVG drafting canvas with adjustable blueprint underlay opacity, zoom/pan/fit-to-view controls, and **0.05 m + endpoint snapping**.
   - Lets you verify walls, openings, room labels, and auto-furnished markers before editing or entering 3D.
3. **Edit Geometry (`src/components/PlanEditor2D.tsx`)**
   - Draw new walls, drag wall endpoints, add rectangular rooms, place & slide doors/windows along walls, reposition furniture markers, clear/re-run **Place furnitures**, or calibrate real-world scale from any wall's measured length.
4. **3D View (`src/components/Scene3D.tsx`)**
   - Generates extruded room slabs, real-thickness walls cleanly split around door and window openings (`buildWallBlocks` in `src/utils/geometry.ts`), architectural frames and HDRI-reflective window glazing, interior room fill lights, soft directional shadows, contact shadows, and an optional ceiling toggle.

---

## 3D Controls, Gizmos & Walkthrough

### Camera Presets & Lens
- **Mouse / Trackpad:** Orbit, pan, and zoom (`OrbitControls` with damping). Viewport camera framing stays locked across routine edits so tweaking materials, lighting, or furniture never resets your view.
- **Presets:** One-click `Isometric`, `Top`, `Front`, and `Reset` buttons, plus an adjustable **12 mm – 35 mm camera focal-length slider** (defaults to `18 mm`).

### 3D Object Transform Gizmos
Click any 3D furniture/lighting/plant item to attach `@react-three/drei` `TransformControls` with undo/redo history:

| Action | Toolbar / Key | Details |
| --- | --- | --- |
| **Translate (Move)** | `W` or `G` | Drag X/Y/Z axes in 3D space (0.1 m snap when Snap is enabled) |
| **Rotate** | `E` | Rotate around X/Y/Z (15° increments when Snap is enabled) |
| **Scale** | `R` | Uniform/axis scaling clamped safely (`0.15× – 5.0×`, 0.05× snap) |
| **World / Local Space** | `X` | Toggle between World and Object-local axes |
| **Toggle Gizmo Visibility** | `Q` | Show or hide the transform widget |
| **Drop to Floor** | `Floor` button | Snap selected object back onto floor level (`Y = 0`) |

### First-Person Walkthrough & Auto-Opening Doors
Enter **Walkthrough** from the 3D toolbar:
- **Movement:** `W A S D` or Arrow keys at `2.5 m/s` (`Shift` to sprint at `4.2 m/s`) locked at `1.62 m` eye height.
- **Look:** Click the viewport for Pointer Lock mouse look, or use `Q` / `E` keys to turn left/right; press `Esc` to unlock mouse look or click **Exit Walkthrough**.
- **Collision & Proximity Doors:** Wall collision blocks walking through solid walls while allowing passage through doorways. Approaching within `1.9 m` of any door smoothly swings its hinged leaf open (~86° away from the viewer) and softly closes it once you walk past (`useDoorProximityHinge`).

---

## Webcam Hand Gestures (MediaPipe)

Hand-gesture camera navigation uses `@mediapipe/tasks-vision` bundled **locally offline** under `public/mediapipe/` (`wasm/` and `hand_landmarker.task` — no CDN required at runtime):

- **First-Page Camera Notice & Opt-Out:** On initial load, Step 1 of the welcome tour explains that webcam permission is requested strictly for on-device hand tracking (zero video recorded or uploaded) and defers `navigator.mediaDevices.getUserMedia` until dismissed — letting users choose **Enable Hand Gestures** or **Use Mouse / Trackpad Only** before any browser prompt appears.
- **Denial / Missing-Camera Recovery:** Declining camera permission (`NotAllowedError`) or missing webcam hardware (`NotFoundError`) switches smoothly to standard mouse/trackpad controls, shows a toast, displays browser address-bar re-enable instructions, and offers **Retry** and **Mouse Only** actions.

| Gesture | Camera Action | Notes |
| --- | --- | --- |
| **Pinch** (Thumb + Index) | **Orbit** | Smoothly rotates camera around target (`HandGesturePanel`) |
| **Open Palm** (4 fingers extended) | **Pan** | Pans across floor plan relative to camera orientation |
| **V-Sign** (Index + Middle) or **Two-Hand Pinch** | **Zoom** | Classified via wrist-to-MCP ratios with hysteresis for jitter-free zooming |
| **Closed Fist / Neutral** | **Idle (Clutch)** | Pauses camera movement so you can reposition your hand |

---

## Lighting, Shaders & HDRI Overhaul

Use the **Lighting** and **HDR & Look** tabs in `RightInspector.tsx` to control the look of the scene in real time:

- **Shader Styles (`ShaderStyle`):** `Stylized`, `Cel / Toon`, `Clay Maquette`, `Blueprint`, `Halftone`, and `Standard PBR`.
- **Render Modes (`RenderMode`):** `Shaded`, `Clay + Wire`, `Wireframe`, `Surface Normals`, `X-Ray`, and `Linear Depth`.
- **Tone Mapping & Exposure:** `ACES Filmic`, `AgX`, `Neutral`, `Reinhard`, and `Linear`, plus exposure slider, key-sun azimuth/elevation, Kelvin color temperature (`2700 K – 7500 K`), hemisphere sky fill, rim counter-fill, interior practical glow, shadows, and contact shadows.
- **HDRI Environments:**
  - **6 Procedural Stylized HDRIs (`src/utils/stylizedShaders.ts`):** Golden Dusk *(default)*, Atelier Daylight, Blueprint Dusk, Terracotta Pastel, Nordic Mist, and Velvet Noir — including matching sky domes and toggleable backdrop.
  - **12 Studio `.hdr` Environments:** Selectable on demand from Poly Haven with intensity slider and blurred HDRI backdrop toggle.
- **Lighting Mood Presets:** One-click presets including *Stylized Dusk*, *Atelier Daylight*, *Blueprint Neon*, *Warm Evening*, *Nordic Softbox*, and *Velvet Gallery*.

---

## Asset Library & On-Demand Streaming

To keep repository and bundle sizes small while keeping a rich catalog of **192 CC0 assets**:

- **Bundled Locally (`52` assets under `public/assets/`, ~86 MB):**
  - All **16 models** and **6 PBR materials** used on the default **Two-Room Modern Apartment** (including Chesterfield Sofa, Modern Armchair, Coffee Table, Round Dining Table, Dining Chairs, Media Cabinet, Modern Double Bed, Wardrobe, Lamps, Ficus Potted Plant, Classic Door, and Casement/Wide Windows) plus bundled `threedassets`/`grab3d` models and `ambientcg` materials.
  - Lightweight `.webp` preview thumbnails for all catalog entries so browsing stays instant offline.
- **On-Demand Cloud Assets (`140` Poly Haven assets):**
  - Non-default Poly Haven models (`92`), PBR materials (`36`), and `1k` Studio HDRIs (`12`) are marked `storage: "remote"` in `public/assets/manifest/assets.json` with preserved `sourceUrl` (`https://polyhaven.com/a/<slug>`) and `remoteApiUrl` (`https://api.polyhaven.com/files/<slug>`).
  - Selecting or applying any remote asset immediately triggers `ensureAssetReady()` (`src/utils/assetLoader.ts`), displays `"Downloading <Asset Name>…"` banners/toasts and card spinners, streams the `.gltf`/`.bin`/textures or `.hdr` files directly from Poly Haven's CDN, and caches them for the session.

Full asset credits and license links are recorded in [public/assets/manifest/ATTRIBUTION.md](public/assets/manifest/ATTRIBUTION.md) and viewable inside the app's Attribution modal.

---

## Architecture & Coordinate System

### Coordinate Convention
- **2D Plan Coordinates:** `[x, z]` in meters (`+x` East, `+z` South).
- **3D Scene Coordinates:** `[x, y, z]` in meters (`+y` vertical up, `y = 0` is top of floor slab).
- **Source of Truth:** Renderer-independent `FloorPlanProject` JSON (`src/types/floorplan.ts`) managed by a reducer store (`src/state/useProjectStore.ts`) with undo/redo history. Three.js meshes are derived declaratively from this model rather than stored as state.

### Key Source Files
```text
src/
  App.tsx                        # Top-level stage flow, autosave/JSON I/O, Tour, toast notifications
  types/
    floorplan.ts                 # FloorPlanProject, Wall, Room, Opening, LightingSettings, ShaderStyle, RenderMode
    assets.ts                    # AssetEntry (local/remote storage metadata, PbrMaps, remoteApiUrl)
  data/
    sampleProject.ts             # Default Two-Room Modern Apartment & blueprint data-URL generator
  state/
    useProjectStore.ts           # Undo/redo reducer (40-step history), rescale & calibration actions
  hooks/
    useAssetManifest.ts          # Fetches assets.json & normalizes paths with withBaseUrl()
  utils/
    assetUrl.ts                  # Vite BASE_URL helper for root & subpath (GitHub Pages) compatibility
    assetLoader.ts               # On-demand Poly Haven API/CDN resolver + reactive download status hook
    pbrMaterials.ts              # Global GPU texture cache & world-aligned BoxGeometry UV builder
    geometry.ts                  # Wall-block segmentation around openings & spatial clearance advisories
    imageDetection.ts            # Grayscale thresholding, wall-run extraction & parallel-wall scale estimation
    autoFurnish.ts               # Room role classification, varied finishes & clearance-checked furnishing
    stylizedShaders.ts           # Stylized HDRI generators, shader styles, render modes & tone-mapping helpers
    handGestures.ts              # MediaPipe landmark classifier (Pinch=Orbit, Palm=Pan, V-Sign=Zoom)
  components/
    UploadStage.tsx              # Sample loader, PNG/JPG/WebP upload, rotation & footprint scaling
    PlanEditor2D.tsx             # Interactive 2D SVG CAD editor, snapping & scale calibration
    Scene3D.tsx                  # R3F canvas, procedural/HDRI lighting, gizmos, walkthrough & auto-opening doors
    RightInspector.tsx           # Contextual Props, Assets (local + cloud links), Lighting, and HDR & Look tabs
    HandGesturePanel.tsx         # Webcam PIP, MediaPipe runtime loader & camera denial recovery UI
    FeatureTourModal.tsx         # Multi-step guided tour & first-page camera permission notice
    AttributionModal.tsx         # Asset attribution, storage status & CC0 license modal
public/
  .nojekyll                      # Ensures GitHub Pages serves WASM, .task, and glTF assets unfiltered
  mediapipe/                     # Offline @mediapipe/tasks-vision WASM binaries & hand_landmarker.task
  assets/                        # Bundled default-scene assets, thumbnails, manifest/assets.json & ATTRIBUTION.md
```

---

## Persistence, Undo/Redo & Export

- **Autosave:** Edits persist automatically to browser `localStorage` (`plancraft3d_autosave_v1`) with undo/redo up to 40 steps.
- **JSON Import / Export:** Save or share complete editable `FloorPlanProject` `.json` files from the top bar and reload them via the Upload stage.

---

## Known Limitations

- Automatic CV wall detection targets orthogonal (horizontal/vertical) dark-stroke floor plans and serves as an editable starting draft rather than an exact CAD tracer.
- Interactive 2D room drawing creates rectangular regions (arbitrary polygons are supported in the data schema and JSON import).
- On-demand remote Poly Haven models, materials, and Studio HDRIs require internet access when selected in the browser; bundled default-scene assets and MediaPipe hand gestures run 100% offline.
