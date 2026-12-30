import { computeLongitudinalLayout, type AxleSpec, type CarBlueprint, type LongitudinalLayout } from '../blueprint';

export interface BodyEnvelope {
  layout: LongitudinalLayout;
  /** End Z coordinate of the main painted body loft (zCabinEnd for cab-box/tractor, zRearBumper otherwise). */
  zBodyRearEnd: number;
  /** Outer half-width at beltline at longitudinal position z (meters). */
  halfWidthAt(z: number): number;
  /** Outer beltline height at z (meters). */
  beltHeightAt(z: number): number;
  /** Sill / lower rocker height at z before wheel-arch carving (meters). */
  sillHeightAt(z: number): number;
  /** Hood/deck top centerline height at z (meters). */
  deckCenterHeightAt(z: number): number;
  /** Smoothly evaluates wheel-arch cutout Y height at z, or null if outside all arches. */
  archCutoutYAt(z: number): { y: number; axle: AxleSpec; archR: number } | null;
  /** Computes wheel arch Y for a specific axle at offset dz = z - axle.z. */
  axleArchY(axle: AxleSpec, dz: number): number | null;
  /** Returns the arch cutout radius for a given axle. */
  archRadiusFor(axle: AxleSpec): number;
  /** True if the given axle belongs inside the main lofted body shell. */
  isAxleInBody(axle: AxleSpec): boolean;
  /** Computes greenhouse roof Z span [zRoofFront, zRoofRear] and rail half-width. */
  greenhouseSpan(): {
    zFrontBase: number;
    zRearBase: number;
    zRoofFront: number;
    zRoofRear: number;
    yBaseFront: number;
    yBaseRear: number;
    yRoof: number;
    xBaseFront: number;
    xBaseRear: number;
    xRoofFront: number;
    xRoofRear: number;
  };
}

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes the shared analytical surface envelope for a vehicle blueprint.
 * Every builder (body, greenhouse, upfits, fascia, chassis) reads from this exact source of truth.
 */
