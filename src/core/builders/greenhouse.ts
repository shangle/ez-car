import * as THREE from 'three';
import type { CarBlueprint, LodConfig } from '../blueprint';
import type { MaterialLibrary } from '../materials';
import { RawMeshBuilder, createPartMesh, type Vec3 } from '../mesh-builder';
import { lerp, type BodyEnvelope } from './envelope';

function addThickQuad(
  builder: RawMeshBuilder,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  outward: Vec3,
): void {
  builder.addOrientedQuad(a, b, c, d, outward);
}

/**
 * Adds a painted pillar strip along a slanted edge connecting beltline base to roof rail.
 */
function addPillarStrip(
  builder: RawMeshBuilder,
  bFront: Vec3,
  bRear: Vec3,
  rFront: Vec3,
  rRear: Vec3,
  outwardX = 1,
): void {
  const depth = 0.032;
  const fIn: Vec3 = { x: bFront.x - outwardX * depth, y: bFront.y, z: bFront.z };
  const rIn: Vec3 = { x: bRear.x - outwardX * depth, y: bRear.y, z: bRear.z };
  const rfIn: Vec3 = { x: rFront.x - outwardX * depth, y: rFront.y, z: rFront.z };
  const rrIn: Vec3 = { x: rRear.x - outwardX * depth, y: rRear.y, z: rRear.z };

  // Outer face
  addThickQuad(builder, bFront, bRear, rRear, rFront, { x: outwardX, y: 0.15, z: 0 });
  // Front edge cap
  addThickQuad(builder, fIn, bFront, rFront, rfIn, { x: 0, y: 0, z: 1 });
  // Rear edge cap
  addThickQuad(builder, bRear, rIn, rrIn, rRear, { x: 0, y: 0, z: -1 });
}

/**
 * Builds the greenhouse canopy:
 * - Painted crowned roof panel connecting front header to rear header
 * - Painted A/B/C/(D) pillars solidly anchoring roof to beltline
 * - Recessed dark interior backing cavity so glass has realistic depth
 * - Flush tinted glazing panels (windshield, side glass, rear glass)
 */
