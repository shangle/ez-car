import * as THREE from 'three';
import type { AxleSpec, CarBlueprint, LodConfig } from '../blueprint';
import type { MaterialLibrary } from '../materials';
import {
  buildLatheX,
  buildRoundedBox,
  createPartMesh,
  type LathePointX,
} from '../mesh-builder';

/**
 * Builds a single tire + rim + spokes + center hub + brake disc/caliper assembly
 * centered at local origin (0, 0, 0) with outward face toward +X (left wheel convention).
 * Caller mirrors/rotates by PI around Y for the right (-X) wheel.
 */
function buildSingleWheelAssembly(
  axle: AxleSpec,
  bp: CarBlueprint,
  lod: LodConfig,
  materials: MaterialLibrary,
  isInnerDual = false,
): THREE.Group {
  const wheel = new THREE.Group();
  const rOuter = axle.wheelRadius;
  const halfW = axle.wheelWidth * 0.5;
  const rRim = Math.min(rOuter * 0.72, (bp.wheels.rimDiameterIn * 0.0254) * 0.5);
  const segs = Math.max(14, lod.radialSegments);

  // Lathed tire cross-section profile around X axis
  const bulge = axle.wheelWidth * 0.045;
  const treadInset = axle.wheelWidth * 0.1;
  const shoulderR = rOuter - 0.022;
  const sideMidR = (rOuter + rRim) * 0.52;

  const tireProfile: LathePointX[] = [
    { x: -halfW + treadInset * 0.4, r: rRim - 0.008 },
    { x: -halfW - bulge, r: sideMidR },
    { x: -halfW + treadInset * 0.6, r: shoulderR },
    { x: -halfW + treadInset * 1.4, r: rOuter },
    { x: halfW - treadInset * 1.4, r: rOuter },
    { x: halfW - treadInset * 0.6, r: shoulderR },
    { x: halfW + bulge, r: sideMidR },
    { x: halfW - treadInset * 0.4, r: rRim - 0.008 },
    { x: -halfW + treadInset * 0.4, r: rRim - 0.008 },
  ];

  const tireGeo = buildLatheX(tireProfile, segs, 48);
  wheel.add(createPartMesh('Tire', tireGeo, materials.RubberTire));

  // Lathed alloy/steel rim barrel + stepped outer lip
  const lipOutX = halfW - 0.012;
  const dishX = halfW - (bp.wheels.spokeStyle === 'steel-dish' ? 0.11 : 0.045) - bp.wheels.rimOffset * 0.25;
  const rimProfile: LathePointX[] = [
    { x: -halfW + 0.02, r: rRim - 0.022 },
    { x: -halfW + 0.02, r: rRim },
    { x: lipOutX, r: rRim },
    { x: lipOutX, r: rRim - 0.018 },
    { x: lipOutX - 0.022, r: rRim - 0.026 },
    { x: dishX, r: rRim - 0.032 },
    { x: dishX, r: rRim * 0.24 },
    { x: dishX - 0.025, r: rRim * 0.22 },
    { x: -halfW + 0.02, r: rRim - 0.022 },
  ];
  const rimGeo = buildLatheX(rimProfile, segs, 42);
  wheel.add(createPartMesh('RimBarrel', rimGeo, materials.RimMetal));

  // Spokes (radial wedges on outward face)
  const spokeCount = bp.wheels.spokeCount;
  const spokeLen = Math.max(0.05, rRim - rRim * 0.26);
  const spokeW = bp.wheels.spokeStyle === 'steel-dish' ? 0.042 : Math.max(0.016, (rRim * 0.9) / spokeCount);
  const spokeDepth = 0.024;
  const spokeX = Math.max(dishX + 0.012, lipOutX - 0.032);

  if (bp.wheels.spokeStyle !== 'steel-dish') {
    for (let i = 0; i < spokeCount; i++) {
      const ang = (i / spokeCount) * Math.PI * 2;
      const spokeGeo = buildRoundedBox(spokeDepth, spokeLen, spokeW, 0.004);
      spokeGeo.translate(0, rRim * 0.24 + spokeLen * 0.5, 0);
      spokeGeo.rotateX(ang);
      spokeGeo.translate(spokeX, 0, 0);
      wheel.add(createPartMesh(`Spoke_${i}`, spokeGeo, materials.RimMetal));
    }
  } else {
    // Clean heavy-duty commercial steel wheel lug holes ring visual accent
    for (let i = 0; i < Math.min(10, spokeCount); i++) {
      const ang = (i / Math.min(10, spokeCount)) * Math.PI * 2;
      const boltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.025, 8);
      boltGeo.rotateZ(Math.PI * 0.5);
      boltGeo.translate(dishX + 0.018, Math.cos(ang) * rRim * 0.42, Math.sin(ang) * rRim * 0.42);
      wheel.add(createPartMesh(`Lug_${i}`, boltGeo, materials.Chrome));
    }
  }

  // Center hub cap
  const hubGeo = new THREE.CylinderGeometry(rRim * 0.22, rRim * 0.25, 0.045, 16);
  hubGeo.rotateZ(Math.PI * 0.5);
  hubGeo.translate(spokeX + 0.005, 0, 0);
  wheel.add(createPartMesh('HubCap', hubGeo, materials.Chrome));

  // Skip brake rotors on inner dual tire to save triangles
  if (!isInnerDual) {
    const discGeo = new THREE.CylinderGeometry(rRim * 0.72, rRim * 0.72, 0.024, Math.min(24, segs));
    discGeo.rotateZ(Math.PI * 0.5);
    discGeo.translate(dishX - 0.065, 0, 0);
    wheel.add(createPartMesh('BrakeDisc', discGeo, materials.BrakeDisc));

    const calGeo = buildRoundedBox(0.055, rRim * 0.34, rRim * 0.24, 0.008, {
      x: dishX - 0.058,
      y: rRim * 0.14,
      z: -rRim * 0.5,
    });
    wheel.add(createPartMesh('BrakeCaliper', calGeo, materials.BrakeCaliper));
  }

  return wheel;
}

