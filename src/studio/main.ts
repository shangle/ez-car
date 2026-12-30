import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Pane } from 'tweakpane';
import {
  ARCHETYPE_IDS,
  PRESETS,
  countTriangles,
  generateCarWithResources,
  normalizeBlueprint,
  resolveBlueprint,
  type ArchetypeId,
  type CarBlueprint,
  type GenerateCarResult,
} from '../core';

type CameraViewName = 'front_3q' | 'side' | 'rear_3q' | 'front' | 'rear' | 'wheel_closeup';

interface StudioApi {
  ready: boolean;
  setPreset: (archetype: ArchetypeId, seed?: number) => void;
  setCameraView: (view: CameraViewName) => void;
  getStats: () => {
    archetype: string;
    seed: number;
    triangles: number;
    genMs: number;
    size: [number, number, number];
    minY: number;
  };
}

declare global {
  interface Window {
    __ezCarStudio?: StudioApi;
  }
}

// --- Renderer / Scene / Camera Setup ---
const container = document.getElementById('canvas-root') as HTMLDivElement;
const statsEl = document.getElementById('hud-stats') as HTMLDivElement;
const paneContainer = document.getElementById('pane-container') as HTMLDivElement;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1f242b);
scene.fog = new THREE.Fog(0x1f242b, 26, 68);

// Offline procedural studio softbox environment (zero network fetches)
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.85;

// Camera + OrbitControls
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.05, 180);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 0.8;
controls.maxDistance = 40;

// Studio lighting rig
const hemiLight = new THREE.HemisphereLight(0xdce6f5, 0x3b3f47, 0.55);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff8ef, 2.35);
keyLight.position.set(8, 12, 10);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.025;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x9ec0f0, 0.9);
rimLight.position.set(-9, 6, -10);
scene.add(rimLight);

// Matte studio cyclorama floor receiving soft shadows
const floorGeo = new THREE.CircleGeometry(60, 64);
floorGeo.rotateX(-Math.PI * 0.5);
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x2c313a,
  roughness: 0.92,
  metalness: 0.04,
});
const floorMesh = new THREE.Mesh(floorGeo, floorMat);
floorMesh.receiveShadow = true;
scene.add(floorMesh);

// Subtle meter reference grid
const grid = new THREE.GridHelper(32, 32, 0x434a57, 0x333944);
grid.position.y = 0.001;
scene.add(grid);

// --- Vehicle State ---
let currentArchetype: ArchetypeId = 'Sedan_Midsize';
let currentSeed = PRESETS[currentArchetype].seed;
let currentBp: CarBlueprint = resolveBlueprint(currentArchetype, currentSeed);
let currentResult: GenerateCarResult | null = null;
let currentStats = {
  archetype: currentArchetype as string,
  seed: currentSeed,
  triangles: 0,
  genMs: 0,
  size: [0, 0, 0] as [number, number, number],
  minY: 0,
};
let wireframeEnabled = false;
let currentView: CameraViewName = 'front_3q';

function fitShadowFrustum(box: THREE.Box3): void {
  const size = new THREE.Vector3();
  box.getSize(size);
  const extent = Math.max(4.5, Math.max(size.x, size.y, size.z) * 0.78);
  keyLight.shadow.camera.left = -extent;
  keyLight.shadow.camera.right = extent;
  keyLight.shadow.camera.top = extent;
  keyLight.shadow.camera.bottom = -extent;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 45;
  keyLight.shadow.camera.updateProjectionMatrix();
}

function setCameraView(view: CameraViewName): void {
  currentView = view;
  if (!currentResult) return;

  const box = new THREE.Box3().setFromObject(currentResult.group);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const maxDim = Math.max(size.x, size.y, size.z);
  const dist = (maxDim / (2 * Math.tan(fovRad * 0.5))) * 1.18;

  if (view === 'wheel_closeup') {
    const frontAxle = currentBp.chassis.axles[0];
    const target = new THREE.Vector3(
      frontAxle.track * 0.5 + 0.05,
      frontAxle.wheelRadius * 1.02,
      frontAxle.z,
    );
    const camOffset = new THREE.Vector3(frontAxle.wheelRadius * 4.4, frontAxle.wheelRadius * 0.9, frontAxle.wheelRadius * 2.2);
    controls.target.copy(target);
    camera.position.copy(target).add(camOffset);
    controls.update();
    renderer.render(scene, camera);
    return;
  }

  controls.target.copy(center);
  switch (view) {
    case 'side':
      camera.position.set(center.x + dist * 1.05, center.y + size.y * 0.12, center.z);
      break;
    case 'front':
      camera.position.set(center.x, center.y + size.y * 0.12, center.z + dist * 0.95);
      break;
    case 'rear':
      camera.position.set(center.x, center.y + size.y * 0.12, center.z - dist * 0.95);
      break;
    case 'rear_3q':
      camera.position.set(center.x + dist * 0.72, center.y + dist * 0.28, center.z - dist * 0.76);
      break;
    case 'front_3q':
    default:
      camera.position.set(center.x + dist * 0.76, center.y + dist * 0.28, center.z + dist * 0.78);
      break;
  }
  controls.update();
  renderer.render(scene, camera);
}

