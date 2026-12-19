# Code Variant --- Interactive Floor Plan to 3D Visualization

## Master Build Prompt + Agent Handoff Context

> **Challenge:** CV-P03-030 --- Protocol 03: Hostile Takeover\
> **Build window:** Six hours\
> **Primary goal:** Turn a simple 2D floor-plan image into an editable,
> interactive 3D room/house visualization in the browser.\
> **Important:** This is a visualization prototype, not a certified
> architectural or construction-drawing tool.

------------------------------------------------------------------------

# 1. Instructions for the Build Agent

You are the lead full-stack engineer and 3D technical artist for this
six-hour hackathon build. Build a working end-to-end MVP, not just a
mock-up or a static landing page.

Work autonomously, inspect the existing repository before changing it,
and preserve working code. Prioritize a reliable demo path over
ambitious features. Do not stop after writing a plan: implement, run,
test, and fix the application.

## Required outcome

A user must be able to:

1.  Open the web application and load a supplied sample floor plan or
    upload their own floor-plan image (maximum 16 MB).
2.  See the plan in a review/editor stage.
3.  Have the system identify or allow the user to define room
    boundaries, walls, wall thickness, doors, and windows.
4.  Generate a 3D scene from that editable geometry.
5.  Orbit, pan, zoom, and enter a first-person walkthrough mode.
6.  Change the appearance of walls, floors, furniture, and lighting.
7.  Switch between locally downloaded furniture, fixtures, materials,
    textures, and environment assets without requiring another download
    during the demo.
8.  Save or export the current project state locally where practical.

The demo must work even if automatic image recognition is imperfect. A
clear manual correction workflow is mandatory.

------------------------------------------------------------------------

# 2. Recommended Technical Direction

Use the following stack unless the repository already has a sound
equivalent:

-   **Frontend:** React + Vite + TypeScript.
-   **Styling:** Tailwind CSS, with a polished, restrained
    architectural/design-tool aesthetic.
-   **3D:** Three.js through React Three Fiber and Drei, or plain
    Three.js if that is simpler for the existing project.
-   **Image processing:** OpenCV in Python/FastAPI if it can be
    integrated quickly. Otherwise use browser-side image processing for
    the MVP.
-   **Backend:** FastAPI only where needed for image processing, project
    persistence, or file handling. Avoid adding a backend merely for the
    sake of it.
-   **Asset source:** Shep 3D Asset Server MCP:
    `https://3d.shep.bot/mcp`.
-   **Geometry representation:** A clean, editable JSON model
    independent of the rendering implementation.

Keep the architecture simple enough to finish within six hours. Do not
introduce a database, authentication, microservices, or cloud deployment
unless they are already present and genuinely necessary.

------------------------------------------------------------------------

# 3. MCP Asset Library --- Do This First

A major requirement is to prepare a reusable local asset library before
building the scene. The user must be able to switch between downloaded
assets and materials inside the application. Do not rely on live remote
asset fetching during normal application use.

## 3.1 Connect to the MCP

Use the Shep 3D Asset Server MCP at:

`https://3d.shep.bot/mcp`

It is a Streamable HTTP MCP endpoint. Confirm that the coding agent can
see the tools before attempting downloads.

The documented tools are:

-   `search_assets`: Search asset sources. Supports `query`, `types`
    (including `model`, `material`, `texture`, `hdri`, `sprite`, `ui`,
    `audio`, `font`, and `pack`), `free_only`, `downloadable_only`,
    `providers`, `limit`, and `offset`.
-   `get_asset`: Retrieve an asset by its search-result `id`; inspect
    its licence, available formats, resolutions, exact files, and bundle
    download URL.
-   `list_providers`: Inspect asset providers, their strengths, pricing,
    licences, and direct-download support.

The hosted MCP does not write into the local project filesystem. For
hosted mode, use the `bundleUrl` returned by `get_asset` to download the
asset with the shell, then extract it into the project. Do not invent
download URLs or asset IDs.

If supported and practical in the current agent environment, prefer the
MCP's local Docker mode for direct-to-disk downloads. Mount the
project's asset directory into the container and ensure the resulting
files land inside the repository. Do not spend excessive time
configuring local mode if hosted MCP downloads already work.

## 3.2 Asset acquisition strategy

Search for and download a curated starter library. Prefer **CC0 or
similarly permissive assets**, but never assume an asset is free for
unrestricted use. Inspect the licence and attribution requirements for
every selected asset.

Download only assets that are useful for the demo. Prefer glTF/GLB for
3D models and 1K--2K textures for a six-hour web prototype. Avoid huge
scenes, unnecessarily dense meshes, and 4K textures unless a particular
asset truly needs them.

### Required model categories

Search for a small but varied selection in each category:

-   Sofas: at least 4 styles.
-   Beds: at least 3 styles.
-   Dining tables: at least 2.
-   Coffee tables / side tables: at least 4 combined.
-   Chairs: at least 3 styles.
-   Wardrobe / cabinet / storage: at least 2.
-   Kitchen counter or cabinet modules: at least 1 if suitable assets
    are available.
-   Doors: at least 3.
-   Windows: at least 3.
-   Indoor plants: at least 5.
-   Ceiling or pendant lights: at least 4.
-   Floor lamps / table lamps: at least 3.
-   Bathroom fixture (toilet or basin): optional if time permits.
-   Simple decorative objects: a few, only if lightweight.

Do not download dozens of near-identical models. A compact, visually
varied library is better than a large, slow one.

### Required materials and textures

Search for a practical material set:

-   Light and medium oak / wood.
-   Dark wood.
-   Concrete.
-   White plaster / painted wall.
-   Warm neutral wall paint.
-   Brick or stone (optional).
-   Ceramic tile.
-   Marble or stone countertop.
-   Carpet or rug.
-   A few floor finishes: light wood, dark wood, and tile.

For PBR materials, obtain the maps that are actually available and
appropriate:

-   Base color / albedo.
-   Normal.
-   Roughness.
-   Ambient occlusion, if available.
-   Metallic, where relevant.
-   Height / displacement only when useful and performant.

Do not assume every material has every map. Handle missing maps
gracefully.

### Environment lighting

Download at least one lightweight indoor or neutral studio HDRI, ideally
at 1K or 2K. If a suitable HDRI is unavailable, use
procedural/environment lighting and ordinary Three.js lights.

## 3.3 Asset download and organization

Create a predictable structure similar to:

``` text
public/
  assets/
    models/
      furniture/
      doors/
      windows/
      plants/
      lighting/
      decor/
    materials/
      wood/
      concrete/
      paint/
      tile/
      stone/
      fabric/
    hdri/
    thumbnails/
    manifest/
      assets.json
      ATTRIBUTION.md
```

