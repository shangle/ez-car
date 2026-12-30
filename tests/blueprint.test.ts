import { describe, expect, it } from 'vitest';
import {
  ARCHETYPE_IDS,
  PRESETS,
  computeLongitudinalLayout,
  resolveBlueprint,
  validateBlueprint,
} from '../src/core';

describe('CarBlueprint & Presets', () => {
  it('defines all 13 starter presets', () => {
    expect(ARCHETYPE_IDS).toHaveLength(13);
  });

  for (const id of ARCHETYPE_IDS) {
    it(`preset ${id} passes all structural invariants`, () => {
      const bp = resolveBlueprint(id, PRESETS[id].seed);
      const errors = validateBlueprint(bp);
      expect(errors).toEqual([]);

      const zoneSum = bp.body.hoodLength + bp.body.cabinLength + bp.body.rearDeckLength;
      expect(Math.abs(zoneSum - bp.chassis.length)).toBeLessThan(1e-5);

      const layout = computeLongitudinalLayout(bp);
      expect(layout.zFrontBumper - layout.zRearBumper).toBeCloseTo(bp.chassis.length, 5);
    });
  }

  it('applies deep overrides and clamps rearDeckLength cleanly', () => {
    const bp = resolveBlueprint('Sedan_Midsize', 1234, {
      chassis: { length: 5.0 },
      body: { hoodLength: 1.5, cabinLength: 2.3 },
    });
    expect(bp.seed).toBe(1234);
    expect(bp.body.rearDeckLength).toBeCloseTo(1.2, 5);
    expect(validateBlueprint(bp)).toEqual([]);
  });

  it('positions 3-axle tandem rear wheels around -wheelbase/2', () => {
    const bp = resolveBlueprint('Semi_Tractor_DayCab', 6002);
    expect(bp.chassis.axles).toHaveLength(3);
    const rearMid = (bp.chassis.axles[1].z + bp.chassis.axles[2].z) * 0.5;
    expect(bp.chassis.axles[0].z).toBeCloseTo(bp.chassis.wheelbase * 0.5, 5);
    expect(rearMid).toBeCloseTo(-bp.chassis.wheelbase * 0.5, 5);
  });
});
