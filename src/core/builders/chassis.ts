import * as THREE from 'three';
import type { CarBlueprint, LodConfig } from '../blueprint';
import type { MaterialLibrary } from '../materials';
import { buildRoundedBox, createPartMesh } from '../mesh-builder';
import type { BodyEnvelope } from './envelope';

/**
 * Builds the underbody floorpan (unibody) or twin steel frame rails + rear axle tubes (body-on-frame).
 * Pure function — zero RNG.
 */
export function buildChassis(
  bp: CarBlueprint,
  _lod: LodConfig,
  materials: MaterialLibrary,
  env: BodyEnvelope,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Chassis_Underbody';

  const { zFrontBumper, zRearBumper } = env.layout;
  const totalLen = zFrontBumper - zRearBumper;
  const midZ = (zFrontBumper + zRearBumper) * 0.5;
  const floorY = bp.chassis.groundClearance + 0.04;

  if (bp.chassis.architecture === 'unibody') {
    // Clean recessed underbody floorpan narrower than track inside wheel wells
    const panWidth = Math.max(0.7, bp.chassis.width * 0.62);
    const panGeo = buildRoundedBox(panWidth, 0.08, Math.max(0.6, totalLen - 0.36), 0.02, {
      x: 0,
      y: floorY,
      z: midZ,
    });
    group.add(createPartMesh('Underbody_Floorpan', panGeo, materials.TrimBlack));

    // Central rocker floor span between front & rear axles
    const axles = bp.chassis.axles;
    const zMinAxle = axles[axles.length - 1].z + axles[axles.length - 1].wheelRadius + bp.body.archClearance + 0.03;
    const zMaxAxle = axles[0].z - axles[0].wheelRadius - bp.body.archClearance - 0.03;
    if (zMaxAxle - zMinAxle > 0.35) {
      const midSpanGeo = buildRoundedBox(
        bp.chassis.width * 0.88,
        0.075,
        zMaxAxle - zMinAxle,
        0.015,
        { x: 0, y: floorY, z: (zMinAxle + zMaxAxle) * 0.5 },
      );
      group.add(createPartMesh('Underbody_MidFloor', midSpanGeo, materials.TrimBlack));
    }
  } else {
    // Body-on-frame twin steel longitudinal C-channel rails
    const railSpacing = Math.min(0.92, bp.chassis.width * 0.42);
    const railHeight = bp.boxTopology === 'tractor' ? 0.24 : bp.boxTopology === 'cab-box' ? 0.19 : 0.14;
    const railWidth = bp.boxTopology === 'tractor' ? 0.095 : 0.08;
    const railLen = Math.max(1.0, totalLen - 0.28);
    const railY = Math.max(bp.chassis.axles[0].wheelRadius + 0.04, bp.chassis.groundClearance + railHeight * 0.85);

    const effectiveRailY = bp.boxTopology === 'tractor' ? 0.82 : bp.boxTopology === 'cab-box' ? 0.76 : floorY + 0.12;
    const yRail = Math.min(railY, effectiveRailY);

    for (const side of [-1, 1]) {
      const railGeo = buildRoundedBox(railWidth, railHeight, railLen, 0.012, {
        x: side * (railSpacing * 0.5),
        y: yRail,
        z: midZ,
      });
      group.add(createPartMesh(`FrameRail_${side > 0 ? 'L' : 'R'}`, railGeo, materials.TrimBlack));
    }

    // Structural crossmembers
    const xmCount = Math.max(3, Math.round(railLen / 1.4));
    for (let i = 0; i < xmCount; i++) {
      const t = i / (xmCount - 1);
      const z = zRearBumper + 0.3 + t * (railLen - 0.4);
      const xmGeo = buildRoundedBox(railSpacing, railHeight * 0.78, 0.11, 0.008, {
        x: 0,
        y: yRail,
        z,
      });
      group.add(createPartMesh(`FrameCrossmember_${i}`, xmGeo, materials.TrimBlack));
    }

    // Cab floorpan shield under front seats
    const cabSpanZ = env.layout.zFrontBumper - env.layout.zCabinEnd;
    if (cabSpanZ > 0.5) {
      const shieldGeo = buildRoundedBox(
        bp.chassis.width * 0.58,
        0.09,
        Math.max(0.4, cabSpanZ - 0.35),
        0.015,
        {
          x: 0,
          y: bp.chassis.groundClearance + 0.08,
          z: (env.layout.zFrontBumper + env.layout.zCabinEnd) * 0.5,
        },
      );
      group.add(createPartMesh('Frame_CabFloor', shieldGeo, materials.TrimBlack));
    }
  }

  // Solid axle tubes + differential housings on body-on-frame / heavy rear axles
  if (bp.chassis.architecture === 'body-on-frame' || bp.boxTopology === 'cab-box' || bp.boxTopology === 'tractor') {
    for (let i = 0; i < bp.chassis.axles.length; i++) {
      const a = bp.chassis.axles[i];
      if (i === 0 && bp.boxTopology !== 'tractor') continue;
      const tubeGeo = new THREE.CylinderGeometry(0.055, 0.055, a.track * 0.88, 12);
      tubeGeo.rotateZ(Math.PI * 0.5);
      tubeGeo.translate(0, a.wheelRadius, a.z);
      group.add(createPartMesh(`AxleTube_${i}`, tubeGeo, materials.TrimBlack));

      if (i >= 1) {
        const diffGeo = new THREE.SphereGeometry(0.14, 14, 10);
        diffGeo.translate(0, a.wheelRadius, a.z);
        group.add(createPartMesh(`Differential_${i}`, diffGeo, materials.TrimBlack));
      }
    }
  }

  return group;
}