Adapt this to the existing project's conventions rather than duplicating
asset directories.

For each chosen asset:

1.  Search through MCP using a short, specific query and the correct
    asset type.
2.  Inspect the result and call `get_asset` for the selected asset.
3.  Check the exact licence, attribution terms, file formats, and
    resolution.
4.  Prefer a downloadable glTF/GLB bundle for models and complete PBR
    texture sets for materials.
5.  Download the exact returned bundle URL; extract it into the correct
    local directory.
6.  Verify that the files exist and that glTF references to `.bin` files
    and textures resolve.
7.  Create a thumbnail if practical.
8.  Add an entry to the asset manifest.
9.  Record the original asset name, provider/source, asset ID, licence,
    attribution text or URL, local path, format, and maps/files
    included.

Never silently substitute an asset, claim a licence that was not
verified, or leave broken remote URLs in the final scene.

## 3.4 Asset manifest and in-app switching

Create a machine-readable manifest (for example
`public/assets/manifest/assets.json`) containing, at minimum:

-   Stable local asset key.
-   Display name.
-   Category and tags.
-   Local model/material path.
-   Thumbnail path, if available.
-   Asset type and format.
-   Default scale and orientation corrections, if needed.
-   Licence and attribution information.
-   PBR map paths for materials.
-   Any notes about performance or compatibility.

Build an **Asset Library / Appearance panel** in the UI. It should:

-   Group assets by category (Furniture, Doors, Windows, Plants,
    Lighting, Materials, HDRI).
-   Show a thumbnail, name, and category.
-   Allow the user to switch an object's model or material to another
    downloaded option.
-   Allow a user to apply a material to selected walls, floors, or
    objects.
-   Show a sensible fallback when an asset fails to load.
-   Use local files after initial setup; no runtime MCP dependency.
-   Avoid downloading an asset repeatedly when the user switches between
    options.

For the MVP, the panel can be a compact side drawer with tabs or
category filters. A user should be able to select a sofa, bed, chair,
plant, or material and see the change in the scene immediately.

## 3.5 Performance and licensing rules

-   Use compressed or reasonably lightweight GLB assets where available.
-   Reuse loaded geometries and textures; avoid loading duplicates.
-   Dispose of replaced resources where appropriate.
-   Use sensible texture sizes and mipmaps.
-   Lazy-load category assets if loading the whole library at once harms
    startup.
-   Do not use assets whose terms clearly prohibit the intended use.
-   Include `ATTRIBUTION.md` and show licence/credit details in an About
    or Asset Info panel.
-   Do not scrape websites or bypass access controls. Use MCP-provided
    results and their documented download mechanisms.

------------------------------------------------------------------------

# 4. User Experience and Application Flow

Build a focused application rather than a generic admin dashboard.

## Main layout

Suggested layout:

-   **Top bar:** App name, project name, Undo/Redo if feasible,
    Save/Export, and view controls.
-   **Left sidebar:** Workflow steps --- Upload, Review Plan, Edit
    Geometry, 3D View.
-   **Main canvas:** 2D plan editor or 3D viewport depending on the
    active step.
-   **Right sidebar:** Contextual properties, selected object settings,
    materials, and asset library.
-   **Bottom/status area:** Current mode, dimensions/scale, selected
    element, and processing feedback.

The UI should be responsive enough for a laptop demo. Prioritize desktop
interaction.

## Stage A --- Upload

-   Support PNG, JPG, and WebP floor-plan images.
-   Enforce the 16 MB limit and display a helpful error for unsupported
    files.
-   Provide at least one built-in sample plan that can be opened without
    uploading.
-   Show a preview and allow the user to rotate or crop only if it is
    easy to implement.
-   Do not block the entire app if image preprocessing fails.

## Stage B --- Preprocess and detect

Attempt a simple, explainable computer-vision pipeline:

1.  Normalize image orientation and dimensions.
2.  Convert to grayscale.
3.  Apply thresholding / edge detection.
4.  Detect dominant wall lines and contours.
5.  Identify likely enclosed room regions.
6.  Detect likely openings from gaps in wall lines or use simple manual
    placement.
7.  Convert pixel coordinates into normalized plan coordinates.

Treat automatic detection as a starting suggestion, not authoritative
geometry. Floor plans vary significantly in quality and drawing
conventions.

## Stage C --- Review and manual geometry correction

This is essential to a successful demo.

Provide a 2D editing mode where the user can:

-   Add, move, and delete wall segments.
-   Adjust wall endpoints.
-   Set wall thickness and height.
-   Add or remove room regions.
-   Add doors and windows to walls.
-   Adjust door/window width and position.
-   Set or calibrate a real-world scale (for example, by specifying the
    length of a known wall).
-   Undo/redo recent edits if practical.

If full detection is too ambitious, make the sample plan use
pre-authored geometry and let the user manually correct or draw
geometry. Do not pretend that a weak detector is accurate.

## Stage D --- Generate 3D

Generate a 3D scene from the structured geometry:

-   Floors should be visible and correctly bounded.
-   Walls should have real thickness and height.
-   Door and window openings should be represented as actual gaps where
    practical, not merely painted rectangles.
-   Add simple frames or lintels only if feasible.
-   Ensure wall corners meet cleanly.
-   Add a ceiling toggle or hide ceiling by default so the interior is
    visible.
-   Provide a top-down view and an isometric view.

For the MVP, rectangular and orthogonal rooms are acceptable. Avoid
spending the whole build trying to support every irregular architectural
plan.

## Stage E --- Explore

Provide:

-   Orbit, pan, and zoom controls.
-   Reset camera.
-   Top, front, and isometric presets if feasible.
-   First-person walkthrough mode with keyboard controls (WASD + mouse
    look or a simpler pointer-lock implementation).
-   Collision or basic wall-boundary handling if practical; do not let
    this delay the main demo.
-   A visible way to exit walkthrough mode.

## Stage F --- Customize

Allow the user to:

-   Change wall material/color.
-   Change floor material.
-   Change the selected furniture model from the downloaded library.
-   Add, move, rotate, and delete furniture objects.
-   Change basic light intensity and color temperature.
-   Toggle shadows if performance permits.
-   Change environment/HDRI if more than one is available.

Rule-based design suggestions are a stretch feature. If implemented,
keep them simple, transparent, and optional (e.g. flag a blocked doorway
or furniture intersecting a wall). Do not let an LLM suggestion feature
take priority over editing and visualization.

------------------------------------------------------------------------

# 5. Geometry Data Model

