# PlanCraft 3D — Interactive Floor Plan to 3D Visualization

A browser-based MVP that turns 2D floor-plan images (or a built-in two-room apartment sample) into an editable geometry model and an interactive 3D interior scene with local CC0 furniture, materials, and studio HDRI lighting.

> **Disclaimer:** Visualization prototype only — not a certified architectural or construction-drawing tool.

## Quick Start

```bash
npm install
npm run dev
```

Production build & preview:

```bash
npm run build
npm run preview
```

## Implemented Workflow & Features

1. **Upload / Sample Plan (`UploadStage`):**
   - Built-in **Two-Room Modern Apartment** (`8.4 m × 5.2 m`) with pre-authored rooms, walls, doors, windows, furniture, and generated blueprint image.
   - Drag-and-drop or file picker upload for **PNG, JPG, and WebP** floor plans up to **16 MB**, plus 90° rotation and JSON project import/restore (`localStorage` + `.json` export).
   - Browser-side grayscale thresholding and horizontal/vertical wall-run detection (`src/utils/imageDetection.ts`) producing an editable starter draft.
2. **2D Review & Geometry Editor (`PlanEditor2D`):**
   - Interactive SVG drafting canvas with blueprint overlay opacity control, pan/zoom/fit-to-view, and 0.05 m + corner snapping.
   - Select/drag wall endpoints, draw new walls, add rectangular rooms, place & slide doors/windows along walls, reposition furniture markers, and **calibrate real-world scale** from any wall's known length.
   - Undo/redo history stack (up to 40 steps).
3. **Interactive 3D Scene & Walkthrough (`Scene3D`):**
   - Extruded floors, real-thickness walls split around door/window openings (`buildWallBlocks`), scaled local door/window models, ceiling toggle, and local CC0 furniture/lighting/plants.
   - Camera controls: Orbit, pan, zoom, `Isometric`, `Top`, `Front`, and `Reset` presets.
   - **First-Person Walkthrough mode:** `WASD`/Arrow movement at 1.62 m eye height, Pointer Lock mouse look (with `Q`/`E` turn fallback), doorway-aware wall collision, and visible Exit Walkthrough button.
4. **Local Asset Library & Customization (`RightInspector`):**
   - **192 CC0 assets** stored locally under `public/assets/` (0 runtime MCP/API requests), including expanded Poly Haven interior models, PBR materials, studio/indoor HDRIs, and WebP thumbnails: sofas, armchairs, dining chairs, stools/benches, beds, dining/coffee/side/console tables, wardrobes/cabinets/bookshelves, kitchen counters/appliances, electronics, wall art/mirrors/vases/decor, doors, windows, indoor plants, chandeliers/pendants/sconces/lamps, **49 PBR material sets** (woods, parquet, terrazzo, tiles, marble, plaster, brick, concrete, fabrics, leather), and **12 studio/indoor 1K HDRIs**.
   - Subcategory filters, search, thumbnails, in-place model swapping, furniture placement with X/Y/Z + rotation/scale/tint controls, wall/floor PBR material switching, lighting mood presets, spatial clearance advisories, and an Asset Info & Licence modal.

## Architecture & Coordinate Convention

- **2D Plan Coordinates:** `[x, z]` in meters (`+x` East, `+z` South).
- **3D Scene Coordinates:** `[x, y, z]` in meters (`+y` vertical up, `y = 0` top of floor slab).
- **Source of Truth:** Renderer-independent `FloorPlanProject` JSON (`src/types/floorplan.ts`) managed by `useProjectStore` (`src/state/useProjectStore.ts`).
- **Assets & Attribution:** `public/assets/manifest/assets.json` and [ATTRIBUTION.md](public/assets/manifest/ATTRIBUTION.md).

## Known Limitations

- Automatic image detection targets orthogonal (horizontal/vertical) dark-stroke floor plans and acts as a draft for manual correction.
- Interactive room addition creates rectangular footprints; irregular polygons can still be loaded via JSON.
- Browser WebGL rendering was verified via TypeScript compilation, Vite production build, asset/geometry unit verification, and HTTP 200 checks across all 98 asset/texture endpoints; interactive WebGL visual verification in Chromium should be performed on a machine with a browser installed.