function applyWireframe(): void {
  if (!currentResult) return;
  currentResult.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = wireframeEnabled;
        }
      } else if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = wireframeEnabled;
      }
    }
  });
}

function rebuildVehicle(reframeCamera = false): void {
  normalizeBlueprint(currentBp);
  const t0 = performance.now();
  const next = generateCarWithResources(currentBp, { level: 0 });
  const genMs = performance.now() - t0;

  if (currentResult) {
    scene.remove(currentResult.group);
    currentResult.dispose();
  }
  currentResult = next;
  scene.add(next.group);
  applyWireframe();

  const box = new THREE.Box3().setFromObject(next.group);
  const size = new THREE.Vector3();
  box.getSize(size);
  fitShadowFrustum(box);

  const tris = countTriangles(next.group);
  currentStats = {
    archetype: currentBp.archetype,
    seed: currentBp.seed,
    triangles: tris,
    genMs: Math.round(genMs * 10) / 10,
    size: [
      Math.round(size.x * 100) / 100,
      Math.round(size.y * 100) / 100,
      Math.round(size.z * 100) / 100,
    ],
    minY: Math.round(box.min.y * 1000) / 1000,
  };

  statsEl.textContent = `${currentBp.archetype} · ${tris.toLocaleString()} tris · ${currentStats.genMs.toFixed(1)} ms · ${size.z.toFixed(2)}×${size.x.toFixed(2)}×${size.y.toFixed(2)} m`;

  if (reframeCamera) {
    setCameraView(currentView);
  } else {
    renderer.render(scene, camera);
  }
}