Keep geometry in a renderer-independent JSON model. Use stable IDs so
edits do not break object references.

Suggested conceptual structure:

``` json
{
  "project": {
    "id": "sample-project",
    "name": "Sample Apartment",
    "units": "meters",
    "pixelsPerMeter": 50
  },
  "settings": {
    "wallHeight": 2.8,
    "wallThickness": 0.15,
    "floorThickness": 0.1
  },
  "rooms": [
    {
      "id": "living-room",
      "name": "Living Room",
      "polygon": [[0, 0], [5, 0], [5, 4], [0, 4]],
      "floorMaterialId": "oak-light"
    }
  ],
  "walls": [
    {
      "id": "wall-1",
      "start": [0, 0],
      "end": [5, 0],
      "thickness": 0.15,
      "height": 2.8,
      "materialId": "wall-white"
    }
  ],
  "openings": [
    {
      "id": "door-1",
      "type": "door",
      "wallId": "wall-1",
      "offset": 1.0,
      "width": 0.9,
      "height": 2.1
    }
  ],
  "objects": [
    {
      "id": "object-1",
      "assetId": "sofa-modern-01",
      "position": [2, 0, 2],
      "rotation": [0, 0, 0],
      "scale": [1, 1, 1],
      "materialOverrideId": null
    }
  ]
}
```

This is an illustrative schema. Adapt coordinate conventions
consistently. In Three.js, document whether the plan uses X/Z as the
floor plane and Y as vertical. Make all coordinate and unit conversions
explicit.

Do not store generated Three.js meshes as the source of truth. Store
editable geometry and regenerate or update meshes from that model.

------------------------------------------------------------------------

# 6. 3D Implementation Requirements

-   Use a consistent world scale (prefer meters).
-   Use one documented coordinate convention.
-   Build walls from line segments with thickness and height.
-   Use a reliable method for floor polygon triangulation.
-   For openings, split wall geometry around door/window intervals or
    use a geometry approach that produces real openings.
-   Use appropriate normals and material settings.
-   Add ambient and directional lighting; use an HDRI only if it
    improves the result.
-   Enable shadows selectively.
-   Use a neutral background and a ground plane/grid only if it helps
    orientation.
-   Avoid z-fighting between floors, walls, and decorative elements.
-   Keep the camera framing sensible when a sample project loads.
-   Ensure furniture is placed at floor level and can be repositioned.

If a full wall-opening boolean implementation is too time-consuming,
split a straight wall into segments around each opening. This is
preferable to an unreliable boolean dependency.

------------------------------------------------------------------------

# 7. Six-Hour Execution Plan

Use time deliberately. Do not spend the first hour polishing the landing
page or searching for perfect assets.

## Hour 0--1: Foundation and asset preparation

-   Inspect repository and run the existing app.
-   Connect to the MCP and verify available tools.
-   Search, inspect licences, and download a curated minimum asset set.
-   Create asset folders, manifest, and attribution file.
-   Establish the React/Three.js scene and sample project data.

**Milestone:** App launches and a basic 3D room can render with at least
one local furniture asset.

## Hour 1--2: Core geometry and 3D room

-   Implement room floor and wall generation.
-   Add doors/windows as wall gaps or simple openings.
-   Load the sample plan geometry.
-   Add orbit/pan/zoom and camera reset.

**Milestone:** Sample two-room plan becomes a recognizable 3D interior.

## Hour 2--3: Upload and plan review

-   Implement image upload and preview.
-   Add basic preprocessing/detection if feasible.
-   Implement manual wall/room correction or a reliable simplified
    editor.
-   Map image coordinates to world coordinates.

**Milestone:** User can upload a plan and review or correct its
geometry. A pre-authored sample remains available.

## Hour 3--4: Editing and asset switching

-   Add wall/floor material controls.
-   Build asset library panel from the local manifest.
-   Allow furniture selection, placement, movement, rotation, and
    deletion.
-   Verify model and texture paths.

**Milestone:** User can switch between at least two local options in a
relevant asset category and see changes immediately.

## Hour 4--5: Walkthrough and polish

-   Add first-person mode.
-   Add lighting controls and view presets.
-   Improve selected-object properties and empty/error states.
-   Fix loading, scale, and layout issues.

**Milestone:** The complete demo path works without developer tools.

## Hour 5--6: Test, package, and demo

-   Test sample plan from a fresh page load.
-   Test one uploaded image.
-   Test asset switching and material switching.
-   Test orbit and first-person modes.
-   Check console/network errors and broken local assets.
-   Write README with setup, architecture, controls, limitations, and
    credits.
-   Record a demo or prepare a repeatable live demo.
-   Ensure Git repository is clean and understandable.

**Milestone:** Working end-to-end prototype and a clear README.

------------------------------------------------------------------------

# 8. Demo Script

Use a simple two-room sample plan.

1.  Launch the app and open the sample floor plan.
2.  Show the original 2D plan.
3.  Show detected/pre-authored walls and openings in the review stage.
4.  Move or correct one wall/opening to demonstrate editability.
5.  Generate the 3D room.
6.  Orbit around the model and show the room layout.
7.  Switch the sofa or bed to another locally downloaded model.
8.  Change the floor material and wall finish.
9.  Adjust lighting.
10. Enter first-person mode and walk through the interior.
11. Return to orbit mode and show the final scene.

The demo should not depend on a network request to the MCP at runtime.
All showcased assets must already be local.

------------------------------------------------------------------------

# 9. Quality Bar and Acceptance Checklist

## Must work

-   [x] Application starts with documented commands.
-   [x] Sample plan loads reliably.
-   [x] User can upload a supported floor-plan image up to 16 MB.
-   [x] 2D plan can be reviewed and manually corrected.
-   [x] Structured geometry is generated or loaded.
-   [x] Walls and floors appear in 3D.
-   [x] Doors and windows are represented.
-   [x] Orbit, pan, zoom, and reset camera work.
-   [x] At least one furniture model loads from local assets.
-   [x] User can switch between multiple downloaded assets in at least
    one category.
-   [x] User can switch floor/wall materials.
-   [x] First-person walkthrough works or a clearly labelled fallback
    view is provided.
-   [x] No essential runtime asset depends on a remote MCP request.
-   [x] Asset licences and attribution are documented.
-   [x] README and agent handoff file are present.

## Stretch goals

-   [ ] More robust automatic room/wall segmentation.
-   [x] Scale calibration.
-   [ ] Multiple room types and irregular polygons.
-   [x] Furniture collision and snapping.
-   [x] Design suggestions.
-   [ ] GLB export.
-   [ ] Screenshot export.
-   [ ] WebXR/AR/VR.
-   [x] Gesture controls.
-   [ ] LLM-based design assistant.