/**
 * Generates all Wheel_* groups directly under Root with exact axle-center origins:
 *   Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR (+ Wheel_R2L, Wheel_R2R for 3-axle).
 * Tires touch ground plane y = 0 precisely (y = wheelRadius, radius = wheelRadius).
 */
export function buildWheelGroups(
  bp: CarBlueprint,
  lod: LodConfig,
  materials: MaterialLibrary,
): THREE.Group[] {
  const groups: THREE.Group[] = [];
  const names: Array<[string, string]> = [
    ['Wheel_FL', 'Wheel_FR'],
    ['Wheel_RL', 'Wheel_RR'],
    ['Wheel_R2L', 'Wheel_R2R'],
  ];

  for (let i = 0; i < bp.chassis.axles.length; i++) {
    const axle = bp.chassis.axles[i];
    const [leftName, rightName] = names[i] ?? [`Wheel_A${i}L`, `Wheel_A${i}R`];

    for (const side of [1, -1]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.name = side === 1 ? leftName : rightName;
      wheelGroup.position.set(side * (axle.track * 0.5), axle.wheelRadius, axle.z);

      if (axle.dual) {
        // Dual tires straddle the axle track center symmetrically
        const dualGap = axle.wheelWidth * 0.12;
        const offsetX = axle.wheelWidth * 0.5 + dualGap * 0.5;

        const outer = buildSingleWheelAssembly(axle, bp, lod, materials, false);
        outer.position.x = offsetX;
        const inner = buildSingleWheelAssembly(axle, bp, lod, materials, true);
        inner.position.x = -offsetX;
        inner.rotation.y = Math.PI; // inner tire dish faces inward toward hub

        if (side === -1) {
          const rig = new THREE.Group();
          rig.rotation.y = Math.PI;
          rig.add(outer);
          rig.add(inner);
          wheelGroup.add(rig);
        } else {
          wheelGroup.add(outer);
          wheelGroup.add(inner);
        }
      } else {
        const single = buildSingleWheelAssembly(axle, bp, lod, materials, false);
        if (side === -1) {
          single.rotation.y = Math.PI;
        }
        wheelGroup.add(single);
      }

      groups.push(wheelGroup);
    }
  }

  return groups;
}
