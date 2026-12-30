export { SeededRng } from './rng';
export {
  DEFAULT_LODS,
  MATERIAL_SLOTS,
  computeLongitudinalLayout,
  normalizeBlueprint,
  resolveBlueprint,
  validateBlueprint,
  type ArchetypeId,
  type ArchStyle,
  type AxleSpec,
  type BlueprintOverrides,
  type BoxTopology,
  type CarBlueprint,
  type DeepPartial,
  type GrilleInsert,
  type GrilleStyle,
  type HeadlightStyle,
  type LodConfig,
  type LongitudinalLayout,
  type MaterialSlot,
  type PaintFinish,
  type RearStyle,
  type RimFinish,
  type SpokeStyle,
  type TaillightStyle,
} from './blueprint';
export { ARCHETYPE_IDS, PRESETS } from './presets';
export {
  createMaterialLibrary,
  disposeMaterialLibrary,
  type MaterialLibrary,
} from './materials';
export {
  RawMeshBuilder,
  buildLatheX,
  buildRoundedBox,
  computeCreasedNormals,
  createPartMesh,
  ensureOutwardVolume,
  loftHalfStations,
  mirrorBufferGeometryX,
  type LathePointX,
  type Vec3,
} from './mesh-builder';
export {
  countTriangles,
  generateCar,
  generateCarWithResources,
  type GenerateCarResult,
} from './generate';