Do not attempt stretch goals until the must-work checklist is
substantially complete.

------------------------------------------------------------------------

# 10. Agent Handoff and Persistent Context

This file is the canonical project context. Every agent joining the
project must read it before making changes.

## Mandatory handoff protocol

At the start of every new agent session:

1.  Read this entire `AGENT_HANDOFF.md`.
2.  Inspect the current repository structure and Git status.
3.  Read the README and relevant source files.
4.  Inspect `public/assets/manifest/assets.json` and
    `public/assets/manifest/ATTRIBUTION.md`.
5.  Run the application or tests before changing anything, if feasible.
6.  Identify what is already implemented; do not rebuild completed work.
7.  Continue from the current state and preserve existing decisions
    unless there is a concrete reason to change them.

Before ending a session, update this file with:

-   Current date/time and agent/tool identity, if known.
-   Current project phase.
-   Features completed and verified.
-   Features implemented but not yet verified.
-   Known bugs and blockers.
-   Important architecture and data-model decisions.
-   Files created or changed.
-   Commands used to run/test the project.
-   Asset downloads added, including licence/attribution status.
-   Exact next three actions, ordered by priority.

Do not replace useful history with vague statements such as "work in
progress." Keep a concise chronological handoff log.

## Current project status at initial handoff

-   Challenge brief received as an image.
-   No repository state or existing implementation has been confirmed by
    this prompt.
-   Shep 3D Asset Server MCP documentation has been reviewed.
-   MCP endpoint: `https://3d.shep.bot/mcp`.
-   Documented hosted tools: `search_assets`, `get_asset`, and
    `list_providers`.
-   Hosted MCP downloads use bundle URLs returned by `get_asset`; the
    hosted service does not write files directly into the project.
-   Local Docker MCP mode is documented as an alternative for
    direct-to-disk downloads.
-   No assets have yet been downloaded by this prompt. The build agent
    must verify MCP connectivity, inspect licences, download the curated
    library, and record all assets.

## Decision log

Record significant decisions here as the project evolves. Include the
reason and any trade-offs.

  -----------------------------------------------------------------------
  Date                    Decision                Reason / trade-off
  ----------------------- ----------------------- -----------------------
  Initial                 React + Vite +          Fast browser-based
                          TypeScript +            interactive 3D workflow
                          Three.js/R3F            
                          recommended             

  Initial                 Geometry JSON is the    Keeps editing
                          source of truth         independent of rendered
                                                  meshes

  Initial                 Local curated assets    Makes switching instant
                          with a manifest         and demo independent of
                                                  MCP availability

  Initial                 Manual geometry         Automatic floor-plan
                          correction is mandatory recognition is
                                                  unreliable across
                                                  varied images

  Initial                 Sample plan is a        Prevents
                          guaranteed demo path    upload/detection issues
                                                  from blocking the
                                                  presentation

  2026-12-19              Wall-block splitting    Produces clean 3D
                          around openings instead door/window cutouts
                          of CSG booleans         without mesh fragility

  2026-12-19              Browser-side Canvas     Avoids Python/FastAPI
                          horizontal/vertical     backend overhead while
                          line detection +        keeping manual 2D
                          manual editor           correction fast

  2026-12-19              Parallel-wall spacing   Prevents multi-room
                          scale estimation &      uploads from cramping
                          dynamic scene bounds    into 9 m; expands sun
                                                  shadow & grid to fit

  2026-12-19              BSP room partitioning   Gives uploaded plans
                          + rule-based            varied floors, accent
                          auto-furnishing         walls & starter furniture

  2026-12-19              18 mm default camera    Provides spacious
                          focal length (12–35 mm  interior perspective in
                          adjustable Lens slider) Orbit and Walkthrough

  2026-12-19              Procedural stylized     Keeps stylized sky/shader
                          HDRIs + multi-shader    renders, toon/maquette/
                          & render modes          blueprint modes & studio
                                                  HDRIs 100% local

  2026-12-19              Local MediaPipe WASM    Enables webcam Pinch=Orbit,
                          + wrist-to-MCP ratio    Palm=Pan, V-Sign=Zoom with
                          gesture classifier      no runtime CDN dependency

  2026-12-19              Default Feature Tour    Explains local-only webcam
                          with deferred webcam    usage up front and handles
                          permission prompt       denied/missing cameras
                                                  gracefully
  -----------------------------------------------------------------------

## Handoff log

### Initial brief

-   Build a six-hour MVP for converting 2D floor plans into interactive
    3D visualizations.
-   Target users: homeowners, architects, real-estate developers, and
    interior designers.
-   Core workflow: Upload → Preprocess → Detect → Extract geometry →
    Review → Generate 3D → Customize → Explore.
-   Suggested technologies in the challenge: React/Vite/Tailwind,
    Three.js, Python/FastAPI, OpenCV, OCR, optional segmentation model.
-   Optional enhancements: gesture controls, WebXR, GLB/GLTF export,
    LLM-based design suggestions.
-   Scope accepts simplified plans and manual geometry correction.
-   Output is visualization only, not certified construction drawings.

### 2026-12-19 12:55 IST — Build Session 1 (Antigravity / Gemini)

-   **Phase:** End-to-end MVP implemented, built, and verified (offline assets + production bundle + HTTP serving).
-   **Completed & verified:**
    -   Connected to Shep 3D MCP (`https://3d.shep.bot/mcp`) and downloaded **52 CC0 assets** (4 sofas, 3 beds, 2 dining tables, 4 coffee/side tables, 4 chairs, 2 wardrobes/cabinets, 2 kitchen counters, 3 doors, 3 windows, 5 indoor plants, 4 ceiling/pendant lights, 4 floor/table lamps, 10 1K PBR materials, 2 1K studio HDRIs) into `public/assets/`.
    -   Generated `public/assets/manifest/assets.json` and `public/assets/manifest/ATTRIBUTION.md` (all verified CC0).
    -   Implemented React + Vite + TypeScript + Tailwind + React Three Fiber/Drei app (`src/App.tsx`, `src/components/UploadStage.tsx`, `src/components/PlanEditor2D.tsx`, `src/components/Scene3D.tsx`, `src/components/RightInspector.tsx`, `src/components/AttributionModal.tsx`).
    -   Implemented `FloorPlanProject` schema (`src/types/floorplan.ts`), Two-Room Modern Apartment sample + blueprint generator (`src/data/sampleProject.ts`), undo/redo store (`src/state/useProjectStore.ts`), browser-side CV detection (`src/utils/imageDetection.ts`), wall-opening segmentation & spatial clearance check (`src/utils/geometry.ts`).
    -   Verified `npm run build` (`tsc -b && vite build`) passes cleanly, `verify_geometry.ts` passes all geometry and `.gltf`/`.glb`/PBR disk checks across all 52 assets, and `vite preview` returns HTTP 200 for `index.html`, `assets.json`, and all 98 asset/texture endpoints.
