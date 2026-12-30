import * as THREE from 'three';
import type { CarBlueprint, LodConfig } from '../blueprint';
import type { MaterialLibrary } from '../materials';
import { buildRoundedBox, createPartMesh } from '../mesh-builder';
import type { BodyEnvelope } from './envelope';

/**
 * Clean M1 fascia cues (expanded with multi-element projector lamps, grille inserts, mirrors,
 * handles, spoilers & exhausts in M3):
 * - Front grille housing + subtle chrome surround
 * - Left/right headlamps + bright DRL strip + clear outer lens
 * - Rear taillights or lightbar + license plate + lower valances
 */
export function buildFascia(
  bp: CarBlueprint,
  _lod: LodConfig,
  materials: MaterialLibrary,
  env: BodyEnvelope,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Fascia';

  const { zFrontBumper, zRearBumper } = env.layout;
  const frontW = env.halfWidthAt(zFrontBumper) * 2;
  const frontBelt = env.beltHeightAt(zFrontBumper);
  const frontSill = env.sillHeightAt(zFrontBumper);
  const frontH = Math.max(0.28, frontBelt - frontSill);

  // --- Front Grille ---
  const isHeavy = bp.fascia.grilleStyle === 'commercial-heavy';
  const grilleW = Math.min(frontW * (isHeavy ? 0.56 : 0.48), isHeavy ? 1.35 : 0.98);
  const grilleH = frontH * (isHeavy ? 0.62 : 0.4);
  const grilleY = frontSill + frontH * (isHeavy ? 0.56 : 0.48);

  const grilleGeo = buildRoundedBox(grilleW, grilleH, 0.055, 0.014, {
    x: 0,
    y: grilleY,
    z: zFrontBumper - 0.012,
  });
  group.add(createPartMesh('Fascia_Grille', grilleGeo, materials.TrimBlack));

  // Subtle chrome grille surround frame bar (top/bottom trim)
  const trimTop = buildRoundedBox(grilleW + 0.03, 0.024, 0.062, 0.005, {
    x: 0,
    y: grilleY + grilleH * 0.5,
    z: zFrontBumper - 0.008,
  });
  group.add(createPartMesh('Fascia_GrilleTrimTop', trimTop, materials.Chrome));

  // Lower front splitter / bumper intake valance
  const lowerValanceGeo = buildRoundedBox(frontW * 0.84, Math.min(0.14, frontH * 0.22), 0.08, 0.015, {
    x: 0,
    y: frontSill + 0.06,
    z: zFrontBumper - 0.03,
  });
  group.add(createPartMesh('Fascia_FrontValance', lowerValanceGeo, bp.boxTopology === 'tractor' ? materials.Chrome : materials.Cladding));

  // --- Left & Right Headlamps ---
  const hlW = Math.min(frontW * 0.2, bp.fascia.headlightStyle === 'round' ? 0.2 : 0.34);
  const hlH = bp.fascia.headlightStyle === 'slim-led' ? 0.075 : bp.fascia.headlightStyle === 'round' ? 0.2 : 0.14;
  const hlX = frontW * 0.5 - hlW * 0.5 - 0.08;
  const hlY = frontBelt - Math.min(0.14, frontH * 0.26);

  for (const side of [-1, 1]) {
    const x = side * hlX;
    const housing = buildRoundedBox(hlW, hlH, 0.065, 0.015, {
      x,
      y: hlY,
      z: zFrontBumper - 0.032,
    });
    group.add(createPartMesh(`Headlamp_Housing_${side > 0 ? 'L' : 'R'}`, housing, materials.TrimBlack));

    const drl = buildRoundedBox(hlW * 0.82, Math.max(0.024, hlH * 0.32), 0.04, 0.008, {
      x,
      y: hlY + hlH * 0.12,
      z: zFrontBumper - 0.012,
    });
    group.add(createPartMesh(`Headlamp_DRL_${side > 0 ? 'L' : 'R'}`, drl, materials.HeadlightDRL));

    const lens = buildRoundedBox(hlW * 0.96, hlH * 0.92, 0.022, 0.008, {
      x,
      y: hlY,
      z: zFrontBumper + 0.002,
    });
    group.add(createPartMesh(`Headlamp_Lens_${side > 0 ? 'L' : 'R'}`, lens, materials.HeadlightGlass, false, false));
  }

  // Front license plate (optional neutral blank)
  const fPlate = buildRoundedBox(0.32, 0.14, 0.018, 0.004, {
    x: 0,
    y: frontSill + Math.max(0.18, frontH * 0.24),
    z: zFrontBumper + 0.008,
  });
  group.add(createPartMesh('Fascia_FrontPlate', fPlate, materials.LicensePlate));

  // --- Rear Taillights / Bumper (skip passenger-style rear lights on cab-only trucks; place on frame tail) ---
  const isCabOnly = bp.boxTopology === 'cab-box' || bp.boxTopology === 'tractor';
  if (!isCabOnly) {
    const rearW = env.halfWidthAt(zRearBumper) * 2;
    const rearBelt = env.beltHeightAt(zRearBumper);
    const rearSill = env.sillHeightAt(zRearBumper);
    const rearH = Math.max(0.3, rearBelt - rearSill);
    const tlY = rearBelt - Math.min(0.16, rearH * 0.26);

    if (bp.fascia.taillightStyle === 'lightbar') {
      const barGeo = buildRoundedBox(rearW * 0.84, 0.072, 0.045, 0.012, {
        x: 0,
        y: tlY,
        z: zRearBumper + 0.005,
      });
      group.add(createPartMesh('Taillamp_Lightbar', barGeo, materials.TaillightRed));
    } else {
      const tlW = bp.fascia.taillightStyle === 'vertical-pillar' ? 0.095 : Math.min(rearW * 0.22, 0.36);
      const tlH = bp.fascia.taillightStyle === 'vertical-pillar' ? Math.min(0.38, rearH * 0.52) : 0.095;
      const tlX = rearW * 0.5 - tlW * 0.5 - 0.07;
      for (const side of [-1, 1]) {
        const tlGeo = buildRoundedBox(tlW, tlH, 0.045, 0.01, {
          x: side * tlX,
          y: tlY,
          z: zRearBumper + 0.005,
        });
        group.add(createPartMesh(`Taillamp_${side > 0 ? 'L' : 'R'}`, tlGeo, materials.TaillightRed));
      }
    }

    // Rear bumper diffuser valance
    const rearValance = buildRoundedBox(rearW * 0.88, Math.min(0.16, rearH * 0.24), 0.09, 0.018, {
      x: 0,
      y: rearSill + 0.08,
      z: zRearBumper + 0.03,
    });
    group.add(createPartMesh('Fascia_RearValance', rearValance, materials.Cladding));

    // Rear license plate
    const rPlate = buildRoundedBox(0.34, 0.15, 0.018, 0.004, {
      x: 0,
      y: rearSill + rearH * 0.44,
      z: zRearBumper - 0.006,
    });
    group.add(createPartMesh('Fascia_RearPlate', rPlate, materials.LicensePlate));
  } else {
    // Commercial rear taillight pods at end of frame rails
    const tailY = bp.boxTopology === 'tractor' ? 0.72 : 0.54;
    for (const side of [-1, 1]) {
      const tlGeo = buildRoundedBox(0.24, 0.095, 0.045, 0.01, {
        x: side * 0.68,
        y: tailY,
        z: zRearBumper + 0.02,
      });
      group.add(createPartMesh(`Taillamp_Comm_${side > 0 ? 'L' : 'R'}`, tlGeo, materials.TaillightRed));
    }
  }

  return group;
}