export function createBodyEnvelope(bp: CarBlueprint): BodyEnvelope {
  const layout = computeLongitudinalLayout(bp);
  const { zFrontBumper, zRearBumper, zCowl, zCabinEnd } = layout;
  const isCabOnly = bp.boxTopology === 'cab-box' || bp.boxTopology === 'tractor';
  const zBodyRearEnd = isCabOnly ? zCabinEnd : zRearBumper;

  const halfW = bp.chassis.width * 0.5;
  const isFlatCommercial = bp.boxTopology === 'cab-box' || bp.archetype === 'Transit_Bus_40ft';
  const isBoxy = bp.archetype === 'Boxy_SUV_4x4' || bp.archetype === 'Cargo_Van_HighRoof' || bp.boxTopology === 'tractor';

  const frontTaperLen = Math.min(
    Math.max(0.28, bp.body.hoodLength * 0.55),
    isFlatCommercial ? 0.35 : 0.78,
  );
  const rearTaperLen = isCabOnly
    ? 0.08
    : Math.min(Math.max(0.25, (zCowl - zBodyRearEnd) * 0.25), isFlatCommercial ? 0.32 : 0.72);

  function halfWidthAt(z: number): number {
    let taper = 0;
    // Front plan-view taper toward nose tip
    if (z > zFrontBumper - frontTaperLen) {
      const t = clamp01((z - (zFrontBumper - frontTaperLen)) / frontTaperLen);
      taper = Math.max(taper, bp.body.planTaperFront * Math.pow(t, 2.2));
    }
    // Rear plan-view taper toward tail
    if (!isCabOnly && z < zBodyRearEnd + rearTaperLen) {
      const t = clamp01((zBodyRearEnd + rearTaperLen - z) / rearTaperLen);
      taper = Math.max(taper, bp.body.planTaperRear * Math.pow(t, 2.1));
    }
    // Subtle coke-bottle waist narrowing between axles for sporty passenger silhouettes
    const waistBonus = bp.boxTopology === '3-box' ? -0.01 * Math.sin(clamp01((z - zBodyRearEnd) / Math.max(0.5, zFrontBumper - zBodyRearEnd)) * Math.PI) : 0;
    let w = halfW * (1 - taper) + waistBonus;

    // Guarantee fender skin always wraps cleanly OUTSIDE the tire edge around every axle!
    for (const axle of bp.chassis.axles) {
      if (!isAxleInBody(axle)) continue;
      const archR = archRadiusFor(axle);
      const dz = Math.abs(z - axle.z);
      if (dz < archR + 0.18) {
        const blend = smoothstep(1 - clamp01(dz / (archR + 0.18)));
        const halfTireSpan = axle.dual ? axle.wheelWidth * 1.12 : axle.wheelWidth * 0.5;
        const minClearX = axle.track * 0.5 + halfTireSpan + 0.025;
        w = Math.max(w, lerp(w, minClearX, blend));
      }
    }

    return w;
  }

  function beltHeightAt(z: number): number {
    const bodySpan = Math.max(0.5, zFrontBumper - zBodyRearEnd);
    const tFromFront = clamp01((zFrontBumper - z) / bodySpan);
    let y = lerp(bp.body.beltlineHeightFront, bp.body.beltlineHeightRear, tFromFront);

    // Hood downward slope from cowl to front fascia
    const noseDropStart = zCowl;
    const hoodLen = Math.max(0.12, zFrontBumper - zCowl);
    if (z > noseDropStart) {
      const u = clamp01((z - noseDropStart) / hoodLen);
      const dropMag =
        bp.boxTopology === 'tractor'
          ? 0.24
          : isFlatCommercial
            ? 0.08
            : bp.boxTopology === '1-box'
              ? 0.16
              : bp.archetype === 'Boxy_SUV_4x4' || bp.boxTopology === 'cab-bed'
                ? 0.07
                : 0.17;
      y -= dropMag * Math.pow(u, 1.45);
      // Extra nose lip curve at very front bumper top edge
      if (u > 0.72) {
        const nu = (u - 0.72) / 0.28;
        y -= (isBoxy ? 0.045 : 0.095) * nu * nu;
      }
    }

    // Slight rear deck taper on 3-box sedans/coupes
    if (bp.boxTopology === '3-box' && z < zCabinEnd) {
      const deckLen = Math.max(0.15, zCabinEnd - zBodyRearEnd);
      const u = clamp01((zCabinEnd - z) / deckLen);
      y -= 0.065 * u * u;
    }

    return y;
  }

  function sillHeightAt(z: number): number {
    let base = bp.chassis.groundClearance;
    // Slight front bumper lip rise on non-commercial vehicles
    if (z > zFrontBumper - 0.32 && !isFlatCommercial) {
      const u = clamp01((z - (zFrontBumper - 0.32)) / 0.32);
      base += 0.055 * u * u;
    }
    // Rear departure angle rise
    if (!isCabOnly && z < zBodyRearEnd + 0.42 && !isFlatCommercial) {
      const u = clamp01((zBodyRearEnd + 0.42 - z) / 0.42);
      base += 0.065 * u * u;
    }
    return base;
  }

  function deckCenterHeightAt(z: number): number {
    const belt = beltHeightAt(z);
    if (z >= zCowl) {
      // Hood crown (gentle dome across centerline)
      const hoodLen = Math.max(0.15, zFrontBumper - zCowl);
      const u = clamp01((z - zCowl) / hoodLen);
      const crownScale = 1 - 0.35 * u * u;
      return belt + bp.body.hoodCrown * crownScale + 0.025;
    }
    return belt + 0.022;
  }

  function archRadiusFor(axle: AxleSpec): number {
    return axle.wheelRadius + bp.body.archClearance;
  }

  function axleArchY(axle: AxleSpec, dz: number): number | null {
    const archR = archRadiusFor(axle);
    const adz = Math.abs(dz);
    if (adz > archR + 1e-4) return null;

    const u = clamp01(adz / archR); // 0 at axle center, 1 at arch edge
    const centerY = axle.wheelRadius;

    let h = 0;
    switch (bp.body.archStyle) {
      case 'squared': {
        // Flat-top boxy SUV/off-road wheel opening with beveled shoulders
        if (u <= 0.56) {
          h = archR * 0.98;
        } else {
          const su = (u - 0.56) / 0.44;
          h = archR * 0.98 * (1 - Math.pow(su, 1.35));
        }
        break;
      }
      case 'trapezoid': {
        // Slightly flat crown over tire with angled sides (modern crossover/pickup look)
        if (u <= 0.36) {
          h = archR * (0.99 - 0.05 * (u / 0.36) * (u / 0.36));
        } else {
          const tu = (u - 0.36) / 0.64;
          h = archR * 0.94 * (1 - Math.pow(tu, 1.45));
        }
        break;
      }
      case 'circular':
      default: {
        h = Math.sqrt(Math.max(0, archR * archR - dz * dz));
        break;
      }
    }

    const rawY = centerY + h;
    // Clamp slightly below beltline to prevent inversion on very tall tires
    const maxY = beltHeightAt(axle.z + dz) - 0.055;
    return Math.min(rawY, maxY);
  }

  function isAxleInBody(axle: AxleSpec): boolean {
    if (!isCabOnly) return true;
    // For cab-box and tractor, only axles overlapping the cab loft are carved into the body
    return axle.z > zBodyRearEnd - archRadiusFor(axle) * 0.2;
  }

  function archCutoutYAt(z: number): { y: number; axle: AxleSpec; archR: number } | null {
    let best: { y: number; axle: AxleSpec; archR: number } | null = null;
    for (const axle of bp.chassis.axles) {
      if (!isAxleInBody(axle)) continue;
      const archR = archRadiusFor(axle);
      const y = axleArchY(axle, z - axle.z);
      if (y !== null && (best === null || y > best.y)) {
        best = { y, axle, archR };
      }
    }
    return best;
  }

  function greenhouseSpan() {
    const zFrontBase = zCowl + (isFlatCommercial ? 0.02 : 0.04);
    const zRearBase =
      bp.boxTopology === '1-box' || bp.boxTopology === '2-box'
        ? zBodyRearEnd + (bp.archetype === 'Transit_Bus_40ft' ? 0.04 : 0.14)
        : zCabinEnd;

    const yBaseFront = beltHeightAt(zFrontBase) - 0.01;
    const yBaseRear = beltHeightAt(zRearBase) - 0.01;
    const yRoof = bp.body.roofHeight;

    const riseFront = Math.max(0.25, yRoof - yBaseFront);
    const riseRear = Math.max(0.25, yRoof - yBaseRear);

    const wsRad = (bp.body.windshieldAngleDeg * Math.PI) / 180;
    const rgRad = (bp.body.rearGlassAngleDeg * Math.PI) / 180;

    const totalLen = Math.max(0.8, zFrontBase - zRearBase);
    let frontSetback = riseFront / Math.max(0.32, Math.tan(wsRad));
    let rearSetback = riseRear / Math.max(0.28, Math.tan(rgRad));

    // Clamp setbacks so roof always has a realistic automotive canopy length
    const maxTotalSetback = bp.boxTopology === '3-box' ? totalLen * 0.46 : totalLen * 0.52;
    if (frontSetback + rearSetback > maxTotalSetback) {
      const scale = maxTotalSetback / (frontSetback + rearSetback);
      frontSetback *= scale;
      rearSetback *= scale;
    }

    const zRoofFront = zFrontBase - frontSetback;
    const zRoofRear = zRearBase + rearSetback;

    const tumbleRad = (bp.body.tumblehomeDeg * Math.PI) / 180;
    const tumbleInFront = Math.min(0.32, riseFront * Math.tan(tumbleRad));
    const tumbleInRear = Math.min(0.32, riseRear * Math.tan(tumbleRad));

    const xBaseFront = halfWidthAt(zFrontBase) * 0.96;
    const xBaseRear = halfWidthAt(zRearBase) * 0.96;

    const xRoofFront = Math.max(0.35, halfWidthAt(zRoofFront) - tumbleInFront - 0.04);
    const xRoofRear = Math.max(0.35, halfWidthAt(zRoofRear) - tumbleInRear - 0.04);

    return {
      zFrontBase,
      zRearBase,
      zRoofFront,
      zRoofRear,
      yBaseFront,
      yBaseRear,
      yRoof,
      xBaseFront,
      xBaseRear,
      xRoofFront,
      xRoofRear,
    };
  }

  return {
    layout,
    zBodyRearEnd,
    halfWidthAt,
    beltHeightAt,
    sillHeightAt,
    deckCenterHeightAt,
    archCutoutYAt,
    axleArchY,
    archRadiusFor,
    isAxleInBody,
    greenhouseSpan,
  };
}

export { smoothstep, lerp, clamp01 };
