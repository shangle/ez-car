import * as THREE from 'three';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ARCHETYPE_IDS,
  PRESETS,
  countTriangles,
  generateCarWithResources,
  resolveBlueprint,
} from '../src/core';

function hashGeometryGroup(group: THREE.Group): string {
  const hash = createHash('sha256');
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      hash.update(obj.name);
      const pos = obj.geometry.getAttribute('position');
      const nrm = obj.geometry.getAttribute('normal');
      if (pos) hash.update(Buffer.from(pos.array.buffer, pos.array.byteOffset, pos.array.byteLength));
      if (nrm) hash.update(Buffer.from(nrm.array.buffer, nrm.array.byteOffset, nrm.array.byteLength));
    }
  });
  return hash.digest('hex');
}

describe('Procedural Vehicle Geometry (All 13 Presets)', () => {
  for (const id of ARCHETYPE_IDS) {
    it(`generates deterministic, grounded, symmetric, valid geometry for ${id}`, () => {
      const bp = resolveBlueprint(id, PRESETS[id].seed);
      const runA = generateCarWithResources(bp, { level: 0 });
      const runB = generateCarWithResources(bp, { level: 0 });

      try {
        // 1. Determinism hash (byte-identical positions + normals)
        expect(hashGeometryGroup(runA.group)).toBe(hashGeometryGroup(runB.group));

        // 2. Standardized GLB scene hierarchy
        const chassis = runA.group.getObjectByName('Chassis');
        expect(chassis).toBeDefined();
        expect(runA.group.getObjectByName('Wheel_FL')).toBeDefined();
        expect(runA.group.getObjectByName('Wheel_FR')).toBeDefined();
        expect(runA.group.getObjectByName('Wheel_RL')).toBeDefined();
        expect(runA.group.getObjectByName('Wheel_RR')).toBeDefined();
        if (bp.chassis.axles.length === 3) {
          expect(runA.group.getObjectByName('Wheel_R2L')).toBeDefined();
          expect(runA.group.getObjectByName('Wheel_R2R')).toBeDefined();
        }

        // 3. Triangle budget sanity
        const tris = countTriangles(runA.group);
        expect(tris).toBeGreaterThan(1500);
        expect(tris).toBeLessThan(65000);

        // 4. Ground contact (tires touch y = 0 within +-0.005 m) & lateral symmetry
        const box = new THREE.Box3().setFromObject(runA.group);
        expect(Math.abs(box.min.y)).toBeLessThanOrEqual(0.005);
        expect(Math.abs(box.min.x + box.max.x)).toBeLessThanOrEqual(0.02);

        // 5. Bounding box sanity against blueprint dimensions
        const size = new THREE.Vector3();
        box.getSize(size);
        expect(size.z).toBeGreaterThan(bp.chassis.length * 0.88);
        expect(size.z).toBeLessThan(bp.chassis.length * 1.15);
        expect(size.x).toBeGreaterThan(bp.chassis.width * 0.9);
        expect(size.x).toBeLessThan(bp.chassis.width * 1.35);
        expect(size.y).toBeGreaterThan(bp.body.roofHeight * 0.92);
        expect(size.y).toBeLessThan(Math.max(bp.body.roofHeight, bp.upfit?.cargoBoxHeight ?? 0) * 1.32);

        // 6. Finite positions + unit-length finite normals everywhere
        let invalidPositions = 0;
        let invalidNormals = 0;
        runA.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const pos = obj.geometry.getAttribute('position');
            const nrm = obj.geometry.getAttribute('normal');
            if (!pos || !nrm) {
              invalidPositions++;
              invalidNormals++;
              return;
            }
            for (let i = 0; i < pos.count; i++) {
              const x = pos.getX(i);
              const y = pos.getY(i);
              const z = pos.getZ(i);
              if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
                invalidPositions++;
              }

              const nx = nrm.getX(i);
              const ny = nrm.getY(i);
              const nz = nrm.getZ(i);
              const len = Math.hypot(nx, ny, nz);
              if (!Number.isFinite(len) || len <= 0.95 || len >= 1.05) {
                invalidNormals++;
              }
            }
          }
        });
        expect(invalidPositions).toBe(0);
        expect(invalidNormals).toBe(0);
      } finally {
        runA.dispose();
        runB.dispose();
      }
    });
  }
});
