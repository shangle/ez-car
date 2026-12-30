import * as THREE from 'three';
import type { CarBlueprint, LodConfig } from '../blueprint';
import type { MaterialLibrary } from '../materials';
import { buildRoundedBox, createPartMesh } from '../mesh-builder';
import type { BodyEnvelope } from './envelope';

/**
 * Builds foundational commercial/utility upfits for M1:
 * - Pickup_CrewCab_ShortBed: recessed matte bedliner cavity behind cab
 * - Box_Truck_Class4: separate cargo box + wind fairing + rub trim + rear step bumper
 * - Semi_Tractor_DayCab: deck plate, fifth-wheel saddle, dual fuel tanks, vertical exhaust stacks, cab fairing, tandem fenders
 * - Transit_Bus_40ft: low-profile rooftop HVAC pod
 */
export function buildUpfits(
  bp: CarBlueprint,
  _lod: LodConfig,
  materials: MaterialLibrary,
  env: BodyEnvelope,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Upfits';

  const { zRearBumper, zCabinEnd } = env.layout;

  if (bp.body.rearStyle === 'pickup-bed') {
    const bedLen = Math.max(0.8, zCabinEnd - zRearBumper - 0.14);
    const bedZ = (zCabinEnd + zRearBumper) * 0.5;
    const bedW = bp.chassis.width * 0.84;
    const railY = env.beltHeightAt(bedZ) + 0.025;
    const floorY = Math.max(bp.chassis.axles[1].wheelRadius + 0.2, railY - 0.42);

    // Matte dark bedliner floor cap nested cleanly inside painted bedsides
    const linerFloor = buildRoundedBox(bedW * 0.9, 0.05, bedLen, 0.01, {
      x: 0,
      y: floorY,
      z: bedZ,
    });
    group.add(createPartMesh('Pickup_BedFloor', linerFloor, materials.Cladding));

    // Top bedrail caps
    for (const side of [-1, 1]) {
      const cap = buildRoundedBox(0.085, 0.032, bedLen + 0.04, 0.008, {
        x: side * (bp.chassis.width * 0.5 - 0.07),
        y: railY,
        z: bedZ,
      });
      group.add(createPartMesh(`Pickup_BedRail_${side > 0 ? 'L' : 'R'}`, cap, materials.Cladding));
    }

    // Rear tailgate top cap
    const tailCap = buildRoundedBox(bp.chassis.width * 0.92, 0.035, 0.09, 0.008, {
      x: 0,
      y: env.beltHeightAt(zRearBumper) + 0.025,
      z: zRearBumper + 0.06,
    });
    group.add(createPartMesh('Pickup_TailgateCap', tailCap, materials.Cladding));
  }

  if (bp.body.rearStyle === 'cargo-box') {
    const gap = bp.upfit?.cabToBoxGap ?? 0.14;
    const boxFrontZ = zCabinEnd - gap;
    const boxRearZ = zRearBumper;
    const boxLen = Math.max(2.0, boxFrontZ - boxRearZ);
    const boxZ = (boxFrontZ + boxRearZ) * 0.5;
    const boxW = bp.upfit?.cargoBoxWidth ?? bp.chassis.width + 0.1;
    const boxTopY = bp.upfit?.cargoBoxHeight ?? 3.35;
    const boxBottomY = Math.max(bp.chassis.axles[1].wheelRadius * 2 + 0.14, 0.98);
    const boxH = Math.max(1.4, boxTopY - boxBottomY);
    const boxMidY = boxBottomY + boxH * 0.5;

    const boxGeo = buildRoundedBox(boxW, boxH, boxLen, 0.03, {
      x: 0,
      y: boxMidY,
      z: boxZ,
    });
    group.add(createPartMesh('CargoBox_Shell', boxGeo, materials.PaintSecondary));

    // Aluminum vertical corner rails
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = buildRoundedBox(0.055, boxH + 0.01, 0.055, 0.01, {
          x: sx * (boxW * 0.5 - 0.02),
          y: boxMidY,
          z: boxZ + sz * (boxLen * 0.5 - 0.02),
        });
        group.add(createPartMesh(`CargoBox_Corner_${sx}_${sz}`, corner, materials.Chrome));
      }
    }

    // Rear roll-up door seam panel inset on back of box
    const doorGeo = buildRoundedBox(boxW * 0.84, boxH * 0.86, 0.04, 0.008, {
      x: 0,
      y: boxMidY - boxH * 0.03,
      z: boxRearZ - 0.005,
    });
    group.add(createPartMesh('CargoBox_RearDoor', doorGeo, materials.TrimBlack));

    // Rear ICC bumper step
    const iccGeo = buildRoundedBox(boxW * 0.92, 0.12, 0.14, 0.015, {
      x: 0,
      y: 0.52,
      z: boxRearZ + 0.08,
    });
    group.add(createPartMesh('CargoBox_RearStep', iccGeo, materials.TrimBlack));

    // Roof wind fairing on top of cab
    if (bp.upfit?.roofFairing) {
      const fLen = 1.05;
      const fH = Math.max(0.35, boxTopY - bp.body.roofHeight);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(fLen, 0);
      shape.lineTo(fLen, fH);
      shape.quadraticCurveTo(fLen * 0.4, fH * 0.72, 0, 0.06);
      shape.closePath();
      const fairingGeo = new THREE.ExtrudeGeometry(shape, { depth: bp.chassis.width * 0.72, bevelEnabled: false });
      fairingGeo.translate(0, 0, -bp.chassis.width * 0.36);
      // Orient shape +X toward -Z (rear of cab)
      fairingGeo.rotateY(Math.PI * 0.5);
      fairingGeo.translate(0, bp.body.roofHeight - 0.02, zCabinEnd + fLen + 0.06);
      fairingGeo.computeVertexNormals();
      group.add(createPartMesh('CargoBox_CabFairing', fairingGeo, materials.Paint));
    }
  }

  if (bp.body.rearStyle === 'tractor-frame') {
    const deckY = 0.96;
    const zDeckFront = zCabinEnd - 0.06;
    const zDeckRear = zRearBumper + 0.25;
    const deckLen = Math.max(1.5, zDeckFront - zDeckRear);

    // Catwalk deck plate behind cab
    const catwalkGeo = buildRoundedBox(0.95, 0.05, 0.9, 0.01, {
      x: 0,
      y: deckY,
      z: zDeckFront - 0.48,
    });
    group.add(createPartMesh('Semi_Catwalk', catwalkGeo, materials.Chrome));

    // Fifth-wheel hitch saddle centered over tandem rear axle midpoint
    const zFifth = env.layout.zRearCenter;
    const saddleGeo = buildRoundedBox(0.86, 0.14, 0.88, 0.035, {
      x: 0,
      y: deckY + 0.12,
      z: zFifth + 0.08,
    });
    group.add(createPartMesh('Semi_FifthWheel', saddleGeo, materials.TrimBlack));

    // Dual cylindrical aluminum side fuel tanks
    const tankRadius = 0.32;
    const tankLen = 1.45;
    const tankZ = zCabinEnd - 0.85;
    for (const side of [-1, 1]) {
      const tankGeo = new THREE.CylinderGeometry(tankRadius, tankRadius, tankLen, 20);
      tankGeo.rotateX(Math.PI * 0.5);
      tankGeo.translate(side * (bp.chassis.width * 0.5 - tankRadius - 0.08), 0.72, tankZ);
      group.add(createPartMesh(`Semi_FuelTank_${side > 0 ? 'L' : 'R'}`, tankGeo, materials.Chrome));
    }

    // Twin vertical chrome exhaust stacks behind day cab
    const stackH = Math.max(2.1, bp.body.roofHeight + 0.35 - 0.85);
    for (const side of [-1, 1]) {
      const stackGeo = new THREE.CylinderGeometry(0.065, 0.065, stackH, 16);
      stackGeo.translate(side * (bp.chassis.width * 0.5 - 0.18), 0.85 + stackH * 0.5, zCabinEnd - 0.14);
      group.add(createPartMesh(`Semi_ExhaustStack_${side > 0 ? 'L' : 'R'}`, stackGeo, materials.Chrome));
    }

    // Rear tandem quarter fenders & mudflaps
    const rearAxle = bp.chassis.axles[bp.chassis.axles.length - 1];
    const flapZ = rearAxle.z - rearAxle.wheelRadius - 0.14;
    for (const side of [-1, 1]) {
      const flapGeo = buildRoundedBox(rearAxle.wheelWidth * 2.15, 0.55, 0.025, 0.005, {
        x: side * (rearAxle.track * 0.5),
        y: 0.42,
        z: flapZ,
      });
      group.add(createPartMesh(`Semi_Mudflap_${side > 0 ? 'L' : 'R'}`, flapGeo, materials.Cladding));

      const qFenderGeo = buildRoundedBox(rearAxle.wheelWidth * 2.15, 0.05, deckLen * 0.52, 0.015, {
        x: side * (rearAxle.track * 0.5),
        y: rearAxle.wheelRadius * 2 + 0.08,
        z: zFifth,
      });
      group.add(createPartMesh(`Semi_TandemFender_${side > 0 ? 'L' : 'R'}`, qFenderGeo, materials.Cladding));
    }

    // Optional aerodynamic cab roof deflector fairing (sloped ramp profile)
    if (bp.upfit?.roofFairing) {
      const fLen = 1.1;
      const fH = 0.62;
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(fLen, 0);
      shape.lineTo(fLen, fH);
      shape.quadraticCurveTo(fLen * 0.42, fH * 0.72, 0, 0.05);
      shape.closePath();
      const fairingGeo = new THREE.ExtrudeGeometry(shape, { depth: bp.chassis.width * 0.78, bevelEnabled: false });
      fairingGeo.translate(0, 0, -bp.chassis.width * 0.39);
      fairingGeo.rotateY(Math.PI * 0.5);
      fairingGeo.translate(0, bp.body.roofHeight - 0.02, zCabinEnd + fLen + 0.06);
      fairingGeo.computeVertexNormals();
      group.add(createPartMesh('Semi_RoofFairing', fairingGeo, materials.Paint));
    }
  }

  if (bp.archetype === 'Transit_Bus_40ft') {
    // Low-profile rooftop HVAC + battery pack pod
    const podLen = 4.6;
    const podGeo = buildRoundedBox(bp.chassis.width * 0.72, 0.28, podLen, 0.08, {
      x: 0,
      y: bp.body.roofHeight + 0.15,
      z: 0.4,
    });
    group.add(createPartMesh('Bus_RoofHVAC', podGeo, materials.PaintSecondary));
  }

  return group;
}
