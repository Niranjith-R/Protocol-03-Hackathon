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

-   [ ] Application starts with documented commands.
-   [ ] Sample plan loads reliably.
-   [ ] User can upload a supported floor-plan image up to 16 MB.
-   [ ] 2D plan can be reviewed and manually corrected.
-   [ ] Structured geometry is generated or loaded.
-   [ ] Walls and floors appear in 3D.
-   [ ] Doors and windows are represented.
-   [ ] Orbit, pan, zoom, and reset camera work.
-   [ ] At least one furniture model loads from local assets.
-   [ ] User can switch between multiple downloaded assets in at least
    one category.
-   [ ] User can switch floor/wall materials.
-   [ ] First-person walkthrough works or a clearly labelled fallback
    view is provided.
-   [ ] No essential runtime asset depends on a remote MCP request.
-   [ ] Asset licences and attribution are documented.
-   [ ] README and agent handoff file are present.

## Stretch goals

-   [ ] More robust automatic room/wall segmentation.
-   [ ] Scale calibration.
-   [ ] Multiple room types and irregular polygons.
-   [ ] Furniture collision and snapping.
-   [ ] Design suggestions.
-   [ ] GLB export.
-   [ ] Screenshot export.
-   [ ] WebXR/AR/VR.
-   [ ] Gesture controls.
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

### Next actions

1.  Inspect the repository and verify the MCP connection.
2.  Download a small, licensed starter library of furniture,
    doors/windows, PBR materials, and one HDRI; create the asset
    manifest and attribution file.
3.  Implement the sample two-room geometry and render it as an
    interactive 3D scene.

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
