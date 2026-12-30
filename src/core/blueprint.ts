import { PRESETS } from './presets';

export type ArchetypeId =
  | 'Minivan_MPV'
  | 'Cargo_Van_HighRoof'
  | 'Subcompact_Hatch'
  | 'Compact_Wagon'
  | 'Crossover_Compact'
  | 'Boxy_SUV_4x4'
  | 'Sedan_Midsize'
  | 'Coupe_Fastback'
  | 'Sedan_Luxury_Fullsize'
  | 'Pickup_CrewCab_ShortBed'
  | 'Box_Truck_Class4'
  | 'Transit_Bus_40ft'
  | 'Semi_Tractor_DayCab';

export type BoxTopology = '1-box' | '2-box' | '3-box' | 'cab-bed' | 'cab-box' | 'tractor';

export type ArchStyle = 'circular' | 'trapezoid' | 'squared';

export type RearStyle =
  | 'notchback'
  | 'fastback'
  | 'hatchback'
  | 'wagon'
  | 'van'
  | 'box'
  | 'pickup-bed'
  | 'cargo-box'
  | 'tractor-frame';

export type PaintFinish = 'solid' | 'metallic-clearcoat' | 'matte' | 'pearl';

export type RimFinish = 'machined-alloy' | 'painted-silver' | 'gloss-black' | 'chrome' | 'steel';

export type SpokeStyle = '5-spoke' | 'y-split' | 'multi-spoke' | 'mesh' | 'steel-dish';

export type GrilleStyle = 'trapezoid' | 'wide-bars' | 'vertical-slots' | 'minimal-ev' | 'commercial-heavy';

export type GrilleInsert = 'honeycomb' | 'slats' | 'mesh' | 'solid';

export type HeadlightStyle = 'slim-led' | 'round' | 'tall-stacked' | 'rectangular' | 'commercial';

export type TaillightStyle = 'lightbar' | 'split-wide' | 'vertical-pillar' | 'round-dual' | 'commercial';

export type MaterialSlot =
  | 'Paint'
  | 'PaintSecondary'
  | 'Cladding'
  | 'Glass'
  | 'InteriorDark'
  | 'TrimBlack'
  | 'Chrome'
  | 'RubberTire'
  | 'RimMetal'
  | 'BrakeDisc'
  | 'BrakeCaliper'
  | 'HeadlightGlass'
  | 'HeadlightDRL'
  | 'TaillightRed'
  | 'AmberSignal'
  | 'LicensePlate';

export const MATERIAL_SLOTS: readonly MaterialSlot[] = [
  'Paint',
  'PaintSecondary',
  'Cladding',
  'Glass',
  'InteriorDark',
  'TrimBlack',
  'Chrome',
  'RubberTire',
  'RimMetal',
  'BrakeDisc',
  'BrakeCaliper',
  'HeadlightGlass',
  'HeadlightDRL',
  'TaillightRed',
  'AmberSignal',
  'LicensePlate',
] as const;

export interface LodConfig {
  level: 0 | 1 | 2;
  archSegments: number;
  radialSegments: number;
  lengthSubdivisions: number;
}

export const DEFAULT_LODS: Record<0 | 1 | 2, LodConfig> = {
  0: { level: 0, archSegments: 16, radialSegments: 32, lengthSubdivisions: 2 },
  1: { level: 1, archSegments: 10, radialSegments: 20, lengthSubdivisions: 1 },
  2: { level: 2, archSegments: 6, radialSegments: 14, lengthSubdivisions: 0 },
};

export interface AxleSpec {
  /** Longitudinal position in meters (+Z = forward, derived by normalizeBlueprint). */
  z: number;
  /** Center-to-center distance between left/right wheel centers (or center of dual pairs). */
  track: number;
  /** Outer tire radius in meters. */
  wheelRadius: number;
  /** Single tire width in meters. */
  wheelWidth: number;
  /** Dual rear wheels (2 tires per side straddling +/- track/2). */
  dual: boolean;
}

