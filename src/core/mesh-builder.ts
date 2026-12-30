import * as THREE from 'three';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface LathePointX {
  /** Axial position along local X axis. */
  x: number;
  /** Radial distance from X axis (>= 0). */
  r: number;
}

/**
 * Raw triangle soup builder with per-face crease-angle normal splitting and mirror helper.
 * Produces clean indexed/non-indexed BufferGeometries with zero NaN normals and outward winding.
 */
export class RawMeshBuilder {
  private positions: number[] = [];

  addTri(a: Vec3, b: Vec3, c: Vec3): void {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }

  /** Adds a quad (a, b, c, d) in CCW outward order. */
  addQuad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
    this.addTri(a, b, c);
    this.addTri(a, c, d);
  }

  /**
   * Adds a quad whose outward winding is checked against a hint normal vector.
   * Flips winding automatically if the geometric normal points opposite `outwardHint`.
   */
  addOrientedQuad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, outwardHint: Vec3): void {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const dot = nx * outwardHint.x + ny * outwardHint.y + nz * outwardHint.z;
    if (dot >= 0) {
      this.addQuad(a, b, c, d);
    } else {
      this.addQuad(a, d, c, b);
    }
  }

  /** Mirrors all triangles currently in this builder across X = 0 (fixing winding). */
  addMirroredCopyFrom(other: RawMeshBuilder): void {
    const src = other.positions;
    for (let i = 0; i < src.length; i += 9) {
      const ax = -src[i];
      const ay = src[i + 1];
      const az = src[i + 2];
      const bx = -src[i + 3];
      const by = src[i + 4];
      const bz = src[i + 5];
      const cx = -src[i + 6];
      const cy = src[i + 7];
      const cz = src[i + 8];
      // Swap B and C to keep outward winding after negative X scale
      this.positions.push(ax, ay, az, cx, cy, cz, bx, by, bz);
    }
  }

  /** Appends all triangles from another builder into this one. */
  append(other: RawMeshBuilder): void {
    const src = other.positions;
    for (let i = 0; i < src.length; i++) {
      this.positions.push(src[i]);
    }
  }

  get triangleCount(): number {
    return this.positions.length / 9;
  }

  /** Builds a BufferGeometry with area-weighted, crease-angle split normals. */
  toGeometry(creaseAngleDeg = 42): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const posArray = new Float32Array(this.positions);
    geo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    computeCreasedNormals(geo, creaseAngleDeg);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

/** Quantizes a vertex coordinate to a spatial hash key for adjacency matching. */
function vertexKey(x: number, y: number, z: number): string {
  const qx = Math.round(x * 10000);
  const qy = Math.round(y * 10000);
  const qz = Math.round(z * 10000);
  return `${qx},${qy},${qz}`;
}

/**
 * Computes crisp crease-angle normals in-place on a non-indexed BufferGeometry.
 * Adjacent faces sharing a vertex position within 0.1 mm are averaged (weighted by face area)
 * only when the dihedral angle between them is <= creaseAngleDeg.
 */
