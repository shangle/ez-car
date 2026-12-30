import * as THREE from 'three';
import type { AxleSpec, CarBlueprint, LodConfig } from '../blueprint';
import type { MaterialLibrary } from '../materials';
import {
  RawMeshBuilder,
  createPartMesh,
  loftHalfStations,
  type Vec3,
} from '../mesh-builder';
import { clamp01, lerp, type BodyEnvelope } from './envelope';

const MIN_STATION_SPACING = 0.014;

/**
 * Generates sorted, deduplicated Z-station coordinates descending from front bumper (+Z)
 * to body rear end (-Z), packing dense angular stations around every wheel arch.
 */
function buildZStations(bp: CarBlueprint, lod: LodConfig, env: BodyEnvelope): number[] {
  const { zFrontBumper, zCowl } = env.layout;
  const zEnd = env.zBodyRearEnd;
  const raw: number[] = [];

  const pushZ = (z: number) => {
    if (z <= zFrontBumper + 1e-4 && z >= zEnd - 1e-4) {
      raw.push(Math.max(zEnd, Math.min(zFrontBumper, z)));
    }
  };

  pushZ(zFrontBumper);
  pushZ(zFrontBumper - 0.08);
  pushZ(zFrontBumper - 0.22);
  pushZ(zCowl);
  pushZ(zEnd);
  pushZ(zEnd + 0.08);
  pushZ(zEnd + 0.22);

  // Add dense analytical samples across every wheel arch inside the main body
  const archSegs = Math.max(8, lod.archSegments);
  for (const axle of bp.chassis.axles) {
    if (!env.isAxleInBody(axle)) continue;
    const archR = env.archRadiusFor(axle);
    pushZ(axle.z + archR + 0.06);
    pushZ(axle.z - archR - 0.06);
    for (let i = 0; i <= archSegs; i++) {
      // Cosine spacing concentrates stations at the sharp vertical arch flanks!
      const theta = (i / archSegs) * Math.PI;
      const dz = Math.cos(theta) * archR;
      pushZ(axle.z + dz);
    }
  }

  // Uniform longitudinal fill so smooth curves/tapers never look faceted
  const span = zFrontBumper - zEnd;
  const fillStep = Math.max(0.28, span / (14 + lod.lengthSubdivisions * 8));
  for (let z = zFrontBumper - fillStep; z > zEnd; z -= fillStep) {
    pushZ(z);
  }

  // Sort descending (+Z -> -Z) and deduplicate stations closer than MIN_STATION_SPACING
  raw.sort((a, b) => b - a);
  const out: number[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const z = raw[i];
    if (out[out.length - 1] - z >= MIN_STATION_SPACING) {
      out.push(z);
    } else if (i === raw.length - 1) {
      out[out.length - 1] = z;
    }
  }
  return out;
}

/**
 * Evaluates a crisp 8-point +X cross-section at longitudinal station z,
 * ordered bottom sill (j=0) -> centerline hood/deck top (j=7).
 */