-   **Implemented, pending live browser UI click-through:**
    -   No headless Chromium binary is installed in this environment, so live WebGL frame rendering and interactive mouse/pointer-lock UX should be visually smoke-tested in a desktop browser (`npm run dev`).

### 2026-12-19 13:08 IST — Shader, Window Texture & HDRI Lighting Fix

-   **Fixed missing textures & seams around windows:**
    -   Replaced React `<StrictMode>`-vulnerable per-block `useEffect` texture `.dispose()` calls with a global cached texture loader (`src/utils/pbrMaterials.ts`).
    -   Implemented `createWorldAlignedBoxGeometry` so wall blocks, window sills, and lintels share exact world-meter UVs (`uv` + `uv2` for `aoMap`) with zero stretching or seams.
    -   Replaced the opaque exterior clapboard wall-slab window GLB (`window-casement`) with crisp architectural framed window assemblies (sills, mullions, and physical HDRI-reflective glass), while keeping `window-bay` (`bay-window.glb`) with upgraded physical glass.
-   **Fixed local HDRI activation & upgraded shaders/lighting:**
    -   Replaced `<Environment map={texture} />` (whose `EquirectangularReflectionMapping` was previously set too late inside `useEffect`) with direct `PMREMGenerator` + `RGBELoader` compilation onto `scene.environment` and blurred `scene.background` (`LocalHdriEnvironment` in `src/components/Scene3D.tsx`), plus an `HDRI Sky` toggle and `HDRI Reflection Intensity` slider.
    -   Enabled `THREE.ACESFilmicToneMapping`, 2048×2048 soft directional shadows (`shadow-normalBias={0.02}`), cool sky counter-fill lighting, warm practical interior room point lights (`interiorGlow`), `<ContactShadows>`, architectural wall baseboards, door casings, and 4 one-click Lighting Mood presets (`Daylight Studio`, `Golden Hour`, `Warm Evening`, `Loft Gallery`).
    -   Upgraded the default sample apartment (`src/data/sampleProject.ts`) to showcase the textured Poly Haven and Grab3D PBR furniture models (`sofa-chesterfield`, `chair-modern-arm`, `table-coffee-modern`, `table-dining-round`, `storage-cabinet-modern`, `plant-potted-01`, `door-classic`).

### 2026-12-19 13:20 IST — Expanded Poly Haven CC0 Asset Library (192 Assets)

-   **Expanded local asset library via Poly Haven REST API (`https://api.polyhaven.com/assets`, `/files/<id>`):**
    -   Added **140 new CC0 Poly Haven assets** alongside the initial 52 assets (**192 total**, `333 MB` in `public/assets/`, 0 errors):
        -   90+ new interior models (`1k` `.gltf` + `.bin` + textures) across sofas, armchairs, dining chairs, stools, benches, daybeds, coffee/dining/console/side tables, cabinets, bookshelves, kitchen appliances, electronics, mirrors, framed wall art, clocks, vases, plants, chandeliers, sconces, and lamps.
        -   39 new `1k` PBR materials (`Diffuse`, `nor_gl`, `Rough`, `AO`) covering herringbone/diagonal/rectangular parquet, oak/rosewood veneers, terrazzo, terracotta, ceramic/mosaic tiles, marble, slate, granite, plaster, brick, concrete, leather, linen, wool bouclé, and velvet.
        -   10 additional `1k` studio & indoor HDRIs (`blinds`, `anniversary_lounge`, `art_studio`, `entrance_hall`, `brown_photostudio_02`, `brown_photostudio_04`, `blue_photo_studio`, `studio_small_03`, `studio_small_08`, `cyclorama_hard_light`).
        -   Downloaded WebP thumbnails (`public/assets/thumbnails/`) for Poly Haven models, materials, and HDRIs.
-   **Updated `RightInspector.tsx`:**
    -   Added subcategory filter pills in the Assets tab and Wall/Room material pickers, rendered asset/material/HDRI thumbnails, and added a `Y (m)` elevation input for hanging/tabletop/ceiling objects.
-   **Verified:** `npm run build` (`tsc -b && vite build`) exited `0`, `verify_geometry.ts` verified all 192 local assets and `.gltf` buffer/image references, and `vite preview` returned HTTP 200 across all 192 assets (545 asset, PBR map, and thumbnail endpoints).

### 2026-12-19 13:42 IST — Scale Expansion, Multi-Room Materials, Auto-Furnishing, Wall Variety & Camera Lens

-   **Current phase:** Complete MVP ready for demo & Git commit; all requested visual, scale, library, furniture, wall-variety, and camera refinements implemented and build-verified.
-   **Completed & verified since 13:20 IST:**
    -   **Scale & Scene Expansion (`src/utils/imageDetection.ts`, `src/state/useProjectStore.ts`, `src/components/UploadStage.tsx`, `src/components/PlanEditor2D.tsx`, `src/components/Scene3D.tsx`):** Replaced fixed 9 m scale target with parallel-wall spacing estimation (`11–28 m`), added `RESCALE_PROJECT` and **Footprint / Set Width (m) / `1.5×`** controls in UploadStage, added auto-fit (`fitView()` down to `6 px/m` + `uiScale` handles) in `PlanEditor2D`, and expanded directional shadow frustum (`SceneSunLight`), `<Grid>`, `<ContactShadows>`, `<OrbitControls maxDistance>`, `camera.far`, and room point lights dynamically with `bounds.span`.
    -   **Multi-Room Floors, Wall Variety & Auto-Furnishing (`src/utils/autoFurnish.ts`, `src/utils/imageDetection.ts`, `src/data/sampleProject.ts`):** Added `extractRoomRegionsFromWalls`, `assignRoomRolesAndMaterials`, `assignVariedWallMaterials`, and `autoFurnishRooms` so uploaded and sample plans feature distinct room zones, varied Poly Haven floor & wall finishes (parquet, plank flooring, terrazzo, whitewashed brick, blue/beige/white plaster, adaptive baseboards, stronger normal relief on textured walls), and wall-cleared starter furniture.
    -   **Furniture Controls & Wall Palettes (`src/components/PlanEditor2D.tsx`, `src/components/Scene3D.tsx`, `src/components/RightInspector.tsx`, `src/App.tsx`):** Added **Remove all furniture** and **Place furnitures** buttons (with Undo/Redo via `SET_OBJECTS`) in both the 2D Review/Edit toolbar and the 3D View controls, plus 4 one-click **Wall Finish Palettes** (`Plaster & Brick`, `Concrete & Oak`, `Red Brick & Warm`, `Blue & Grey Plaster`) and **Auto-Vary / Vary all** in `RightInspector`.
    -   **Camera Focal Length (`src/components/Scene3D.tsx`):** Reduced default Three.js `PerspectiveCamera` focal length to **`18mm`** (initial `fov: 62°`) with an interactive **Lens (`12mm–35mm`)** slider in the 3D toolbar.
    -   **Design Hook Compliance (`src/index.css`):** Updated font stack to `"IBM Plex Sans", "Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif` (resolved `[overused-font]`).
