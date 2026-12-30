import * as THREE from 'three';
import type { CarBlueprint, MaterialSlot, PaintFinish, RimFinish } from './blueprint';

export type MaterialLibrary = Record<MaterialSlot, THREE.Material>;

function paintParams(finish: PaintFinish): {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
} {
  switch (finish) {
    case 'metallic-clearcoat':
      return { metalness: 0.62, roughness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.06 };
    case 'pearl':
      return { metalness: 0.45, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.04 };
    case 'matte':
      return { metalness: 0.12, roughness: 0.68, clearcoat: 0.0, clearcoatRoughness: 0.5 };
    case 'solid':
    default:
      return { metalness: 0.08, roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.1 };
  }
}

function rimParams(finish: RimFinish): {
  color: number;
  metalness: number;
  roughness: number;
} {
  switch (finish) {
    case 'chrome':
      return { color: 0xe6eaf0, metalness: 1.0, roughness: 0.08 };
    case 'gloss-black':
      return { color: 0x1c1f24, metalness: 0.72, roughness: 0.22 };
    case 'steel':
      return { color: 0xaab0b8, metalness: 0.78, roughness: 0.38 };
    case 'painted-silver':
      return { color: 0xc2c8d0, metalness: 0.82, roughness: 0.24 };
    case 'machined-alloy':
    default:
      return { color: 0xd4dae0, metalness: 0.92, roughness: 0.18 };
  }
}

/**
 * Creates the 16 canonical material slots for a CarBlueprint.
 * Strictly DOM-free so `@ez-car/core` runs cleanly in Node / Vitest.
 */
export function createMaterialLibrary(bp: CarBlueprint): MaterialLibrary {
  const pp = paintParams(bp.materials.paintFinish);
  const rp = rimParams(bp.materials.rimFinish);
  const tint = bp.materials.windowTint;

  const paint = new THREE.MeshPhysicalMaterial({
    name: 'Paint',
    color: new THREE.Color(bp.materials.paintHex),
    metalness: pp.metalness,
    roughness: pp.roughness,
    clearcoat: pp.clearcoat,
    clearcoatRoughness: pp.clearcoatRoughness,
  });

  const paintSecondary = new THREE.MeshPhysicalMaterial({
    name: 'PaintSecondary',
    color: new THREE.Color(bp.materials.secondaryHex),
    metalness: bp.boxTopology === 'cab-box' ? 0.12 : 0.35,
    roughness: bp.boxTopology === 'cab-box' ? 0.42 : 0.32,
    clearcoat: bp.boxTopology === 'cab-box' ? 0.25 : 0.75,
    clearcoatRoughness: 0.14,
  });

  const cladding = new THREE.MeshStandardMaterial({
    name: 'Cladding',
    color: 0x24272c,
    metalness: 0.05,
    roughness: 0.82,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    name: 'Glass',
    color: new THREE.Color().setRGB(0.02, 0.032, 0.045),
    metalness: 0.12,
    roughness: 0.035,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: Math.min(0.92, 0.72 + tint * 0.22),
    depthWrite: true,
  });

  const interiorDark = new THREE.MeshStandardMaterial({
    name: 'InteriorDark',
    color: 0x111317,
    metalness: 0.0,
    roughness: 0.94,
  });

  const trimBlack = new THREE.MeshStandardMaterial({
    name: 'TrimBlack',
    color: 0x181b20,
    metalness: 0.18,
    roughness: 0.56,
  });

  const chrome = new THREE.MeshStandardMaterial({
    name: 'Chrome',
    color: 0xedf1f5,
    metalness: 0.98,
    roughness: 0.09,
  });

  const rubberTire = new THREE.MeshStandardMaterial({
    name: 'RubberTire',
    color: 0x18191c,
    metalness: 0.02,
    roughness: 0.86,
  });

  const rimMetal = new THREE.MeshStandardMaterial({
    name: 'RimMetal',
    color: rp.color,
    metalness: rp.metalness,
    roughness: rp.roughness,
  });

  const brakeDisc = new THREE.MeshStandardMaterial({
    name: 'BrakeDisc',
    color: 0x8e959e,
    metalness: 0.88,
    roughness: 0.34,
  });

  const brakeCaliper = new THREE.MeshStandardMaterial({
    name: 'BrakeCaliper',
    color: new THREE.Color(bp.wheels.caliperColor),
    metalness: 0.35,
    roughness: 0.42,
  });

  const headlightGlass = new THREE.MeshPhysicalMaterial({
    name: 'HeadlightGlass',
    color: 0xf4f8ff,
    metalness: 0.1,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });

  const headlightDRL = new THREE.MeshStandardMaterial({
    name: 'HeadlightDRL',
    color: 0xf4f8ff,
    emissive: 0xdceeff,
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.1,
  });

  const taillightRed = new THREE.MeshStandardMaterial({
    name: 'TaillightRed',
    color: 0xa61318,
    emissive: 0xd41c1c,
    emissiveIntensity: 0.85,
    roughness: 0.14,
    metalness: 0.18,
  });

  const amberSignal = new THREE.MeshStandardMaterial({
    name: 'AmberSignal',
    color: 0xd97b14,
    emissive: 0xe68417,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.1,
  });

  const licensePlate = new THREE.MeshStandardMaterial({
    name: 'LicensePlate',
    color: 0xe4e6ea,
    roughness: 0.5,
    metalness: 0.08,
  });

  return {
    Paint: paint,
    PaintSecondary: paintSecondary,
    Cladding: cladding,
    Glass: glass,
    InteriorDark: interiorDark,
    TrimBlack: trimBlack,
    Chrome: chrome,
    RubberTire: rubberTire,
    RimMetal: rimMetal,
    BrakeDisc: brakeDisc,
    BrakeCaliper: brakeCaliper,
    HeadlightGlass: headlightGlass,
    HeadlightDRL: headlightDRL,
    TaillightRed: taillightRed,
    AmberSignal: amberSignal,
    LicensePlate: licensePlate,
  };
}

/** Disposes all Three.js materials created in a MaterialLibrary. */
export function disposeMaterialLibrary(lib: MaterialLibrary): void {
  for (const key of Object.keys(lib) as MaterialSlot[]) {
    lib[key].dispose();
  }
}