function sampleHalfCrossSection(
  z: number,
  bp: CarBlueprint,
  env: BodyEnvelope,
): Vec3[] {
  const halfW = env.halfWidthAt(z);
  const yBelt = env.beltHeightAt(z);
  const yDeck = env.deckCenterHeightAt(z);
  const ySillBase = env.sillHeightAt(z);

  const archHit = env.archCutoutYAt(z);
  const inArch = archHit !== null;
  const yBottom = inArch ? Math.max(ySillBase, archHit.y) : ySillBase;

  const usableH = Math.max(0.08, yBelt - yBottom);
  const barrel = bp.body.sideBarrel;
  // Smooth arch-zone blend eliminates vertical pinch lines at arch start/end!
  let archBlend = 0;
  for (const axle of bp.chassis.axles) {
    if (!env.isAxleInBody(axle)) continue;
    const archR = env.archRadiusFor(axle);
    const dz = Math.abs(z - axle.z);
    if (dz < archR + 0.14) {
      const t = Math.max(0, Math.min(1, 1 - dz / (archR + 0.14)));
      archBlend = Math.max(archBlend, t * t * (3 - 2 * t));
    }
  }
  const tuckIn = lerp(0.048, 0.004, archBlend);
  const shoulderIn = 0.042 + (1 - bp.body.creaseSharpness) * 0.025;
  const effectiveBarrel = barrel * lerp(1.0, 0.45, archBlend);

  // Nose/tail subtle vertical rounding on extreme front/rear stations
  const dFront = env.layout.zFrontBumper - z;
  const dRear = z - env.zBodyRearEnd;
  const isCabOnly = bp.boxTopology === 'cab-box' || bp.boxTopology === 'tractor';
  let endInsetZ = 0;
  if (dFront < 0.14) {
    const u = clamp01(1 - dFront / 0.14);
    endInsetZ = -0.042 * u * u;
  } else if (!isCabOnly && dRear < 0.14) {
    const u = clamp01(1 - dRear / 0.14);
    endInsetZ = 0.04 * u * u;
  }

  // Smooth profile points bottom -> top
  const pts: Vec3[] = [
    // 0: Bottom sill / arch cutout edge
    { x: Math.max(0.15, halfW - tuckIn), y: yBottom, z: z + endInsetZ * 0.45 },
    // 1: Lower body lip / cladding transition
    { x: halfW - lerp(0.02, 0.002, archBlend), y: yBottom + usableH * 0.18, z: z + endInsetZ * 0.2 },
    // 2: Lower mid-door crease
    { x: halfW + effectiveBarrel * 0.55, y: yBottom + usableH * 0.42, z },
    // 3: Widest mid-body barrel bulge
    { x: halfW + effectiveBarrel, y: yBottom + usableH * 0.66, z },
    // 4: Upper fender / character line shoulder (crisp crease!)
    { x: halfW + effectiveBarrel * 0.32, y: yBelt - Math.min(0.055, usableH * 0.14), z: z + endInsetZ * 0.15 },
    // 5: Beltline outer corner
    { x: Math.max(0.15, halfW - shoulderIn), y: yBelt, z: z + endInsetZ * 0.35 },
    // 6: Mid-hood / deck blend
    { x: Math.max(0.08, (halfW - shoulderIn) * 0.52), y: lerp(yBelt, yDeck, 0.72), z: z + endInsetZ * 0.45 },
    // 7: Centerline crown (x = 0)
    { x: 0, y: yDeck, z: z + endInsetZ * 0.45 },
  ];

  // Subtle corner wrap only at exact bumper face (never pulling behind tires!)
  if (dFront < 0.005) {
    const noseFactor = bp.archetype === 'Boxy_SUV_4x4' || bp.boxTopology === 'cab-box' ? 0.96 : 0.92;
    for (let i = 0; i <= 5; i++) {
      pts[i].x *= noseFactor;
    }
  }

  return pts;
}

/** Closes the +X half front nose or rear tail cap cleanly to centerline x = 0. */
function capEndSection(
  builder: RawMeshBuilder,
  section: readonly Vec3[],
  isFront: boolean,
): void {
  const n = section.length;
  for (let j = 0; j < n - 1; j++) {
    const p0 = section[j];
    const p1 = section[j + 1];
    const c0: Vec3 = { x: 0, y: p0.y, z: p0.z };
    const c1: Vec3 = { x: 0, y: p1.y, z: p1.z };
    if (isFront) {
      builder.addOrientedQuad(c0, p0, p1, c1, { x: 0, y: 0, z: 1 });
    } else {
      builder.addOrientedQuad(c0, p0, p1, c1, { x: 0, y: 0, z: -1 });
    }
  }
}

/**
 * Generates analytical wheel-arch flare molding AND inward watertight wheel-well tunnel + backing wall
 * for one axle on the +X side.
 */