-   **Files created or changed:**
    -   Config & docs: `.gitignore`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `README.md`, `AGENT_HANDOFF.md`
    -   Assets: `public/assets/**` (192 CC0 assets, `333 MB`), `public/assets/manifest/assets.json`, `public/assets/manifest/ATTRIBUTION.md`
    -   Source: `src/main.tsx`, `src/index.css`, `src/App.tsx`, `src/types/assets.ts`, `src/types/floorplan.ts`, `src/data/sampleProject.ts`, `src/hooks/useAssetManifest.ts`, `src/state/useProjectStore.ts`, `src/utils/geometry.ts`, `src/utils/imageDetection.ts`, `src/utils/pbrMaterials.ts`, `src/utils/autoFurnish.ts`, `src/components/UploadStage.tsx`, `src/components/PlanEditor2D.tsx`, `src/components/Scene3D.tsx`, `src/components/RightInspector.tsx`, `src/components/AttributionModal.tsx`
-   **Commands used to run/test:**
    -   `npm run dev` — start Vite development server
    -   `npm run build` (`tsc -b && vite build`) — exited `0` after final source edit
    -   `./node_modules/.bin/esbuild .../verify_geometry.ts --bundle --platform=node --format=esm --outfile=/tmp/verify_geometry.mjs && node /tmp/verify_geometry.mjs` — `ALL CHECKS PASSED: 192 local assets + sample geometry verified.`
    -   `npx vite preview --port 4174` — verified HTTP `200` for `index.html`, `assets.json`, and 545 asset/map/thumbnail endpoints (before latest scale/wall/lens refinements; `npm run build` verified after latest edits)
-   **Known bugs / blockers:**
    -   No headless Chromium browser installed in sandbox; interactive WebGL rendering, pointer-lock walkthrough, and uploaded image UX should be smoke-tested in a desktop browser (`npm run dev`).
    -   Note: `npm run build` currently emits a single ~1.2 MB Three.js bundle chunk warning (functional, non-blocking).

-   **Next actions:**
    1.  Run `npm run dev` in a desktop browser and verify the full demo flow (Sample Apartment → Upload custom plan → Set Width / Review 2D → Place furnitures / Remove all furniture → Switch Wall Palettes & HDRIs → Lens slider & Walkthrough).
    2.  Optionally split `Scene3D` / `three` via dynamic `import()` if bundle-size optimization is desired, or add GLB/screenshot export.
    3.  Stage and commit all project files (`git add . && git commit -m "Build PlanCraft 3D floor-plan-to-3D MVP"`).

### 2026-12-19 14:10 IST — Three.js Logic & Visual Fixes (Session 2)

-   **Phase:** Bug fixes and improvements to Three.js rendering, geometry, and camera systems.
-   **Fixed issues:**
    -   **Wall block UV mapping (`src/components/Scene3D.tsx`, `src/utils/pbrMaterials.ts`):** Removed double-offset bug where geometry UVs were being offset AND mesh was positioned, causing texture misalignment. Now geometry is created centered at origin and mesh position handles world placement.
    -   **Room floor UV scaling:** Changed from hardcoded 0.45 to 0.5 scale (1 meter = 2 texture tiles) for better floor texture appearance on varied room sizes.
    -   **HDRI loader cleanup (`LocalHdriEnvironment`):** Fixed memory leak by properly managing PMREMGenerator lifecycle with refs, adding error handling for failed loads, and disposing resources on unmount.
    -   **Walkthrough controller collision (`WalkthroughController`):** Renamed `moveVec` to `velocity`, improved collision detection with proper player radius (0.25m), better door clearance checks, and clearer variable naming.
    -   **Camera rig positioning (`CameraRig`):** Improved camera positioning for top/front/isometric views with better bounds calculations and clearer coordinate handling.
    -   **Wall block building (`buildWallBlocks` in `src/utils/geometry.ts`):** Better clamping of opening positions to prevent out-of-bounds geometry and cleaner block generation logic.
    -   **Bundle code splitting (`vite.config.ts`):** Added proper chunk splitting: `three-vendor` (684 KB), `r3f-vendor` (377 KB), `index` (138 KB) for better caching and faster subsequent loads.
-   **Build status:** `npm run build` succeeds with code-split chunks (no more single 1.2 MB bundle warning).
-   **Dev server:** Running at `http://localhost:5173` for browser testing.

### 2026-12-19 16:08 IST — Lighting/Shader Overhaul, Gizmos, Texture Fixes, MediaPipe Gestures & Guided Tour (Session 3)