export function computeCreasedNormals(geo: THREE.BufferGeometry, creaseAngleDeg = 42): void {
  const posAttr = geo.getAttribute('position');
  if (!posAttr) return;

  const vertCount = posAttr.count;
  const faceCount = Math.floor(vertCount / 3);
  const cosThreshold = Math.cos(THREE.MathUtils.degToRad(creaseAngleDeg));

  const faceNormals = new Float32Array(faceCount * 3); // unit normals
  const faceWeighted = new Float32Array(faceCount * 3); // cross-product (area-weighted * 2)
  const vertexToFaces = new Map<string, number[]>();

  for (let f = 0; f < faceCount; f++) {
    const i0 = f * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;

    const ax = posAttr.getX(i0);
    const ay = posAttr.getY(i0);
    const az = posAttr.getZ(i0);
    const bx = posAttr.getX(i1);
    const by = posAttr.getY(i1);
    const bz = posAttr.getZ(i1);
    const cx = posAttr.getX(i2);
    const cy = posAttr.getY(i2);
    const cz = posAttr.getZ(i2);

    const e1x = bx - ax;
    const e1y = by - ay;
    const e1z = bz - az;
    const e2x = cx - ax;
    const e2y = cy - ay;
    const e2z = cz - az;

    const wx = e1y * e2z - e1z * e2y;
    const wy = e1z * e2x - e1x * e2z;
    const wz = e1x * e2y - e1y * e2x;

    faceWeighted[f * 3] = wx;
    faceWeighted[f * 3 + 1] = wy;
    faceWeighted[f * 3 + 2] = wz;

    const len = Math.hypot(wx, wy, wz);
    if (len > 1e-10) {
      faceNormals[f * 3] = wx / len;
      faceNormals[f * 3 + 1] = wy / len;
      faceNormals[f * 3 + 2] = wz / len;
    } else {
      faceNormals[f * 3] = 0;
      faceNormals[f * 3 + 1] = 1;
      faceNormals[f * 3 + 2] = 0;
    }

    for (let v = 0; v < 3; v++) {
      const idx = i0 + v;
      const key = vertexKey(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
      let list = vertexToFaces.get(key);
      if (!list) {
        list = [];
        vertexToFaces.set(key, list);
      }
      list.push(f);
    }
  }

  const normals = new Float32Array(vertCount * 3);

  for (let f = 0; f < faceCount; f++) {
    const fnx = faceNormals[f * 3];
    const fny = faceNormals[f * 3 + 1];
    const fnz = faceNormals[f * 3 + 2];

    for (let v = 0; v < 3; v++) {
      const idx = f * 3 + v;
      const key = vertexKey(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
      const adj = vertexToFaces.get(key);

      let sx = 0;
      let sy = 0;
      let sz = 0;

      if (adj) {
        for (let k = 0; k < adj.length; k++) {
          const af = adj[k];
          const dot =
            fnx * faceNormals[af * 3] +
            fny * faceNormals[af * 3 + 1] +
            fnz * faceNormals[af * 3 + 2];
          if (dot >= cosThreshold) {
            sx += faceWeighted[af * 3];
            sy += faceWeighted[af * 3 + 1];
            sz += faceWeighted[af * 3 + 2];
          }
        }
      }

      const slen = Math.hypot(sx, sy, sz);
      if (slen > 1e-10 && Number.isFinite(slen)) {
        normals[idx * 3] = sx / slen;
        normals[idx * 3 + 1] = sy / slen;
        normals[idx * 3 + 2] = sz / slen;
      } else {
        normals[idx * 3] = fnx;
        normals[idx * 3 + 1] = fny;
        normals[idx * 3 + 2] = fnz;
      }
    }
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

/**
 * Generates a closed chamfered/rounded box aligned to axes with crisp crease normals.
 */
export function buildRoundedBox(
  sx: number,
  sy: number,
  sz: number,
  bevel: number,
  center: Vec3 = { x: 0, y: 0, z: 0 },
  creaseAngleDeg = 42,
): THREE.BufferGeometry {
  const b = Math.max(0, Math.min(bevel, sx * 0.45, sy * 0.45, sz * 0.45));
  if (b < 1e-4) {
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    geo.translate(center.x, center.y, center.z);
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    computeCreasedNormals(nonIdx, creaseAngleDeg);
    return nonIdx;
  }

  // Extruded rounded rectangle centered around origin, with crisp chamfered Z ends
  const shape = new THREE.Shape();
  const hx = sx * 0.5 - b;
  const hy = sy * 0.5 - b;
  shape.moveTo(-hx, -hy - b);
  shape.lineTo(hx, -hy - b);
  shape.quadraticCurveTo(hx + b, -hy - b, hx + b, -hy);
  shape.lineTo(hx + b, hy);
  shape.quadraticCurveTo(hx + b, hy + b, hx, hy + b);
  shape.lineTo(-hx, hy + b);
  shape.quadraticCurveTo(-hx - b, hy + b, -hx - b, hy);
  shape.lineTo(-hx - b, -hy);
  shape.quadraticCurveTo(-hx - b, -hy - b, -hx, -hy - b);

  const depth = Math.max(1e-4, sz - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: 0,
    bevelSegments: 2,
    curveSegments: 3,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.translate(center.x, center.y, center.z);
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (nonIdx !== geo) geo.dispose();
  computeCreasedNormals(nonIdx, creaseAngleDeg);
  return nonIdx;
}

/**
 * Builds a solid of revolution around the local X axis from an ordered (x, r) profile.
 * Profile points should wind around the outer cross-section consistently.
 */
export function buildLatheX(
  profile: readonly LathePointX[],
  radialSegments: number,
  creaseAngleDeg = 55,
): THREE.BufferGeometry {
  const builder = new RawMeshBuilder();
  const n = profile.length;
  const twoPi = Math.PI * 2;

  for (let i = 0; i < n - 1; i++) {
    const p0 = profile[i];
    const p1 = profile[i + 1];

    // Skip zero-area degenerate segments
    if (Math.hypot(p1.x - p0.x, p1.r - p0.r) < 1e-6) continue;
    if (p0.r < 1e-5 && p1.r < 1e-5) continue;

    for (let s = 0; s < radialSegments; s++) {
      const a0 = (s / radialSegments) * twoPi;
      const a1 = ((s + 1) / radialSegments) * twoPi;
      const c0 = Math.cos(a0);
      const sn0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const sn1 = Math.sin(a1);

      const v00: Vec3 = { x: p0.x, y: c0 * p0.r, z: sn0 * p0.r };
      const v01: Vec3 = { x: p0.x, y: c1 * p0.r, z: sn1 * p0.r };
      const v10: Vec3 = { x: p1.x, y: c0 * p1.r, z: sn0 * p1.r };
      const v11: Vec3 = { x: p1.x, y: c1 * p1.r, z: sn1 * p1.r };

      // Outward winding around local X axis (ensureOutwardVolume verifies final orientation)
      if (p0.r < 1e-5) {
        builder.addTri(v00, v11, v10);
      } else if (p1.r < 1e-5) {
        builder.addTri(v00, v01, v10);
      } else {
        builder.addQuad(v00, v01, v11, v10);
      }
    }
  }

  const geo = builder.toGeometry(creaseAngleDeg);
  ensureOutwardVolume(geo);
  computeCreasedNormals(geo, creaseAngleDeg);
  return geo;
}

/**
 * Ensures a closed BufferGeometry oriented around a center point has outward-facing triangles.
 * Uses signed tetrahedron volume relative to `origin`.
 */
export function ensureOutwardVolume(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  let vol = 0;
  for (let i = 0; i < pos.count; i += 3) {
    const ax = pos.getX(i);
    const ay = pos.getY(i);
    const az = pos.getZ(i);
    const bx = pos.getX(i + 1);
    const by = pos.getY(i + 1);
    const bz = pos.getZ(i + 1);
    const cx = pos.getX(i + 2);
    const cy = pos.getY(i + 2);
    const cz = pos.getZ(i + 2);
    vol +=
      ax * (by * cz - bz * cy) +
      ay * (bz * cx - bx * cz) +
      az * (bx * cy - by * cx);
  }
  if (vol < 0) {
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 9) {
      const tx = arr[i + 3];
      const ty = arr[i + 4];
      const tz = arr[i + 5];
      arr[i + 3] = arr[i + 6];
      arr[i + 4] = arr[i + 7];
      arr[i + 5] = arr[i + 8];
      arr[i + 6] = tx;
      arr[i + 7] = ty;
      arr[i + 8] = tz;
    }
    pos.needsUpdate = true;
  }
}

/**
 * Lofts a sequence of Z-ordered cross-section stations on the +X half-body.
 * Each station must have the same number of points ordered from bottom sill (j=0) up to centerline top (j=M-1).
 * Automatically generates outward-facing quads on the +X side.
 */
export function loftHalfStations(
  builder: RawMeshBuilder,
  stations: readonly (readonly Vec3[])[],
): void {
  for (let i = 0; i < stations.length - 1; i++) {
    const s0 = stations[i];
    const s1 = stations[i + 1];
    const count = s0.length;
    for (let j = 0; j < count - 1; j++) {
      const a = s0[j];
      const b = s1[j];
      const c = s1[j + 1];
      const d = s0[j + 1];
      // For stations ordered descending in Z (+Z front -> -Z rear) and points ascending in Y (sill -> top):
      // (a -> b) goes toward -Z, (a -> d) goes toward +Y. Cross(-Z, +Y) = +X (outward!).
      builder.addQuad(a, b, c, d);
    }
  }
}

/**
 * Mirrors a BufferGeometry across X = 0 and appends a reversed-winding copy into a new geometry.
 */
export function mirrorBufferGeometryX(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = source.index ? source.toNonIndexed() : source.clone();
  const pos = nonIdx.getAttribute('position') as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  const out = new Float32Array(arr.length);

  for (let i = 0; i < arr.length; i += 9) {
    out[i] = -arr[i];
    out[i + 1] = arr[i + 1];
    out[i + 2] = arr[i + 2];

    out[i + 3] = -arr[i + 6];
    out[i + 4] = arr[i + 7];
    out[i + 5] = arr[i + 8];

    out[i + 6] = -arr[i + 3];
    out[i + 7] = arr[i + 4];
    out[i + 8] = arr[i + 5];
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  computeCreasedNormals(geo, 42);
  if (nonIdx !== source) nonIdx.dispose();
  return geo;
}

/** Assigns a material slot name and builds a named Mesh that casts/receives shadows. */
export function createPartMesh(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}