export function buildGreenhouse(
  bp: CarBlueprint,
  _lod: LodConfig,
  materials: MaterialLibrary,
  env: BodyEnvelope,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Greenhouse';

  const gs = env.greenhouseSpan();
  const crown = bp.body.roofArchCrown;
  const isCabOnly = bp.boxTopology === 'cab-box' || bp.boxTopology === 'tractor';
  const isVanOrBus = bp.boxTopology === '1-box' || bp.archetype === 'Boxy_SUV_4x4';

  const paintHalf = new RawMeshBuilder();
  const trimHalf = new RawMeshBuilder();
  const glassHalf = new RawMeshBuilder();
  const interiorHalf = new RawMeshBuilder();

  // Sample roof stations longitudinally for subtle arch crown along Z
  const roofSegs = 6;
  const roofPts: Vec3[][] = [];
  for (let i = 0; i <= roofSegs; i++) {
    const t = i / roofSegs;
    const z = lerp(gs.zRoofFront, gs.zRoofRear, t);
    const xRail = lerp(gs.xRoofFront, gs.xRoofRear, t);
    const archZ = Math.sin(t * Math.PI) * crown * 0.65;
    const yRail = gs.yRoof + archZ;
    roofPts.push([
      { x: xRail, y: yRail, z },
      { x: xRail * 0.56, y: yRail + crown * 0.78, z },
      { x: 0, y: yRail + crown, z },
    ]);
  }

  for (let i = 0; i < roofSegs; i++) {
    const s0 = roofPts[i];
    const s1 = roofPts[i + 1];
    for (let j = 0; j < 2; j++) {
      addThickQuad(paintHalf, s0[j], s1[j], s1[j + 1], s0[j + 1], { x: 0.15, y: 1, z: 0 });
    }
  }

  // Slight front & rear roof headers so pillars + glass join cleanly with thickness
  const headerThickness = 0.045;
  for (let j = 0; j < 2; j++) {
    const a = roofPts[0][j];
    const b = roofPts[0][j + 1];
    const aLow: Vec3 = { x: a.x, y: a.y - headerThickness, z: a.z + 0.03 };
    const bLow: Vec3 = { x: b.x, y: b.y - headerThickness, z: b.z + 0.03 };
    addThickQuad(paintHalf, aLow, bLow, b, a, { x: 0, y: 0.35, z: 1 });

    const ra = roofPts[roofSegs][j];
    const rb = roofPts[roofSegs][j + 1];
    const raLow: Vec3 = { x: ra.x, y: ra.y - headerThickness, z: ra.z - 0.025 };
    const rbLow: Vec3 = { x: rb.x, y: rb.y - headerThickness, z: rb.z - 0.025 };
    addThickQuad(paintHalf, raLow, rbLow, rb, ra, { x: 0, y: 0.35, z: -1 });
  }

  // Helper to interpolate along beltline & roof edge
  const sampleBelt = (t: number): Vec3 => {
    const z = lerp(gs.zFrontBase, gs.zRearBase, t);
    return { x: env.halfWidthAt(z) * 0.94, y: env.beltHeightAt(z) - 0.015, z };
  };
  const sampleRoof = (t: number): Vec3 => {
    const z = lerp(gs.zRoofFront, gs.zRoofRear, t);
    const x = lerp(gs.xRoofFront, gs.xRoofRear, t);
    const y = gs.yRoof + Math.sin(t * Math.PI) * crown * 0.65;
    return { x, y, z };
  };

  // --- Front Windshield (recessed slightly inside A-pillars) ---
  const wsEdgeB: Vec3 = { x: gs.xBaseFront * 0.92, y: gs.yBaseFront, z: gs.zFrontBase };
  const wsMidB: Vec3 = { x: gs.xBaseFront * 0.48, y: gs.yBaseFront + 0.012, z: gs.zFrontBase + 0.045 };
  const wsCenterB: Vec3 = { x: 0, y: gs.yBaseFront + 0.018, z: gs.zFrontBase + 0.06 };

  const wsEdgeR: Vec3 = { x: gs.xRoofFront * 0.93, y: gs.yRoof - 0.028, z: gs.zRoofFront + 0.02 };
  const wsMidR: Vec3 = { x: gs.xRoofFront * 0.52, y: gs.yRoof + crown * 0.68 - 0.025, z: gs.zRoofFront + 0.042 };
  const wsCenterR: Vec3 = { x: 0, y: gs.yRoof + crown * 0.92 - 0.025, z: gs.zRoofFront + 0.05 };

  addThickQuad(glassHalf, wsEdgeB, wsMidB, wsMidR, wsEdgeR, { x: 0.1, y: 0.6, z: 1 });
  addThickQuad(glassHalf, wsMidB, wsCenterB, wsCenterR, wsMidR, { x: 0, y: 0.6, z: 1 });

  // Solid painted A-pillar framing windshield outer edge
  const aBaseF = sampleBelt(0);
  const aBaseR = sampleBelt(0.068);
  const aRoofF = sampleRoof(0);
  const aRoofR = sampleRoof(0.085);
  addPillarStrip(paintHalf, aBaseF, aBaseR, aRoofF, aRoofR);

  // --- Rear Glass (or solid painted cab back wall for Cargo Van / Box Truck / Semi) ---
  const rgEdgeB: Vec3 = { x: gs.xBaseRear * 0.91, y: gs.yBaseRear, z: gs.zRearBase };
  const rgCenterB: Vec3 = { x: 0, y: gs.yBaseRear + 0.012, z: gs.zRearBase - (isCabOnly ? 0 : 0.03) };
  const rgEdgeR: Vec3 = { x: gs.xRoofRear * 0.92, y: gs.yRoof - 0.028, z: gs.zRoofRear - 0.018 };
  const rgCenterR: Vec3 = { x: 0, y: gs.yRoof + crown * 0.85 - 0.025, z: gs.zRoofRear - (isCabOnly ? 0.018 : 0.035) };

  if (bp.archetype === 'Cargo_Van_HighRoof') {
    // Solid steel van rear wall
    addThickQuad(paintHalf, rgEdgeB, rgCenterB, rgCenterR, rgEdgeR, { x: 0, y: 0.25, z: -1 });
  } else if (isCabOnly || bp.boxTopology === 'cab-bed') {
    // Solid painted rear cab bulkhead + inset smaller rectangular rear cab window!
    const bulkL: Vec3 = { x: gs.xBaseRear, y: gs.yBaseRear, z: gs.zRearBase };
    const bulkR: Vec3 = { x: 0, y: gs.yBaseRear, z: gs.zRearBase };
    const bulkTL: Vec3 = { x: gs.xRoofRear, y: gs.yRoof, z: gs.zRoofRear };
    const bulkTR: Vec3 = { x: 0, y: gs.yRoof, z: gs.zRoofRear };
    addThickQuad(paintHalf, bulkL, bulkR, bulkTR, bulkTL, { x: 0, y: 0.1, z: -1 });

    // Framed rear day-cab / pickup back window slightly proud of bulkhead
    const winW = gs.xRoofRear * 0.62;
    const winY0 = lerp(gs.yBaseRear, gs.yRoof, 0.28);
    const winY1 = lerp(gs.yBaseRear, gs.yRoof, 0.78);
    const winZ0 = lerp(gs.zRearBase, gs.zRoofRear, 0.28) - 0.012;
    const winZ1 = lerp(gs.zRearBase, gs.zRoofRear, 0.78) - 0.012;
    addThickQuad(
      glassHalf,
      { x: winW, y: winY0, z: winZ0 },
      { x: 0, y: winY0, z: winZ0 },
      { x: 0, y: winY1, z: winZ1 },
      { x: winW, y: winY1, z: winZ1 },
      { x: 0, y: 0.1, z: -1 },
    );
    addThickQuad(
      trimHalf,
      { x: winW + 0.03, y: winY0 - 0.025, z: winZ0 + 0.004 },
      { x: 0, y: winY0 - 0.025, z: winZ0 + 0.004 },
      { x: 0, y: winY1 + 0.025, z: winZ1 + 0.004 },
      { x: winW + 0.03, y: winY1 + 0.025, z: winZ1 + 0.004 },
      { x: 0, y: 0.1, z: -1 },
    );
  } else {
    // Rear window glass + C/D pillar surround
    addThickQuad(glassHalf, rgEdgeB, rgCenterB, rgCenterR, rgEdgeR, { x: 0, y: 0.5, z: -1 });
  }

  // --- Side Glass + B / C / D Pillars ---
  const sideSpan = Math.max(0.5, gs.zFrontBase - gs.zRearBase);
  const sideWindowSegs = bp.archetype === 'Transit_Bus_40ft' ? 6 : isVanOrBus ? 3 : 2;

  for (let i = 0; i < sideWindowSegs; i++) {
    const t0 = lerp(0.055, 0.91, i / sideWindowSegs);
    const t1 = lerp(0.055, 0.91, (i + 1) / sideWindowSegs);
    const b0 = sampleBelt(t0);
    const b1 = sampleBelt(t1);
    const r0 = sampleRoof(t0);
    const r1 = sampleRoof(t1);

    // Slightly inset glass from outer painted pillars
    const inset = 0.018;
    const gB0: Vec3 = { x: b0.x - inset, y: b0.y + 0.012, z: b0.z };
    const gB1: Vec3 = { x: b1.x - inset, y: b1.y + 0.012, z: b1.z };
    const gR0: Vec3 = { x: r0.x - inset, y: r0.y - 0.028, z: r0.z };
    const gR1: Vec3 = { x: r1.x - inset, y: r1.y - 0.028, z: r1.z };

    // Cargo van uses solid painted cargo side walls behind front cab doors!
    if (bp.archetype === 'Cargo_Van_HighRoof' && i >= 1) {
      addThickQuad(paintHalf, b0, b1, r1, r0, { x: 1, y: 0.15, z: 0 });
    } else {
      addThickQuad(glassHalf, gB0, gB1, gR1, gR0, { x: 1, y: 0.15, z: 0 });
    }

    // Black window lower beltline weatherstrip trim
    const tr0: Vec3 = { x: b0.x - 0.005, y: b0.y, z: b0.z };
    const tr1: Vec3 = { x: b1.x - 0.005, y: b1.y, z: b1.z };
    const trTop0: Vec3 = { x: b0.x - 0.006, y: b0.y + 0.025, z: b0.z };
    const trTop1: Vec3 = { x: b1.x - 0.006, y: b1.y + 0.025, z: b1.z };
    addThickQuad(trimHalf, tr0, tr1, trTop1, trTop0, { x: 1, y: 0.1, z: 0 });

    // Intermediate B / C / mullions
    if (i < sideWindowSegs - 1) {
      const pillarWidth = bp.archetype === 'Transit_Bus_40ft' ? 0.018 : 0.042;
      const dt = pillarWidth / sideSpan;
      const pbF = sampleBelt(t1 - dt * 0.5);
      const pbR = sampleBelt(t1 + dt * 0.5);
      const prF = sampleRoof(t1 - dt * 0.5);
      const prR = sampleRoof(t1 + dt * 0.5);
      const pillarTarget = bp.archetype === 'Cargo_Van_HighRoof' ? paintHalf : trimHalf;
      addPillarStrip(pillarTarget, pbF, pbR, prF, prR);
    }
  }

  // Painted rear C / D pillar solidly anchoring roof down to beltline
  const cBaseF = sampleBelt(bp.boxTopology === '3-box' ? 0.875 : 0.905);
  const cBaseR = sampleBelt(1.0);
  const cRoofF = sampleRoof(bp.boxTopology === '3-box' ? 0.86 : 0.895);
  const cRoofR = sampleRoof(1.0);
  addPillarStrip(paintHalf, cBaseF, cBaseR, cRoofF, cRoofR);

  // Subtle painted upper window rail strip along top of side glass
  const railB0 = sampleRoof(0);
  const railB1 = sampleRoof(1);
  addThickQuad(
    paintHalf,
    { x: railB0.x, y: railB0.y - 0.045, z: railB0.z },
    { x: railB1.x, y: railB1.y - 0.045, z: railB1.z },
    railB1,
    railB0,
    { x: 1, y: 0.2, z: 0 },
  );

  // --- Recessed Dark Interior Silhouette Cavity (prevents see-through windows!) ---
  const inS = 0.095;
  const iFB: Vec3 = { x: gs.xBaseFront - inS, y: gs.yBaseFront - 0.06, z: gs.zFrontBase - 0.08 };
  const iRB: Vec3 = { x: gs.xBaseRear - inS, y: gs.yBaseRear - 0.06, z: gs.zRearBase + 0.08 };
  const iFR: Vec3 = { x: gs.xRoofFront - inS, y: gs.yRoof - 0.08, z: gs.zRoofFront - 0.04 };
  const iRR: Vec3 = { x: gs.xRoofRear - inS, y: gs.yRoof - 0.08, z: gs.zRoofRear + 0.04 };

  // Interior floor + side wall + front dash + rear bulkhead
  const iFBc: Vec3 = { x: 0, y: iFB.y, z: iFB.z };
  const iRBc: Vec3 = { x: 0, y: iRB.y, z: iRB.z };
  const iFRc: Vec3 = { x: 0, y: iFR.y, z: iFR.z };
  const iRRc: Vec3 = { x: 0, y: iRR.y, z: iRR.z };

  // Side interior wall facing outward to back the glass
  addThickQuad(interiorHalf, iFB, iRB, iRR, iFR, { x: 1, y: 0, z: 0 });
  // Front dash slope backing windshield
  addThickQuad(interiorHalf, iFB, iFBc, iFRc, iFR, { x: 0, y: 0.5, z: 1 });
  // Rear interior bulkhead backing rear window
  addThickQuad(interiorHalf, iRB, iRBc, iRRc, iRR, { x: 0, y: 0.5, z: -1 });
  // Interior roof liner
  addThickQuad(interiorHalf, iFR, iRR, iRRc, iFRc, { x: 0, y: 1, z: 0 });

  // Mirror across X = 0
  const paintFull = new RawMeshBuilder();
  paintFull.append(paintHalf);
  paintFull.addMirroredCopyFrom(paintHalf);

  const trimFull = new RawMeshBuilder();
  trimFull.append(trimHalf);
  trimFull.addMirroredCopyFrom(trimHalf);

  const glassFull = new RawMeshBuilder();
  glassFull.append(glassHalf);
  glassFull.addMirroredCopyFrom(glassHalf);

  const interiorFull = new RawMeshBuilder();
  interiorFull.append(interiorHalf);
  interiorFull.addMirroredCopyFrom(interiorHalf);

  group.add(createPartMesh('Greenhouse_RoofAndPillars', paintFull.toGeometry(36), materials.Paint));
  if (trimFull.triangleCount > 0) {
    group.add(createPartMesh('Greenhouse_Trim', trimFull.toGeometry(32), materials.TrimBlack));
  }
  group.add(createPartMesh('Greenhouse_InteriorCavity', interiorFull.toGeometry(42), materials.InteriorDark, false, false));
  group.add(createPartMesh('Greenhouse_Glass', glassFull.toGeometry(42), materials.Glass, false, true));

  return group;
}