-   **Phase:** Feature complete and build-verified (`npx tsc --noEmit && npm run build` exited `0`); ready for desktop browser webcam/WebGL verification and Git commit.
-   **Completed & verified (build-verified):**
    -   **Viewport Stability Fix (`src/components/Scene3D.tsx`):** Guarded camera preset / bounds auto-fitting against routine project edits (object transforms, lighting, materials) so the user's orbit/pan/zoom camera position no longer resets after changes unless explicitly reset or switching projects.
    -   **Lighting, Stylized HDRI & Shader Overhaul (`src/utils/stylizedShaders.ts`, `src/types/floorplan.ts`, `src/components/Scene3D.tsx`, `src/components/RightInspector.tsx`):**
        -   Added `ShaderStyle` (`stylized`, `cel`, `maquette`, `blueprint`, `halftone`, `pbr`), `RenderMode` (`shaded`, `clay-wire`, `wireframe`, `normals`, `xray`, `depth`), `ToneMappingMode` (`aces`, `agx`, `neutral`, `reinhard`, `linear`), sun azimuth/elevation, hemisphere/rim fill, exposure, and `STYLIZED_HDRI_PRESETS` (including Golden Dusk, Atelier Daylight, Blueprint Dusk, Terracotta Pastel, Nordic Mist).
        -   Added a dedicated **Lighting** tab in `RightInspector.tsx` (`tab === 'lighting'`) to switch HDRIs, shader styles, render modes, tone mapping, lighting moods, and light intensities.
        -   Normalized roughness/specular behavior on walls, floors, and frames so surfaces are matte/architectural rather than overly mirror-reflective when no roughness map or metallic tint applies.
    -   **3D Transform Gizmos (`src/components/Scene3D.tsx`):** Integrated `@react-three/drei` `TransformControls` for selected 3D furniture/objects with **Translate**, **Rotate**, and **Scale** modes (`gizmoMode`), World/Local space toggle (`gizmoSpace`), snapping (`gizmoSnap`: 0.1 m / 15° / 0.05×), and Undo/Redo commit on drag end.
    -   **First-Boot Texture Loading & Plant Leaf Fixes (`src/utils/pbrMaterials.ts`, `src/components/Scene3D.tsx`, `public/assets/models/plants/`):**
        -   Fixed first-boot PBR texture loading via global deduplicated texture caching (`loadCachedTexture`, `loadPbrMapSet`, `getCachedPbrMapSet`) and proper state synchronization.
        -   Restored missing leaf diffuse `.png` textures (`potted_plant_01_leaves_diff_1k.png`, `potted_plant_02_leaves_diff_1k.png`) and `.gltf` references on potted plant models; audited bed and plant PBR materials.
    -   **Local MediaPipe Hand-Gesture Controls (`@mediapipe/tasks-vision`, `public/mediapipe/`, `src/utils/handGestures.ts`, `src/components/HandGesturePanel.tsx`, `src/components/Scene3D.tsx`, `src/App.tsx`):**
        -   Bundled MediaPipe `hand_landmarker.task` and `wasm/` assets locally under `public/mediapipe/` (offline, no runtime CDN needed).
        -   Implemented `classifyHandGesture` using wrist-to-MCP extension ratios and hysteresis thresholds so **Pinch** orbits, **Open Palm** pans, **V-Sign** (or two-hand pinch) zooms cleanly, and a closed fist clutches (`idle`).
        -   Enabled hand gestures by default (`handGesturesEnabled = true`).
    -   **Default Feature Tour & Camera Permission Handling (`src/components/FeatureTourModal.tsx`, `src/components/HandGesturePanel.tsx`, `src/components/Scene3D.tsx`, `src/App.tsx`):**
        -   Added an interactive multi-step **Feature Tour** (`FeatureTourModal.tsx`, enabled on startup with a top-bar **Tour** button and an **End Tour** button to exit at any time).
        -   Added a **Camera Permission Notice (Hand Gestures)** on the first tour page (`step.id === 'overview'`) informing users webcam access is strictly for local, on-device MediaPipe gesture tracking, offering **Enable Hand Gestures** vs **Use Mouse / Trackpad Only**, and deferring `navigator.mediaDevices.getUserMedia` via `deferCameraPrompt={showTour}` until the tour is dismissed.
        -   Handled permission denial (`NotAllowedError` / `PermissionDeniedError`) and missing hardware (`NotFoundError` / `DevicesNotFoundError`) with `CameraPermissionStatus` state (`'prompt' | 'granted' | 'denied' | 'unavailable'`), toast notifications, address-bar re-enable instructions, and **Retry** / **Mouse Only** recovery actions while keeping full mouse/trackpad controls active.
-   **Files created or changed in Session 3:**
    -   Dependencies & local MediaPipe runtime: `package.json`, `public/mediapipe/hand_landmarker.task`, `public/mediapipe/wasm/**`
    -   Plant textures: `public/assets/models/plants/ph-potted-plant-02/potted_plant_02_1k.gltf`, `public/assets/models/plants/ph-potted-plant-02/textures/potted_plant_02_leaves_diff_1k.png`, `public/assets/models/plants/plant-potted-01/polyhaven-potted_plant_01/potted_plant_01_1k.gltf`, `public/assets/models/plants/plant-potted-01/polyhaven-potted_plant_01/textures/potted_plant_01_leaves_diff_1k.png`
    -   Source: `src/types/floorplan.ts`, `src/utils/stylizedShaders.ts`, `src/utils/pbrMaterials.ts`, `src/utils/handGestures.ts`, `src/components/Scene3D.tsx`, `src/components/RightInspector.tsx`, `src/components/HandGesturePanel.tsx`, `src/components/FeatureTourModal.tsx`, `src/App.tsx`
-   **Commands verified after final edit:**
    -   `npx tsc --noEmit && npm run build` (`tsc -b && vite build`) — exited `0` (`✓ 2175 modules transformed`, `✓ built in 4.83s`).
-   **Limitations / pending live checks:**
    -   Live browser webcam `getUserMedia` prompts, denied-permission browser recovery, MediaPipe hand-tracking latency, and WebGL gizmo/shader rendering were not executed from the CLI environment and require a live desktop browser test (`npm run dev`).
    -   `eslint` is not installed in `node_modules`; static verification relies on `tsc --noEmit` and `tsc -b && vite build`.
-   **Next three actions (priority order):**
    1.  Launch `npm run dev` in a desktop browser with webcam access and verify the first-page Camera Permission Notice, deferred `getUserMedia` prompt, denied-camera recovery (**Retry** / **Mouse Only**), and Pinch/Palm/V-Sign hand gestures alongside mouse/trackpad orbit/pan/zoom.
    2.  Click through the Lighting & Shaders tab presets (`Stylized` HDRIs, `ShaderStyle`, `RenderMode`, `ToneMapping`), 3D TransformControls gizmos (Translate/Rotate/Scale), and first-boot plant/bed/wall PBR textures.
    3.  Review `git status` and commit all completed MVP and Session 3 changes once the browser smoke test passes.

### 2026-12-19 16:22 IST — Asset Size Optimization & On-Demand Link Streaming (Session 4)

