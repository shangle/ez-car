import * as THREE from 'three';
import {
  DEFAULT_LODS,
  type CarBlueprint,
  type LodConfig,
} from './blueprint';
import { buildBody } from './builders/body';
import { buildChassis } from './builders/chassis';
import { createBodyEnvelope } from './builders/envelope';
import { buildFascia } from './builders/fascia';
import { buildGreenhouse } from './builders/greenhouse';
import { buildUpfits } from './builders/upfits';
import { buildWheelGroups } from './builders/wheels';
import { createMaterialLibrary, disposeMaterialLibrary, type MaterialLibrary } from './materials';

export interface GenerateCarResult {
  group: THREE.Group;
  materials: MaterialLibrary;
  dispose: () => void;
}

/**
 * Stage 2 pure orchestration entry point:
 * Maps a resolved CarBlueprint + LodConfig -> standardized GLB-ready THREE.Group.
 * ZERO RNG calls, ZERO DOM/network calls.
 */
export function generateCar(
  blueprint: CarBlueprint,
  lodOverride?: Partial<LodConfig>,
): THREE.Group {
  return generateCarWithResources(blueprint, lodOverride).group;
}

/**
 * Same pure builder as `generateCar`, also returning material references and a `dispose()` helper.
 */
export function generateCarWithResources(
  blueprint: CarBlueprint,
  lodOverride?: Partial<LodConfig>,
): GenerateCarResult {
  const lodBase = DEFAULT_LODS[lodOverride?.level ?? 0];
  const lod: LodConfig = {
    ...lodBase,
    ...lodOverride,
  };

  const materials = createMaterialLibrary(blueprint);
  const env = createBodyEnvelope(blueprint);

  const root = new THREE.Group();
  root.name = `Car_${blueprint.archetype}_${blueprint.seed}`;

  // Chassis group holds everything above the wheel axles; receives positive rakeDeg nose-down rotation around +X
  const chassis = new THREE.Group();
  chassis.name = 'Chassis';
  chassis.rotation.x = THREE.MathUtils.degToRad(blueprint.chassis.rakeDeg);

  chassis.add(buildChassis(blueprint, lod, materials, env));
  chassis.add(buildBody(blueprint, lod, materials, env));
  chassis.add(buildGreenhouse(blueprint, lod, materials, env));
  chassis.add(buildFascia(blueprint, lod, materials, env));
  chassis.add(buildUpfits(blueprint, lod, materials, env));

  root.add(chassis);

  // Wheels sit directly under Root with exact axle-center origins so tires always rest on y = 0
  const wheels = buildWheelGroups(blueprint, lod, materials);
  for (const w of wheels) {
    root.add(w);
  }

  root.updateMatrixWorld(true);

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    disposeMaterialLibrary(materials);
  };

  return { group: root, materials, dispose };
}

/** Counts total triangles inside a generated THREE.Group. */
export function countTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry;
      if (geo.index) {
        tris += geo.index.count / 3;
      } else {
        const pos = geo.getAttribute('position');
        if (pos) tris += pos.count / 3;
      }
    }
  });
  return Math.round(tris);
}
