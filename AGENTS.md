# AGENTS.md — ez-car Workspace Rules

## Vision & Scope
`ez-car` is a deterministic, seed-driven procedural 3D vehicle generator in TypeScript and Three.js, modeled on `dgreenheck/ez-tree`.
- **Target coverage:** ~95% of everyday road vehicles across 6 structural topologies and 13 starter presets: passenger cars, crossovers/SUVs, minivans, pickups, cargo/passenger vans, box trucks, transit buses, and standard highway semi tractors.
- **Out of scope for v1 (do NOT build):** 2-wheelers, tanks/tracks, construction cranes, articulated multi-unit trailers, military armor, sci-fi/hover vehicles, or interior cockpit realism beyond a clean dark silhouette cabin shell.
- **Target poly budget:** Crisp mid-poly (~12k–25k triangles at LOD0) for near-instant (<25 ms) live slider scrubbing and clean automotive reflections.

## Core Architecture (Hard Rules)
1. **Two-Stage Deterministic Pipeline (mirroring `ez-tree`):**
   - **Stage 1 (`src/core/blueprint.ts`):** Resolves `seed` + archetype preset + overrides into a pure, serializable JSON `CarBlueprint`. **ALL RNG calls happen ONLY in Stage 1.**
   - **Stage 2 (`src/core/builders/*`):** Pure functions mapping `(blueprint: CarBlueprint, lod: LodConfig) => THREE.Group`. **ZERO RNG calls inside geometry builders.** Same blueprint across LOD0/LOD1/LOD2 must keep identical silhouettes and axle/wheel positions.
2. **PRNG Isolation:** Never call `Math.random()`. Use the single seeded PRNG module at `src/core/rng.ts` (Mulberry32).
3. **Decoupled Longitudinal Zones:**
   - Outer longitudinal zones satisfy `hoodLength + cabinLength + rearDeckLength === chassis.length`.
   - Axle placement is decoupled (`wheelbase` + `frontOverhang`), centered around `z = 0` at the wheelbase midpoint.
4. **Coordinate System & Units (documented in `CONTRACT.md`):**
   - Right-handed, **Y-up**, **meters** (real-world scale: 1 unit = 1 m).
   - **+Z = forward** (front bumper), **-Z = rear**, **+X = driver's left**, **Y = 0 = ground plane** (tires touch `y = 0` within `±0.005 m`).
   - Vehicle centered laterally on `X = 0` and longitudinally around its wheelbase midpoint.
   - Positive `rakeDeg` tilts the nose downward via `Chassis.rotation.x = +degToRad(rakeDeg)` (NEVER applied to `Wheel_*`).
5. **Standardized Scene Hierarchy (GLB-ready):**
   - `Root` -> `Chassis` + `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (+ `Wheel_R2L`, `Wheel_R2R` for 3-axle tractors).
   - Wheel group origins sit at their exact axle rotation centers `(±track / 2, wheelRadius, zAxle)`.
6. **Material Slots (consistent across builders):**
   `Paint`, `PaintSecondary`, `Cladding`, `Glass`, `InteriorDark`, `TrimBlack`, `Chrome`, `RubberTire`, `RimMetal`, `BrakeDisc`, `BrakeCaliper`, `HeadlightGlass`, `HeadlightDRL`, `TaillightRed`, `AmberSignal`, `LicensePlate`.
7. **Pure Analytical Geometry & Offline Core:**
   - `@ez-car/core` uses pure procedural Three.js `BufferGeometry` (no CSG/WASM dependencies upfront) and makes zero network fetches or DOM calls so unit tests run directly in Node via Vitest.

## Libraries & Conventions
- TypeScript (strict), Vite dual build (`build:lib` + `build:app`), Three.js (`>= 0.179.0`), Tweakpane v4 for the studio UI.
- Never copy code or assets from CC BY-NC datasets or unlicensed repos.

## Verification Loop (Run Before Reporting Any Milestone Done)
1. `npm.cmd run typecheck` — zero TypeScript errors.
2. `npm.cmd test` — determinism hash, bounding-box sanity, tire ground contact (`minY ≈ 0`), symmetry across `X = 0`, and non-NaN unit normal checks across all 13 presets.
3. `npm.cmd run build:lib` and `npm.cmd run build:app` — clean dual production build.
4. `npm.cmd run capture` — headless Playwright multi-angle PNG renders (`front_3q`, `side`, `rear_3q`, `front`, `rear`, `wheel_closeup`) into `tmp/renders/`, inspected visually at full resolution.