export interface CarBlueprint {
  schemaVersion: 1;
  seed: number;
  archetype: ArchetypeId;
  boxTopology: BoxTopology;
  chassis: {
    axles: AxleSpec[];
    /** Overall vehicle length (meters). Satisfies hoodLength + cabinLength + rearDeckLength = length. */
    length: number;
    /** Overall body width excluding mirrors (meters). */
    width: number;
    /** Distance from front axle to rear axle center (meters). */
    wheelbase: number;
    /** Distance from front bumper tip (+Z) to front axle center (meters). */
    frontOverhang: number;
    /** Optional tandem axle spacing for 3-axle vehicles (meters). */
    tandemSpacing?: number;
    /** Underbody clearance above ground plane y = 0 (meters). */
    groundClearance: number;
    /** Positive rake tilts nose slightly downward around +X axis (degrees). */
    rakeDeg: number;
    architecture: 'unibody' | 'body-on-frame';
  };
  body: {
    /** Outer longitudinal zone: front bumper tip -> cowl / base of windshield (meters). */
    hoodLength: number;
    /** Outer longitudinal zone: cowl -> rear of main cabin greenhouse (meters). */
    cabinLength: number;
    /** Derived longitudinal zone: length - hoodLength - cabinLength (meters). */
    rearDeckLength: number;
    /** Front beltline height above ground (meters). */
    beltlineHeightFront: number;
    /** Rear beltline height above ground (meters). */
    beltlineHeightRear: number;
    /** Roof peak height above ground (meters). */
    roofHeight: number;
    /** Upward curvature of roof center above rail (meters). */
    roofArchCrown: number;
    /** Hood longitudinal crown height above shoulder line (meters). */
    hoodCrown: number;
    /** Windshield rake angle from horizontal (degrees; 90 = vertical, 58 = sporty). */
    windshieldAngleDeg: number;
    /** Rear glass rake angle from horizontal (degrees; 90 = vertical, 25 = fastback). */
    rearGlassAngleDeg: number;
    /** Inward tilt of side greenhouse glass from vertical (degrees). */
    tumblehomeDeg: number;
    /** Outward barrel curve at mid-door relative to beltline/rocker (meters). */
    sideBarrel: number;
    /** Inward width taper ratio at front nose corner (0 = flat box, 0.25 = sculpted). */
    planTaperFront: number;
    /** Inward width taper ratio at rear corner. */
    planTaperRear: number;
    /** Crease sharpness along beltline/shoulders (0 = soft, 1 = crisp). */
    creaseSharpness: number;
    archStyle: ArchStyle;
    /** Vertical/radial gap around tire inside wheel arch cutout (meters). */
    archClearance: number;
    /** Outward projection of arch lip/flare molding (meters). */
    flareWidth: number;
    rearStyle: RearStyle;
  };
  upfit?: {
    /** Separate cargo box height above ground (Box_Truck_Class4). */
    cargoBoxHeight?: number;
    /** Separate cargo box width (Box_Truck_Class4). */
    cargoBoxWidth?: number;
    /** Gap between cab rear and cargo box front (meters). */
    cabToBoxGap?: number;
    /** Include roof wind deflector fairing (Box_Truck_Class4, Semi_Tractor_DayCab). */
    roofFairing?: boolean;
  };
  wheels: {
    rimDiameterIn: number;
    spokeCount: number;
    spokeStyle: SpokeStyle;
    rimOffset: number;
    treadPattern: 'street' | 'all-terrain' | 'commercial';
    caliperColor: string;
  };
  fascia: {
    grilleStyle: GrilleStyle;
    grilleInsert: GrilleInsert;
    headlightStyle: HeadlightStyle;
    taillightStyle: TaillightStyle;
    exhaustCount: number;
  };
  trim: {
    doorCount: 2 | 3 | 4 | 5;
    mirrorStyle: 'door-mount' | 'a-pillar' | 'tow-large' | 'bus-arm';
    handleStyle: 'pull' | 'flush' | 'bar';
    cladding: boolean;
    spoiler: 'none' | 'lip' | 'wing';
    roofRack: boolean;
  };
  materials: {
    paintHex: string;
    paintFinish: PaintFinish;
    secondaryHex: string;
    rimFinish: RimFinish;
    windowTint: number;
  };
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<DeepPartial<U>>
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export type BlueprintOverrides = DeepPartial<CarBlueprint>;

export interface LongitudinalLayout {
  zFrontAxle: number;
  zRearCenter: number;
  zFrontBumper: number;
  zRearBumper: number;
  zCowl: number;
  zCabinEnd: number;
  rearOverhang: number;
  rearDeckLength: number;
}

/** Computes exact longitudinal Z coordinates from a CarBlueprint. */
export function computeLongitudinalLayout(bp: CarBlueprint): LongitudinalLayout {
  const zFrontAxle = bp.chassis.wheelbase * 0.5;
  const zRearCenter = -bp.chassis.wheelbase * 0.5;
  const zFrontBumper = zFrontAxle + bp.chassis.frontOverhang;
  const zRearBumper = zFrontBumper - bp.chassis.length;
  const zCowl = zFrontBumper - bp.body.hoodLength;
  const zCabinEnd = zCowl - bp.body.cabinLength;
  const rearDeckLength = bp.chassis.length - bp.body.hoodLength - bp.body.cabinLength;
  const rearOverhang = zRearCenter - zRearBumper;
  return {
    zFrontAxle,
    zRearCenter,
    zFrontBumper,
    zRearBumper,
    zCowl,
    zCabinEnd,
    rearOverhang,
    rearDeckLength,
  };
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function mergeDeep<T>(target: T, source: Record<string, unknown>): T {
  const out = target as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    const srcVal = source[key];
    if (srcVal === undefined) continue;
    const tgtVal = out[key];
    if (Array.isArray(srcVal)) {
      if (Array.isArray(tgtVal) && srcVal.length === tgtVal.length && isPlainObject(srcVal[0])) {
        out[key] = tgtVal.map((item, idx) =>
          isPlainObject(item) && isPlainObject(srcVal[idx])
            ? mergeDeep(deepClone(item), srcVal[idx] as Record<string, unknown>)
            : deepClone(srcVal[idx]),
        );
      } else {
        out[key] = deepClone(srcVal);
      }
    } else if (isPlainObject(srcVal) && isPlainObject(tgtVal)) {
      out[key] = mergeDeep(tgtVal, srcVal);
    } else {
      out[key] = srcVal;
    }
  }
  return out as T;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Normalizes derived fields and enforces physical invariants on a CarBlueprint.
 * Guarantees hoodLength + cabinLength + rearDeckLength === length and exact axle Z coordinates.
 */
export function normalizeBlueprint(bp: CarBlueprint): CarBlueprint {
  bp.chassis.length = clamp(bp.chassis.length, 2.5, 16.0);
  bp.chassis.width = clamp(bp.chassis.width, 1.4, 2.8);
  bp.chassis.wheelbase = clamp(bp.chassis.wheelbase, 1.8, bp.chassis.length - 0.6);
  bp.chassis.frontOverhang = clamp(bp.chassis.frontOverhang, 0.3, bp.chassis.length - bp.chassis.wheelbase - 0.25);
  bp.chassis.groundClearance = clamp(bp.chassis.groundClearance, 0.08, 0.65);
  bp.chassis.rakeDeg = clamp(bp.chassis.rakeDeg, -2.5, 3.5);

  // Clamp outer longitudinal zones so rearDeckLength >= 0
  bp.body.hoodLength = clamp(bp.body.hoodLength, 0.15, bp.chassis.length - 0.8);
  bp.body.cabinLength = clamp(bp.body.cabinLength, 0.6, bp.chassis.length - bp.body.hoodLength);
  bp.body.rearDeckLength = Math.max(0, bp.chassis.length - bp.body.hoodLength - bp.body.cabinLength);

  // Clamp arch/taper/angle bounds
  bp.body.archClearance = clamp(bp.body.archClearance, 0.025, 0.18);
  bp.body.flareWidth = clamp(bp.body.flareWidth, 0.005, 0.12);
  bp.body.sideBarrel = clamp(bp.body.sideBarrel, 0, 0.18);
  bp.body.planTaperFront = clamp(bp.body.planTaperFront, 0, 0.35);
  bp.body.planTaperRear = clamp(bp.body.planTaperRear, 0, 0.35);
  bp.body.tumblehomeDeg = clamp(bp.body.tumblehomeDeg, 0, 26);
  bp.body.windshieldAngleDeg = clamp(bp.body.windshieldAngleDeg, 22, 88);
  bp.body.rearGlassAngleDeg = clamp(bp.body.rearGlassAngleDeg, 18, 90);
  bp.body.creaseSharpness = clamp(bp.body.creaseSharpness, 0, 1);
  bp.materials.windowTint = clamp(bp.materials.windowTint, 0.1, 0.95);

  // Position axles symmetrically about Z = 0 wheelbase midpoint
  const zFront = bp.chassis.wheelbase * 0.5;
  const zRearCenter = -bp.chassis.wheelbase * 0.5;
  const axles = bp.chassis.axles;

  if (axles.length >= 2) {
    axles[0].z = zFront;
    if (axles.length === 2) {
      axles[1].z = zRearCenter;
    } else {
      // 3-axle tandem rear: rear axles straddle zRearCenter
      const spacing = clamp(bp.chassis.tandemSpacing ?? 1.32, axles[1].wheelRadius * 2 + 0.12, 2.2);
      bp.chassis.tandemSpacing = spacing;
      axles[1].z = zRearCenter + spacing * 0.5;
      axles[2].z = zRearCenter - spacing * 0.5;
    }
  }

  // Ensure tires fit inside body width (with small flare margin allowed) and below beltline
  let maxFrontArchTop = 0;
  let maxRearArchTop = 0;
  for (let i = 0; i < axles.length; i++) {
    const a = axles[i];
    a.wheelRadius = clamp(a.wheelRadius, 0.24, 0.65);
    a.wheelWidth = clamp(a.wheelWidth, 0.15, 0.42);
    const halfOuterOffset = a.dual ? a.wheelWidth * 1.12 : a.wheelWidth * 0.5;
    const maxTrackHalf = bp.chassis.width * 0.5 - halfOuterOffset - 0.015;
    a.track = Math.min(a.track, Math.max(0.8, maxTrackHalf * 2));

    const archTop = a.wheelRadius + bp.body.archClearance + 0.06;
    if (i === 0) maxFrontArchTop = Math.max(maxFrontArchTop, archTop);
    else maxRearArchTop = Math.max(maxRearArchTop, archTop);
  }

  // Keep groundClearance below lowest arch peak on commercial/tall rigs
  bp.body.beltlineHeightFront = Math.max(bp.body.beltlineHeightFront, maxFrontArchTop);
  bp.body.beltlineHeightRear = Math.max(bp.body.beltlineHeightRear, maxRearArchTop);
  bp.body.roofHeight = Math.max(
    bp.body.roofHeight,
    Math.max(bp.body.beltlineHeightFront, bp.body.beltlineHeightRear) + 0.28,
  );

  // Ensure rim fits inside tire
  const maxRimIn = (Math.min(...axles.map((a) => a.wheelRadius)) * 2 * 39.3701) - 4.0;
  bp.wheels.rimDiameterIn = clamp(bp.wheels.rimDiameterIn, 12, Math.max(12, Math.floor(maxRimIn)));
  bp.wheels.spokeCount = clamp(Math.round(bp.wheels.spokeCount), 4, 16);

  return bp;
}

/**
 * Stage 1 entry point: resolves an archetype preset + seed + optional overrides
 * into a pure, normalized, JSON-serializable CarBlueprint.
 */
export function resolveBlueprint(
  archetype: ArchetypeId,
  seed: number,
  overrides?: BlueprintOverrides,
): CarBlueprint {
  const base = PRESETS[archetype];
  if (!base) {
    throw new Error(`Unknown archetype: ${String(archetype)}`);
  }
  const cloned = deepClone(base);
  cloned.seed = Math.trunc(seed);
  if (overrides) {
    mergeDeep(cloned, overrides as Record<string, unknown>);
  }
  cloned.archetype = archetype;
  return normalizeBlueprint(cloned);
}

/**
 * Validates all structural invariants of a CarBlueprint.
 * Returns an empty array when valid.
 */
export function validateBlueprint(bp: CarBlueprint): string[] {
  const errors: string[] = [];

  if (bp.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion: ${bp.schemaVersion}`);
  }
  if (!Number.isFinite(bp.chassis.length) || bp.chassis.length <= 0) {
    errors.push('chassis.length must be positive and finite');
  }
  if (!Number.isFinite(bp.chassis.width) || bp.chassis.width <= 0) {
    errors.push('chassis.width must be positive and finite');
  }
  if (bp.chassis.axles.length < 2 || bp.chassis.axles.length > 3) {
    errors.push(`Expected 2 or 3 axles, got ${bp.chassis.axles.length}`);
  }

  const zoneSum = bp.body.hoodLength + bp.body.cabinLength + bp.body.rearDeckLength;
  if (Math.abs(zoneSum - bp.chassis.length) > 1e-5) {
    errors.push(`Zone sum (${zoneSum.toFixed(6)}) != chassis.length (${bp.chassis.length.toFixed(6)})`);
  }
  if (bp.body.rearDeckLength < -1e-6) {
    errors.push(`rearDeckLength is negative (${bp.body.rearDeckLength})`);
  }

  for (let i = 0; i < bp.chassis.axles.length; i++) {
    const a = bp.chassis.axles[i];
    const halfOuter = a.dual ? a.wheelWidth * 1.12 : a.wheelWidth * 0.5;
    const outerEdgeX = a.track * 0.5 + halfOuter;
    if (outerEdgeX > bp.chassis.width * 0.5 + 1e-4) {
      errors.push(`Axle ${i} outer tire edge (${outerEdgeX.toFixed(3)} m) exceeds half-width (${(bp.chassis.width * 0.5).toFixed(3)} m)`);
    }
    const minBelt = i === 0 ? bp.body.beltlineHeightFront : bp.body.beltlineHeightRear;
    if (minBelt < a.wheelRadius + bp.body.archClearance) {
      errors.push(`Axle ${i} wheel arch top exceeds beltline height`);
    }
  }

  const layout = computeLongitudinalLayout(bp);
  if (bp.chassis.axles[0].z + bp.chassis.axles[0].wheelRadius > layout.zFrontBumper + 0.05) {
    errors.push('Front tire protrudes excessively past front bumper');
  }
  if (bp.chassis.axles[bp.chassis.axles.length - 1].z - bp.chassis.axles[bp.chassis.axles.length - 1].wheelRadius < layout.zRearBumper - 0.15) {
    errors.push('Rear tire protrudes excessively past rear bumper');
  }

  return errors;
}
