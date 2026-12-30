# CONTRACT.md — ez-car Geometry & Scene Contract

## 1. Coordinate System & Scale
- **Handedness:** Right-handed Cartesian.
- **Up axis:** `+Y`.
- **Forward axis:** `+Z` (front bumper faces `+Z`; rear bumper faces `-Z`).
- **Lateral axis:** `+X` = driver's left (viewer's right when looking from behind at `-Z` toward `+Z`); `-X` = driver's right.
- **Units:** Meters (`1 unit = 1 m`, real-world dimensions).
- **Ground plane:** `Y = 0`. Bottom of all tires rests on `y = 0` within `±0.005 m`.
- **Lateral origin:** `X = 0` is the vehicle centerline.
- **Longitudinal origin:** `Z = 0` is the midpoint between the front axle and the rear axle center (for 3-axle tandem tractors, midpoint between front axle and midpoint of the two rear axles).
- **Rake rotation:** Positive `chassis.rakeDeg` tilts the front nose slightly downward. In right-handed `+Y` up / `+Z` forward, this is `Chassis.rotation.x = +degToRad(rakeDeg)`. Applied strictly to `Chassis`, never to `Wheel_*`.

## 2. Longitudinal Zone Convention (Decoupled from Axles)
Outer body length zones sum strictly to `chassis.length`:
- `zFrontAxle = +wheelbase / 2`
- `zRearCenter = -wheelbase / 2`
- `zFrontBumper = zFrontAxle + frontOverhang`
- `zRearBumper = zFrontBumper - length`
- `zCowl = zFrontBumper - hoodLength`
- `zCabinEnd = zCowl - cabinLength`
- `rearDeckLength = length - hoodLength - cabinLength` (always `>= 0`)

## 3. Standardized Scene Hierarchy (GLB-ready)
```
Root (THREE.Group, name = "Car_<archetype>_<seed>")
├── Chassis (THREE.Group, name = "Chassis", rotation.x = +degToRad(rakeDeg))
│   ├── Underbody / Frame rails
│   ├── Body shell (mirrored half-loft + wheel-arch flares + wheel-well liners)
│   ├── Greenhouse (roof, pillars, recessed interior shell, flush glass)
│   ├── Fascia (grille, headlights, taillights, bumpers, license plate)
│   └── Upfit (pickup bed / cargo box / semi fifth-wheel + stacks + tanks / bus HVAC)
├── Wheel_FL (origin at (+track/2, wheelRadius, zAxle0))
├── Wheel_FR (origin at (-track/2, wheelRadius, zAxle0))
├── Wheel_RL (origin at (+track/2, wheelRadius, zAxle1))
├── Wheel_RR (origin at (-track/2, wheelRadius, zAxle1))
├── Wheel_R2L (optional, 3rd axle: (+track/2, wheelRadius, zAxle2))
└── Wheel_R2R (optional, 3rd axle: (-track/2, wheelRadius, zAxle2))
```
Wheel group origins lie exactly at the axle rotation center so rotating around local `X` spins the wheel cleanly in physics engines.

## 4. Material Slot Names (16 Canonical Slots)
1. `Paint` — Primary body clearcoat finish
2. `PaintSecondary` — Two-tone accents, cargo box, bus HVAC pod
3. `Cladding` — Matte polymer lower trim, arch flares, pickup bedliner
4. `Glass` — Tinted automotive glazing over dark interior cavity
5. `InteriorDark` — Cabin interior shell and wheel-well inner liners
6. `TrimBlack` — Underbody, frame rails, grilles, pillars/weatherstrips
7. `Chrome` — Metallic brightwork, fuel tanks, exhaust stacks, hub caps
8. `RubberTire` — Matte dark vulcanized rubber
9. `RimMetal` — Alloy or steel wheel rim and spokes
10. `BrakeDisc` — Brushed steel brake rotor
11. `BrakeCaliper` — Painted brake caliper
12. `HeadlightGlass` — Clear outer headlamp lens
13. `HeadlightDRL` — Emissive white DRL / headlamp projector accent
14. `TaillightRed` — Red tail / brake lamp lens with subtle emissive glow
15. `AmberSignal` — Amber turn-signal / side-marker indicator
16. `LicensePlate` — Light neutral license plate blank

## 5. Determinism Contract
- **Stage 1 (`resolveBlueprint`)**: Only place where `SeededRng` (`src/core/rng.ts`) may be called. Produces a pure JSON-serializable `CarBlueprint`.
- **Stage 2 (`generateCar` and all `src/core/builders/*`)**: Strictly pure functions with zero RNG calls and zero DOM/network dependencies. Identical blueprints produce byte-identical `Float32Array` vertex positions and normals.
- **`Math.random()` is forbidden** everywhere in the repository.

## 6. Geometry Quality Invariants
- All normals are unit-length (`0.98 <= |n| <= 1.02`), finite (no `NaN`/`Infinity`), and split at crease angles so beltlines and roof rails reflect crisply.
- Mirrored `-X` geometry flips triangle winding `(a, b, c) -> (a, c, b)` so outward orientation is preserved on both halves.
- Lateral bounding box symmetry satisfies `|min.x + max.x| <= 0.01 m`.
- Ground contact satisfies `|min.y| <= 0.005 m`.