function buildArchFlareAndLiner(
  axle: AxleSpec,
  bp: CarBlueprint,
  lod: LodConfig,
  env: BodyEnvelope,
  flareBuilder: RawMeshBuilder,
  linerBuilder: RawMeshBuilder,
): void {
  const archR = env.archRadiusFor(axle);
  const segs = Math.max(10, lod.archSegments + 4);
  const flareW = bp.body.flareWidth;
  const flareH = Math.min(0.068, Math.max(0.032, flareW * 1.45));
  const halfTireSpan = axle.dual ? axle.wheelWidth * 1.12 : axle.wheelWidth * 0.5;
  // Inner backing wall clears the inner tire sidewall cleanly
  const innerWallX = Math.max(0.18, axle.track * 0.5 - halfTireSpan - 0.065);

  const outerLip: Vec3[] = [];
  const flareTop: Vec3[] = [];
  const flareOuterTop: Vec3[] = [];
  const innerEdge: Vec3[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI;
    const dz = Math.cos(theta) * archR;
    const z = axle.z + dz;
    const yArch = env.axleArchY(axle, dz);
    const yBase = yArch ?? env.sillHeightAt(z);

    // Match the exact outer body panel X near the arch lip
    const halfW = env.halfWidthAt(z);
    const xBody = halfW - 0.012;
    const xFlare = xBody + flareW;
    const yBelt = env.beltHeightAt(z);
    const yTop = Math.min(yBelt - 0.015, yBase + flareH);

    // Slightly pull flare radial direction outward along arch normal
    const nz = Math.cos(theta);
    const ny = Math.sin(theta);
    const zTop = z + nz * (flareH * 0.65);

    outerLip.push({ x: xBody - 0.018, y: yBase, z });
    flareOuterTop.push({ x: xFlare, y: yBase + ny * 0.004, z });
    flareTop.push({ x: xBody + 0.008, y: yTop, z: zTop });
    innerEdge.push({ x: innerWallX, y: yBase, z });
  }

  for (let i = 0; i < segs; i++) {
    // Outward-facing wheel arch lip bevel (faces +X / radial outward)
    const dirMidZ = Math.cos(((i + 0.5) / segs) * Math.PI);
    const dirMidY = Math.sin(((i + 0.5) / segs) * Math.PI);
    flareBuilder.addOrientedQuad(
      outerLip[i],
      outerLip[i + 1],
      flareOuterTop[i + 1],
      flareOuterTop[i],
      { x: 0.25, y: -dirMidY, z: -dirMidZ },
    );
    flareBuilder.addOrientedQuad(
      flareOuterTop[i],
      flareOuterTop[i + 1],
      flareTop[i + 1],
      flareTop[i],
      { x: 1, y: dirMidY * 0.4, z: dirMidZ * 0.4 },
    );

    // Inward dark wheel-well tunnel (normals point down/inward toward tire center!)
    linerBuilder.addOrientedQuad(
      outerLip[i],
      outerLip[i + 1],
      innerEdge[i + 1],
      innerEdge[i],
      { x: 0, y: -dirMidY, z: -dirMidZ },
    );
  }

  // Watertight inner backing wall closing off wheel well so zero daylight leaks across vehicle
  const wallBottomY = Math.min(bp.chassis.groundClearance + 0.02, axle.wheelRadius * 0.5);
  const centerBack: Vec3 = { x: innerWallX, y: wallBottomY, z: axle.z };
  for (let i = 0; i < segs; i++) {
    linerBuilder.addTri(centerBack, innerEdge[i], innerEdge[i + 1]);
  }
}

/**
 * Builds the main lofted body shell, analytical wheel-arch flares, and recessed wheel-well liners.
 * Uses half-mesh mirroring across X = 0 for guaranteed bilateral symmetry.
 */