function exportGlb(): void {
  if (!currentResult) return;
  const exporter = new GLTFExporter();
  exporter.parse(
    currentResult.group,
    (result) => {
      if (result instanceof ArrayBuffer) {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ez-car-${currentBp.archetype}-${currentBp.seed}.glb`;
        a.click();
        URL.revokeObjectURL(url);
      }
    },
    (err) => console.error('GLTFExporter error:', err),
    { binary: true },
  );
}

// --- Tweakpane UI ---
const pane = new Pane({
  container: paneContainer,
  title: 'ez-car Studio (M1)',
});

const uiState = {
  archetype: currentArchetype as string,
  seed: currentSeed,
  wireframe: false,
};

const presetOptions: Record<string, string> = {};
for (const id of ARCHETYPE_IDS) {
  presetOptions[id] = id;
}

let paramBindingsRoot: ReturnType<typeof pane.addFolder> | null = null;

function buildDynamicFolders(): void {
  if (paramBindingsRoot) {
    pane.remove(paramBindingsRoot);
    paramBindingsRoot = null;
  }

  const root = pane.addFolder({ title: 'Parameters', expanded: true });
  paramBindingsRoot = root;

  const chassis = root.addFolder({ title: 'Chassis & Axles', expanded: true });
  chassis.addBinding(currentBp.chassis, 'length', { min: 3.0, max: 14.0, step: 0.02 }).on('change', () => rebuildVehicle(false));
  chassis.addBinding(currentBp.chassis, 'width', { min: 1.5, max: 2.7, step: 0.01 }).on('change', () => rebuildVehicle(false));
  chassis.addBinding(currentBp.chassis, 'wheelbase', { min: 2.0, max: 9.0, step: 0.02 }).on('change', () => rebuildVehicle(false));
  chassis.addBinding(currentBp.chassis, 'frontOverhang', { min: 0.4, max: 2.8, step: 0.02 }).on('change', () => rebuildVehicle(false));
  chassis.addBinding(currentBp.chassis, 'groundClearance', { min: 0.09, max: 0.55, step: 0.01 }).on('change', () => rebuildVehicle(false));
  chassis.addBinding(currentBp.chassis, 'rakeDeg', { min: -2, max: 3, step: 0.1 }).on('change', () => rebuildVehicle(false));

  const body = root.addFolder({ title: 'Body Proportions', expanded: false });
  body.addBinding(currentBp.body, 'hoodLength', { min: 0.2, max: 3.0, step: 0.02 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'cabinLength', { min: 1.0, max: 12.5, step: 0.02 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'beltlineHeightFront', { min: 0.65, max: 1.85, step: 0.01 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'beltlineHeightRear', { min: 0.65, max: 1.85, step: 0.01 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'roofHeight', { min: 1.15, max: 3.6, step: 0.01 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'sideBarrel', { min: 0, max: 0.16, step: 0.005 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'creaseSharpness', { min: 0, max: 1, step: 0.02 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'planTaperFront', { min: 0, max: 0.32, step: 0.01 }).on('change', () => rebuildVehicle(false));
  body.addBinding(currentBp.body, 'planTaperRear', { min: 0, max: 0.32, step: 0.01 }).on('change', () => rebuildVehicle(false));

  const gh = root.addFolder({ title: 'Greenhouse', expanded: false });
  gh.addBinding(currentBp.body, 'windshieldAngleDeg', { min: 25, max: 88, step: 1 }).on('change', () => rebuildVehicle(false));
  gh.addBinding(currentBp.body, 'rearGlassAngleDeg', { min: 20, max: 90, step: 1 }).on('change', () => rebuildVehicle(false));
  gh.addBinding(currentBp.body, 'tumblehomeDeg', { min: 0, max: 24, step: 0.5 }).on('change', () => rebuildVehicle(false));
  gh.addBinding(currentBp.body, 'roofArchCrown', { min: 0.01, max: 0.12, step: 0.005 }).on('change', () => rebuildVehicle(false));

  const arches = root.addFolder({ title: 'Wheel Arches', expanded: false });
  arches.addBinding(currentBp.body, 'archStyle', {
    options: { Circular: 'circular', Trapezoid: 'trapezoid', Squared: 'squared' },
  }).on('change', () => rebuildVehicle(false));
  arches.addBinding(currentBp.body, 'archClearance', { min: 0.03, max: 0.16, step: 0.005 }).on('change', () => rebuildVehicle(false));
  arches.addBinding(currentBp.body, 'flareWidth', { min: 0.01, max: 0.1, step: 0.005 }).on('change', () => rebuildVehicle(false));

  const wheels = root.addFolder({ title: 'Wheels', expanded: false });
  wheels.addBinding(currentBp.wheels, 'rimDiameterIn', { min: 13, max: 24, step: 0.5 }).on('change', () => rebuildVehicle(false));
  wheels.addBinding(currentBp.wheels, 'spokeCount', { min: 4, max: 16, step: 1 }).on('change', () => rebuildVehicle(false));
  wheels.addBinding(currentBp.wheels, 'spokeStyle', {
    options: {
      '5-Spoke': '5-spoke',
      'Y-Split': 'y-split',
      'Multi-Spoke': 'multi-spoke',
      'Steel Dish': 'steel-dish',
    },
  }).on('change', () => rebuildVehicle(false));

  const mats = root.addFolder({ title: 'Materials', expanded: false });
  mats.addBinding(currentBp.materials, 'paintHex').on('change', () => rebuildVehicle(false));
  mats.addBinding(currentBp.materials, 'paintFinish', {
    options: {
      Metallic: 'metallic-clearcoat',
      Solid: 'solid',
      Pearl: 'pearl',
      Matte: 'matte',
    },
  }).on('change', () => rebuildVehicle(false));
  mats.addBinding(currentBp.materials, 'rimFinish', {
    options: {
      Machined: 'machined-alloy',
      Silver: 'painted-silver',
      Black: 'gloss-black',
      Chrome: 'chrome',
      Steel: 'steel',
    },
  }).on('change', () => rebuildVehicle(false));
  mats.addBinding(currentBp.materials, 'windowTint', { min: 0.1, max: 0.9, step: 0.02 }).on('change', () => rebuildVehicle(false));
  mats.addBinding(currentBp.trim, 'cladding').on('change', () => rebuildVehicle(false));
}

function loadPreset(archetype: ArchetypeId, seed?: number): void {
  currentArchetype = archetype;
  currentSeed = seed ?? PRESETS[archetype].seed;
  uiState.archetype = archetype;
  uiState.seed = currentSeed;
  currentBp = resolveBlueprint(archetype, currentSeed);
  rebuildVehicle(true);
  buildDynamicFolders();
  pane.refresh();
}

pane.addBinding(uiState, 'archetype', {
  label: 'Preset',
  options: presetOptions,
}).on('change', (ev) => {
  loadPreset(ev.value as ArchetypeId);
});

pane.addBinding(uiState, 'seed', { label: 'Seed', step: 1 }).on('change', (ev) => {
  currentSeed = Math.trunc(ev.value);
  currentBp.seed = currentSeed;
  rebuildVehicle(false);
});

pane.addBinding(uiState, 'wireframe', { label: 'Wireframe' }).on('change', (ev) => {
  wireframeEnabled = ev.value;
  applyWireframe();
  renderer.render(scene, camera);
});

const camFolder = pane.addFolder({ title: 'Camera Views', expanded: true });
const viewButtons: Array<[string, CameraViewName]> = [
  ['Front 3/4', 'front_3q'],
  ['Side', 'side'],
  ['Rear 3/4', 'rear_3q'],
  ['Front', 'front'],
  ['Rear', 'rear'],
  ['Wheel Close-up', 'wheel_closeup'],
];
for (const [label, view] of viewButtons) {
  camFolder.addButton({ title: label }).on('click', () => setCameraView(view));
}

pane.addButton({ title: 'Export .GLB' }).on('click', exportGlb);

// --- Initial Build ---
loadPreset('Sedan_Midsize', 4201);

window.__ezCarStudio = {
  ready: true,
  setPreset: (archetype: ArchetypeId, seed?: number) => loadPreset(archetype, seed),
  setCameraView: (view: CameraViewName) => setCameraView(view),
  getStats: () => ({ ...currentStats }),
};

// --- Resize & Animation Loop ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate(): void {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