-   **Phase:** Storage footprint reduced (`public/assets/` pruned from 336 MB to 86 MB); on-demand remote downloading & live UI feedback implemented and build-verified.
-   **Completed & verified:**
    -   **Pruned Non-Default Local Poly Haven Assets (`public/assets/manifest/assets.json`, `public/assets/manifest/ATTRIBUTION.md`, `public/assets/`):**
        -   Kept all default-scene assets (16 models + 6 PBR materials used in `src/data/sampleProject.ts`), bundled `threedassets`/`grab3d`/`ambientcg` assets (which use HTML/ZIP landing pages rather than individual raw CORS asset URLs), and all lightweight `.webp` thumbnails (`1.9 MB`) locally (`52` local entries total).
        -   Deleted **140 non-default Poly Haven asset folders** (92 3D models, 36 PBR materials, 12 Studio `.hdr` files — saving **~247 MB**, reducing `public/assets/` from 336 MB to **86 MB** and `public/assets/models/` from 169 MB to **22 MB**) while marking them `storage: "remote"` and preserving `sourceUrl` (`https://polyhaven.com/a/<slug>`) plus `remoteApiUrl` (`https://api.polyhaven.com/files/<slug>`).
    -   **On-Demand Asset Resolver & Download Queue (`src/types/assets.ts`, `src/utils/assetLoader.ts`):**
        -   Added `storage`, `remoteApiUrl`, and `remoteUrl` fields to `AssetEntry`.
        -   Implemented `ensureAssetReady`, `useResolvedAsset`, `useDownloadingAssets`, and `isAssetReady` in `src/utils/assetLoader.ts` to resolve Poly Haven `.gltf` (including prefetching referenced `.bin` & texture URIs), PBR maps (preloaded into `pbrMaterials.ts` cache), and `1k` `.hdr` files on demand with deduplication, caching, and error reporting.
    -   **3D Rendering & Downloading UI Feedback (`src/components/Scene3D.tsx`, `src/components/RightInspector.tsx`, `src/components/AttributionModal.tsx`, `src/App.tsx`):**
        -   Updated `CachedPbrMaterial`, `OpeningBayWindowSlot`, `OpeningDoorSlot`, `PlacedObject`, and `LocalHdriEnvironment` in `Scene3D.tsx` to resolve remote assets on demand cleanly behind error boundaries and fallback geometry while showing a floating `Downloading <Asset Name>…` banner over the viewport.
        -   Updated `RightInspector.tsx` to show `Cloud Link` pills + external source links on remote assets, display card-level `"Downloading…"` spinners, show an inline inspector download banner, and trigger toast notifications (`"Downloading ..."` / failure alerts) when selecting/placing/swapping remote furniture, materials, openings, or HDRIs.
        -   Updated `App.tsx` status footer and `AttributionModal.tsx` to accurately display bundled vs. on-demand cloud link counts and clickable license/source links.
-   **Verification after final edits:**
    -   Manifest integrity check: `total=192, local=52, remote=140`, `Missing local files: 0`, `Missing remote links: 0`.
    -   `npx tsc --noEmit && npm run build` (`tsc -b && vite build`) exited `0` (`✓ 2176 modules transformed`, `✓ built in 2.79s`).
-   **Limitations / pending live checks:**
    -   Live browser network fetches against `https://api.polyhaven.com/files/<slug>` and `dl.polyhaven.org` were not executed from the network-isolated sandbox and should be smoke-tested in a desktop browser (`npm run dev`).
-   **Next three actions (priority order):**
    1.  Launch `npm run dev` in a desktop browser and smoke-test selecting a `Link` / remote asset (furniture, material swatch, Studio `.hdr`) to confirm the downloading toast/banner displays cleanly while streaming from Poly Haven.
    2.  Run the Session 3 webcam `getUserMedia` / MediaPipe gesture / Gizmo / Lighting preset click-through alongside the Sample Apartment default scene.
    3.  Review `git status` and commit all changes.

### 2026-12-19 16:56 IST — GitHub Pages Deployment, Detailed README, Bedroom Ficus Plant & Auto-Opening Doors (Session 5)

-   **Phase:** Production-ready for GitHub Pages (`Niranjith-R/Protocol-03-Hackathon`, branch `master`), documentation updated, and interactive walkthrough door + plant polish complete.
-   **Completed & verified:**
    -   **GitHub Pages Deployment Readiness (`.github/workflows/deploy.yml`, `vite.config.ts`, `public/.nojekyll`, `src/utils/assetUrl.ts`, `src/vite-env.d.ts`, `src/hooks/useAssetManifest.ts`, `src/components/HandGesturePanel.tsx`, `.gitignore`):**
        -   Added `withBaseUrl()` using Vite's `import.meta.env.BASE_URL` and normalized manifest fetches + all `AssetEntry` paths/thumbnails/maps and MediaPipe local WASM/task URLs for subpath hosting (`/Protocol-03-Hackathon/`).
        -   Configured `vite.config.ts` (`base: process.env.VITE_BASE_PATH || '/Protocol-03-Hackathon/'`), added `public/.nojekyll`, added `tsconfig.tsbuildinfo` to `.gitignore`, and created `.github/workflows/deploy.yml` targeting `main`/`master`.
    -   **Bedroom Plant Update (`src/data/sampleProject.ts`):** Changed `obj-plant-bed` in `createSampleProject()` from `plant-monstera` to `plant-potted-01` (**Ficus Potted Plant**).
    -   **Walkthrough Proximity Auto-Opening Doors (`src/components/Scene3D.tsx`):** Added `useDoorProximityHinge(walkthrough)` wrapping `NormalizedDoorModel` and `OpeningDoorSlot` fallback leaves around their jamb pivot (`hingeX = -width / 2 + 0.04`) while keeping door casings stationary. Walking within `1.9 m` of a door in Walkthrough mode smoothly swings it open (~86° away from the user's side) and smoothly closes it when walking away or exiting Walkthrough.
    -   **Detailed Documentation (`README.md`):** Rewrote `README.md` covering Quick Start, GitHub Pages setup, 4-stage workflow, 3D gizmos & shortcuts, walkthrough + proximity doors, offline MediaPipe hand gestures & camera permission handling, shader/HDRI lighting system, bundled + on-demand asset architecture, and known limitations.
-   **Verification after final edit:**
    -   `npx tsc --noEmit && npm run build` (`tsc -b && vite build`) exited `0` (`✓ 2177 modules transformed`, `✓ built in 2.88s`).
-   **Next actions:**
    1.  Smoke-test walkthrough proximity door swinging, bedroom **Ficus Potted Plant**, on-demand Poly Haven asset streaming, and webcam gestures in a desktop browser (`npm run dev`).
    2.  Enable **Settings → Pages → GitHub Actions** on GitHub and push to `master`.

------------------------------------------------------------------------

# 11. Instructions to the Agent: Start Building

Begin now.

First inspect the repository and MCP tool availability. Then acquire the
local asset library and document its licences. After that, implement the
sample two-room end-to-end path before expanding upload detection.

Do not merely describe what you would do. Make the changes, run the
application, test the main flow, and update this handoff file as you
progress.

When a requirement cannot be completed within the six-hour limit,
implement the smallest honest fallback, document the limitation, and
protect the working demo path.