export function buildBody(
  bp: CarBlueprint,
  lod: LodConfig,
  materials: MaterialLibrary,
  env: BodyEnvelope,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Body_Shell';

  const zStations = buildZStations(bp, lod, env);
  const halfSections = zStations.map((z) => sampleHalfCrossSection(z, bp, env));

  // Main body loft (+X half -> mirror to -X)
  const bodyHalf = new RawMeshBuilder();
  loftHalfStations(bodyHalf, halfSections);
  capEndSection(bodyHalf, halfSections[0], true);
  capEndSection(bodyHalf, halfSections[halfSections.length - 1], false);

  const bodyFull = new RawMeshBuilder();
  bodyFull.append(bodyHalf);
  bodyFull.addMirroredCopyFrom(bodyHalf);

  // Crease angle tuned by creaseSharpness (higher sharpness = tighter split threshold)
  const creaseDeg = lerp(52, 26, bp.body.creaseSharpness);
  group.add(createPartMesh('Body_MainLoft', bodyFull.toGeometry(creaseDeg), materials.Paint));

  // Wheel-arch flares + inner wheel-well liners
  const flareHalf = new RawMeshBuilder();
  const linerHalf = new RawMeshBuilder();

  for (const axle of bp.chassis.axles) {
    if (!env.isAxleInBody(axle)) continue;
    buildArchFlareAndLiner(axle, bp, lod, env, flareHalf, linerHalf);
  }

  if (flareHalf.triangleCount > 0) {
    const flareFull = new RawMeshBuilder();
    flareFull.append(flareHalf);
    flareFull.addMirroredCopyFrom(flareHalf);
    const flareMat = bp.trim.cladding ? materials.Cladding : materials.Paint;
    group.add(createPartMesh('Body_ArchFlares', flareFull.toGeometry(38), flareMat));
  }

  if (linerHalf.triangleCount > 0) {
    const linerFull = new RawMeshBuilder();
    linerFull.append(linerHalf);
    linerFull.addMirroredCopyFrom(linerHalf);
    group.add(createPartMesh('Body_WheelWellLiners', linerFull.toGeometry(48), materials.InteriorDark, false, true));
  }

  // Optional matte lower rocker cladding strips between axles
  if (bp.trim.cladding) {
    const claddingHalf = new RawMeshBuilder();
    const axles = bp.chassis.axles.filter((a) => env.isAxleInBody(a));
    if (axles.length >= 2) {
      const zStart = axles[0].z - env.archRadiusFor(axles[0]) - 0.01;
      const zEnd = axles[axles.length - 1].z + env.archRadiusFor(axles[axles.length - 1]) + 0.01;
      if (zStart - zEnd > 0.3) {
        const y0 = env.sillHeightAt((zStart + zEnd) * 0.5);
        const y1 = y0 + Math.min(0.16, (env.beltHeightAt((zStart + zEnd) * 0.5) - y0) * 0.24);
        const x0 = env.halfWidthAt((zStart + zEnd) * 0.5) - 0.015;
        const x1 = x0 + 0.032;
        claddingHalf.addOrientedQuad(
          { x: x1, y: y0 + 0.01, z: zStart },
          { x: x1, y: y0 + 0.01, z: zEnd },
          { x: x1, y: y1, z: zEnd },
          { x: x1, y: y1, z: zStart },
          { x: 1, y: 0, z: 0 },
        );
        claddingHalf.addOrientedQuad(
          { x: x0, y: y0, z: zStart },
          { x: x0, y: y0, z: zEnd },
          { x: x1, y: y0 + 0.01, z: zEnd },
          { x: x1, y: y0 + 0.01, z: zStart },
          { x: 0.4, y: -1, z: 0 },
        );
        claddingHalf.addOrientedQuad(
          { x: x1, y: y1, z: zStart },
          { x: x1, y: y1, z: zEnd },
          { x: x0 + 0.01, y: y1 + 0.015, z: zEnd },
          { x: x0 + 0.01, y: y1 + 0.015, z: zStart },
          { x: 0.4, y: 1, z: 0 },
        );
      }
    }
    if (claddingHalf.triangleCount > 0) {
      const cladFull = new RawMeshBuilder();
      cladFull.append(claddingHalf);
      cladFull.addMirroredCopyFrom(claddingHalf);
      group.add(createPartMesh('Body_RockerCladding', cladFull.toGeometry(35), materials.Cladding));
    }
  }

  return group;
}
