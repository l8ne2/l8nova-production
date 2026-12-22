// Pourquoi la coque des bateaux est rouge — L8NOVA v1 (66.36 s = 1991 frames @ 30 FPS)
// Synced verbatim to words.json (242 words, speech 0.00 -> 65.78 s + 0.58 s hold).
// Features:
// - SmoothSplineCameraRig (7 plans cinématiques variés : dock, océan ouvert, sous-marin, comparaison, finale).
// - Océan GLSL procédural animé (vagues fBM, reflets solaires, écume blanche, zéro contour noir).
// - Vrais assets .glb du kit (ship-large.glb, boat-row-small.glb, structure-platform-dock.glb, barrel.glb, shipping-container-a/b/c.glb).
// - 3 séquences visuelles fortes :
//   1) Coque ROUGE propre peinte sur le quai (capitaine + pinceau + seau rouge) vs armateur furieux.
//   2) Course en mer : navire GRIS rapide puis couvert de bernacles/algues qui fument noir.
//   3) Coupe sous-marine propre : oxyde de cuivre (coque rouge propre) vs coque grise envahie.
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { movingHold } from "../core/camera-rig";
import { SmoothSplineCameraRig, SmoothShotDef } from "../core/smooth-camera";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, fxBurst, fxBulb, fxRing, fxStars } from "../core/toon";
import { popReact } from "../core/acting";
import { loadToonGlb } from "../core/glb-loader";

const FPS = 30;
const TOTAL_FRAMES = 1991; // 66.36 s

// ---- Cast ----
const CAPTAIN: Outfit = createOutfit({
  jacket: "#1f477a",
  pants: "#222938",
  boots: "#16161c",
  hair: "#4d3527",
  skin: "#ffe9d6",
  buttons: "#ffd452",
});

const OWNER: Outfit = createOutfit({
  jacket: "#8f2f2b",
  pants: "#27242c",
  boots: "#19181f",
  hat: "hair",
  hair: "#8e96a4",
  skin: "#fff0de",
  buttons: "#f0d47e",
  build: "stout",
});

const RIVAL: Outfit = createOutfit({
  jacket: "#4f5e6e",
  pants: "#1f252e",
  boots: "#17171c",
  hat: "hair",
  hair: "#25242c",
  skin: "#f3d1b7",
  buttons: "#d0dce8",
});

// ---- Procedural CanvasTextures ----
function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}

function texFrom(c: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}

function woodPlankTex(rx = 4, ry = 4): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#9e7348"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#6e4c2d"; g.lineWidth = 5;
  for (let y = 0; y < 256; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
  }
  return texFrom(c, rx, ry);
}

function radialGlowTex(inner = "#ffffff", mid = "rgba(255,255,255,0.45)", outer = "rgba(255,255,255,0)"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 122);
  grad.addColorStop(0.0, inner);
  grad.addColorStop(0.45, mid);
  grad.addColorStop(1.0, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- Procedural GLSL Ocean Shader (rolling waves + shimmering highlights + white foam) ----
const OCEAN_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vWave;
  uniform float uTime;
  void main() {
    vUv = uv;
    vec3 pos = position;
    float w1 = sin(pos.x * 0.65 + uTime * 1.9) * 0.14;
    float w2 = cos(pos.y * 0.85 - uTime * 1.5 + pos.x * 0.3) * 0.10;
    float w3 = sin((pos.x + pos.y) * 1.4 + uTime * 2.6) * 0.04;
    vWave = w1 + w2 + w3;
    pos.z += vWave;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const OCEAN_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vWave;
  uniform float uTime;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv * vec2(10.0, 8.0);
    float n = noise(uv + vec2(uTime * 0.45, -uTime * 0.25)) * 0.6
            + noise(uv * 2.3 - vec2(uTime * 0.3, uTime * 0.35)) * 0.4;

    vec3 deepBlue = vec3(0.06, 0.29, 0.56);
    vec3 midTeal  = vec3(0.10, 0.50, 0.74);
    vec3 crest    = vec3(0.32, 0.76, 0.90);
    vec3 foamCol  = vec3(0.95, 0.98, 1.00);

    float h = clamp(vWave * 2.2 + 0.5 + (n - 0.5) * 0.35, 0.0, 1.0);
    vec3 col = mix(deepBlue, midTeal, smoothstep(0.15, 0.60, h));
    col = mix(col, crest, smoothstep(0.60, 0.85, h));

    float foam = smoothstep(0.80, 0.94, h + (n - 0.5) * 0.18);
    col = mix(col, foamCol, foam * 0.75);

    gl_FragColor = vec4(col, 0.93);
  }
`;

function makeOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT,
    fragmentShader: OCEAN_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function addGlb(
  parent: THREE.Group,
  url: string,
  height: number,
  pos: [number, number, number],
  rotY = 0,
  maxDim?: number,
) {
  loadToonGlb(url, { height, pos, rot: [0, rotY, 0] })
    .then((m) => {
      if (maxDim) {
        const b = new THREE.Box3().setFromObject(m);
        const sz = new THREE.Vector3();
        b.getSize(sz);
        const largest = Math.max(sz.x, sz.y, sz.z);
        if (largest > maxDim) m.scale.multiplyScalar(maxDim / largest);
      }
      parent.add(m);
    })
    .catch(() => { /* silent fallback */ });
}

/** Stylized cargo ship with unmistakable lower hull color (crimson red vs clean grey) + optional barnacles/seaweed. */
function buildCargoShip(lowerColor: string, upperColor = "#2c3d52", withBarnacles = false): {
  group: THREE.Group;
  fouling?: THREE.Group;
  smokePuffs: { sp: THREE.Sprite; seed: number }[];
} {
  const g = new THREE.Group();

  // Lower submerged hull (THE star of the story!)
  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.85, 1.45),
    new THREE.MeshLambertMaterial({ color: lowerColor }),
  );
  lower.position.set(0, 0.42, 0);

  // Tapered bow (front) matching lower color
  const bowLower = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 1.15, 4),
    new THREE.MeshLambertMaterial({ color: lowerColor }),
  );
  bowLower.rotation.z = -Math.PI / 2;
  bowLower.rotation.x = Math.PI / 4;
  bowLower.scale.set(0.62, 1.0, 0.88);
  bowLower.position.set(2.35, 0.42, 0);

  // White waterline stripe separating submerged painted hull & upper hull
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(3.86, 0.08, 1.48),
    new THREE.MeshBasicMaterial({ color: "#f6f8fb" }),
  );
  stripe.position.set(0, 0.86, 0);

  // Upper freeboard hull
  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(3.82, 0.72, 1.46),
    new THREE.MeshLambertMaterial({ color: upperColor }),
  );
  upper.position.set(0, 1.24, 0);

  // Bridge / wheelhouse
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 1.05, 1.12),
    new THREE.MeshLambertMaterial({ color: "#f0f3f7" }),
  );
  bridge.position.set(-1.15, 2.08, 0);
  const windowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.24, 0.92),
    new THREE.MeshBasicMaterial({ color: "#2d4b6e" }),
  );
  windowStrip.position.set(-1.15, 2.34, 0);

  // Smokestack
  const stack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.72, 12),
    new THREE.MeshLambertMaterial({ color: lowerColor }),
  );
  stack.position.set(-1.15, 2.86, 0);

  // Colorful containers on deck
  const cColors = ["#e07a2c", "#2d8a68", "#d94343"];
  for (let i = 0; i < 3; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.46, 1.04),
      new THREE.MeshLambertMaterial({ color: cColors[i] }),
    );
    box.position.set(-0.08 + i * 0.74, 1.83, 0);
    g.add(box);
  }

  g.add(lower, bowLower, stripe, upper, bridge, windowStrip, stack);

  // Optional 3D barnacles, algae & slime clinging to the grey hull
  let fouling: THREE.Group | undefined;
  if (withBarnacles) {
    fouling = new THREE.Group();
    const bMat = new THREE.MeshLambertMaterial({ color: "#d5ccb8" });
    const aMat = new THREE.MeshLambertMaterial({ color: "#3d7a42" });
    let s = 17;
    const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 42; i++) {
      const bx = -1.7 + r() * 3.5;
      const by = 0.08 + r() * 0.72;
      const bz = (i % 2 === 0 ? 1 : -1) * (0.74 + r() * 0.08);
      const isAlgae = i % 3 === 0;
      const mesh = isAlgae
        ? new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34 + r() * 0.24, 5), aMat)
        : new THREE.Mesh(new THREE.ConeGeometry(0.09 + r() * 0.05, 0.11 + r() * 0.06, 6), bMat);
      if (isAlgae) mesh.rotation.z = Math.PI + (r() - 0.5) * 0.45;
      else mesh.rotation.x = i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
      mesh.position.set(bx, by, bz);
      fouling.add(mesh);
    }
    g.add(fouling);
  }

  // Smokestack exhaust puffs (dark when struggling!)
  const puffTex = radialGlowTex("rgba(75,70,74,0.85)", "rgba(55,52,56,0.45)", "rgba(40,38,42,0)");
  const smokePuffs: { sp: THREE.Sprite; seed: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: puffTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.0,
    }));
    sp.position.set(-1.15, 3.25, 0);
    g.add(sp);
    smokePuffs.push({ sp, seed: i * 0.125 });
  }

  return { group: g, fouling, smokePuffs };
}

/** Paint bucket + brush prop on the dock beside Captain. */
function buildPaintProp(): THREE.Group {
  const g = new THREE.Group();
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.16, 0.34, 14),
    new THREE.MeshLambertMaterial({ color: "#d93636" }),
  );
  bucket.position.set(0, 0.17, 0);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.025, 8, 16),
    new THREE.MeshLambertMaterial({ color: "#cfd6e0" }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.34, 0);
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8),
    new THREE.MeshLambertMaterial({ color: "#7a5230" }),
  );
  handle.position.set(0.08, 0.46, 0);
  handle.rotation.z = -0.35;
  g.add(bucket, rim, handle);
  return g;
}

// ---- 7 Plans cinématiques variés (PCHIP + lissage gaussien + bank° + cuts francs) ----
const CAM_SHOTS: SmoothShotDef[] = [
  {
    name: "dock_hook",
    start: 0.0,
    sd: 0.20,
    keys: [
      { t: 0.0, pos: [-0.85, 1.55, 4.95], look: [-0.25, 1.05, 0.15], fov: 44, bank: 1.2 },
      { t: 4.1, pos: [0.45, 1.65, 5.55], look: [-0.15, 0.85, 0.0], fov: 46, bank: -1.5 },
      { t: 7.69, pos: [0.55, 1.15, 4.65], look: [-0.15, 0.45, 0.0], fov: 44, bank: 0.0 },
    ],
  },
  {
    name: "owner_angry",
    start: 7.7,
    sd: 0.18,
    keys: [
      { t: 7.7, pos: [1.95, 1.48, 3.85], look: [1.85, 1.12, 0.65], fov: 41, bank: 2.4 },
      { t: 11.2, pos: [1.75, 1.45, 3.55], look: [1.82, 1.12, 0.65], fov: 40, bank: -0.8 },
      { t: 14.43, pos: [1.65, 1.55, 4.05], look: [1.65, 1.12, 0.65], fov: 42, bank: 0.0 },
    ],
  },
  {
    name: "ocean_race",
    start: 14.44,
    sd: 0.22,
    keys: [
      { t: 14.44, pos: [1.65, 2.35, 7.65], look: [0.2, 0.95, -0.5], fov: 48, bank: -2.2 },
      { t: 19.0, pos: [0.25, 2.05, 6.85], look: [0.55, 0.95, -0.4], fov: 46, bank: 1.5 },
      { t: 23.23, pos: [-0.65, 1.95, 6.55], look: [0.45, 0.95, -0.2], fov: 46, bank: 0.0 },
    ],
  },
  {
    name: "underwater_fouling",
    start: 23.24,
    sd: 0.22,
    keys: [
      { t: 23.24, pos: [0.25, 0.85, 7.15], look: [0.0, 0.65, 0.0], fov: 48, bank: -1.4 },
      { t: 29.5, pos: [-0.25, 0.78, 6.45], look: [0.0, 0.60, 0.0], fov: 46, bank: 1.0 },
      { t: 35.35, pos: [0.15, 0.82, 6.75], look: [0.0, 0.62, 0.0], fov: 47, bank: 0.0 },
    ],
  },
  {
    name: "rival_panic",
    start: 35.36,
    sd: 0.18,
    keys: [
      { t: 35.36, pos: [0.55, 2.25, 4.85], look: [0.15, 1.45, 0.0], fov: 43, bank: 2.8 },
      { t: 40.67, pos: [0.25, 2.15, 4.55], look: [0.05, 1.40, 0.0], fov: 42, bank: 0.0 },
    ],
  },
  {
    name: "copper_compare",
    start: 40.68,
    sd: 0.22,
    keys: [
      { t: 40.68, pos: [0.0, 1.15, 8.25], look: [0.0, 0.68, 0.0], fov: 48, bank: -1.0 },
      { t: 46.8, pos: [0.0, 1.05, 7.35], look: [0.0, 0.65, 0.0], fov: 46, bank: 0.6 },
      { t: 52.67, pos: [0.0, 1.10, 7.85], look: [0.0, 0.65, 0.0], fov: 47, bank: 0.0 },
    ],
  },
  {
    name: "dock_finale",
    start: 52.68,
    sd: 0.22,
    keys: [
      { t: 52.68, pos: [0.35, 1.68, 5.75], look: [-0.15, 0.95, 0.0], fov: 46, bank: -1.6 },
      { t: 59.5, pos: [-0.45, 1.42, 4.55], look: [-0.45, 0.92, 0.25], fov: 42, bank: 0.8 },
      { t: 62.6, pos: [-0.75, 1.38, 3.65], look: [-0.72, 1.02, 0.55], fov: 39, bank: 0.0 },
      { t: 66.36, pos: [-0.78, 1.36, 3.45], look: [-0.72, 1.02, 0.55], fov: 38, bank: 0.5 },
    ],
  },
];

class CoqueRougeV1Scene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = FPS;
  readonly totalFrames = TOTAL_FRAMES;

  private sky!: ReturnType<typeof createSkyDome>;
  private sunDisc!: THREE.Mesh;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private fill!: THREE.PointLight;
  private cast!: CastRenderer;
  private camRig = new SmoothSplineCameraRig(CAM_SHOTS, FPS, 0.01);
  private camRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private dockSet!: THREE.Group;
  private oceanSet!: THREE.Group;
  private underwaterSet!: THREE.Group;
  private compareSet!: THREE.Group;

  private oceanMatDock!: THREE.ShaderMaterial;
  private oceanMatRace!: THREE.ShaderMaterial;
  private heroRedShipDock!: ReturnType<typeof buildCargoShip>;
  private raceRedShip!: ReturnType<typeof buildCargoShip>;
  private raceGreyShip!: ReturnType<typeof buildCargoShip>;
  private underGreyShip!: ReturnType<typeof buildCargoShip>;

  init(scene: THREE.Scene) {
    this.camRig.logMetrics();

    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.sun = new THREE.DirectionalLight("#fff6e3", 3.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight("#eef7ff", "#6e8399", 1.25);
    scene.add(this.hemi);
    this.fill = new THREE.PointLight("#fff3dc", 2.0, 24, 1.1);
    this.fill.position.set(0, 3.6, 3.2);
    scene.add(this.fill);

    this.cast = new CastRenderer(scene);

    // ==================== SET 1: HARBOR DOCK (0-14.4s & 52.7-66.36s) ====================
    this.dockSet = new THREE.Group();
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(12.0, 0.55, 3.6),
      new THREE.MeshLambertMaterial({ map: woodPlankTex(6, 2) }),
    );
    pier.position.set(0.5, 0.0, 1.65);
    this.dockSet.add(pier);

    this.oceanMatDock = makeOceanMaterial();
    const dockWater = new THREE.Mesh(new THREE.PlaneGeometry(44, 30, 36, 24), this.oceanMatDock);
    dockWater.rotation.x = -Math.PI / 2;
    dockWater.position.set(0, 0.02, -3.5);
    this.dockSet.add(dockWater);

    this.heroRedShipDock = buildCargoShip("#c92a2a", "#263a52", false);
    this.heroRedShipDock.group.position.set(-0.25, 0.35, -1.65);
    this.dockSet.add(this.heroRedShipDock.group);

    const paintProp = buildPaintProp();
    paintProp.position.set(-0.25, 0.28, 0.65);
    this.dockSet.add(paintProp);

    // Verified .glb harbor props!
    addGlb(this.dockSet, "/kits/city/shipping-container-a.glb", 1.35, [3.15, 0.28, 0.55], 0.15, 2.8);
    addGlb(this.dockSet, "/kits/city/shipping-container-b.glb", 1.35, [3.55, 0.28, -0.55], 0.05, 2.8);
    addGlb(this.dockSet, "/kits/pirates/barrel.glb", 0.58, [1.15, 0.28, 0.25], 0, 0.7);
    addGlb(this.dockSet, "/kits/pirates/barrel.glb", 0.58, [1.55, 0.28, 0.42], 0.4, 0.7);
    addGlb(this.dockSet, "/kits/pirates/boat-row-small.glb", 0.55, [-3.4, 0.02, -0.8], 0.4, 1.8);
    addGlb(this.dockSet, "/kits/pirates/structure-platform-dock.glb", 1.15, [-3.8, 0.0, 1.5], 0, 2.6);
    addGlb(this.dockSet, "/kits/pirates/ship-large.glb", 3.2, [5.8, 0.0, -7.2], -0.4, 5.2);
    scene.add(this.dockSet);

    // ==================== SET 2: OPEN OCEAN RACE (14.44-23.23s & 35.36-40.67s) ====================
    this.oceanSet = new THREE.Group();
    this.oceanMatRace = makeOceanMaterial();
    const raceWater = new THREE.Mesh(new THREE.PlaneGeometry(52, 36, 42, 28), this.oceanMatRace);
    raceWater.rotation.x = -Math.PI / 2;
    raceWater.position.set(0, 0.0, -1.0);
    this.oceanSet.add(raceWater);

    this.raceRedShip = buildCargoShip("#c92a2a", "#263a52", false);
    this.raceRedShip.group.position.set(-2.35, -0.35, -1.85);
    this.raceGreyShip = buildCargoShip("#7d8794", "#3b4859", true);
    this.raceGreyShip.group.position.set(0.35, -0.35, 0.0);
    this.oceanSet.add(this.raceRedShip.group, this.raceGreyShip.group);
    scene.add(this.oceanSet);

    // ==================== SET 3: UNDERWATER FOULING (23.24-35.35s) ====================
    this.underwaterSet = new THREE.Group();
    const seaFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 18),
      new THREE.MeshLambertMaterial({ color: "#b59d6f" }),
    );
    seaFloor.rotation.x = -Math.PI / 2;
    seaFloor.position.y = -1.65;
    const uwBack = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 12),
      new THREE.MeshBasicMaterial({ color: "#156d8c" }),
    );
    uwBack.position.set(0, 1.5, -4.5);
    this.underwaterSet.add(seaFloor, uwBack);

    this.underGreyShip = buildCargoShip("#7d8794", "#3b4859", true);
    this.underGreyShip.group.position.set(0, 0.0, 0);
    this.underwaterSet.add(this.underGreyShip.group);
    scene.add(this.underwaterSet);

    // ==================== SET 4: SPLIT COPPER COMPARE (40.68-52.67s) ====================
    this.compareSet = new THREE.Group();
    const cmpBack = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 12),
      new THREE.MeshBasicMaterial({ color: "#196f8f" }),
    );
    cmpBack.position.set(0, 1.5, -4.2);
    this.compareSet.add(cmpBack);

    // Side-by-side miniature ships: CLEAN red copper hull (top/left) vs FOULED grey hull (bottom/right)
    const cleanMini = buildCargoShip("#c92a2a", "#263a52", false);
    cleanMini.group.scale.setScalar(0.72);
    cleanMini.group.position.set(0.0, 1.35, 0.0);

    const dirtyMini = buildCargoShip("#7d8794", "#3b4859", true);
    dirtyMini.group.scale.setScalar(0.72);
    dirtyMini.group.position.set(0.0, -0.78, 0.0);
    this.compareSet.add(cleanMini.group, dirtyMini.group);
    scene.add(this.compareSet);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const inDock = t < 14.44 || t >= 52.68;
    const inRace = (t >= 14.44 && t < 23.24) || (t >= 35.36 && t < 40.68);
    const inUnderwater = t >= 23.24 && t < 35.36;
    const inCompare = t >= 40.68 && t < 52.68;

    this.dockSet.visible = inDock;
    this.oceanSet.visible = inRace;
    this.underwaterSet.visible = inUnderwater;
    this.compareSet.visible = inCompare;

    const light: LightKey = inUnderwater || inCompare ? "day" : t >= 52.68 ? "golden" : "day";
    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    if (inUnderwater) {
      scene.background = new THREE.Color("#136b8a");
      this.hemi.intensity = 1.3;
    } else if (inCompare) {
      scene.background = new THREE.Color("#196f8f");
      this.hemi.intensity = 1.35;
    } else if (t >= 52.68) {
      scene.background = new THREE.Color("#f0cb98");
      this.hemi.intensity = 1.25;
    } else {
      scene.background = new THREE.Color("#bce3fa");
      this.hemi.intensity = 1.25;
    }

    this.oceanMatDock.uniforms.uTime.value = t;
    this.oceanMatRace.uniforms.uTime.value = t;

    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);

    if (inDock) {
      // Ship bobs gently; sits lower when showing cargo load gauge at 58s+!
      const loadedDrop = t >= 58.5 ? Math.min(0.45, (t - 58.5) * 0.25) : 0.0;
      this.heroRedShipDock.group.position.y = 0.35 - loadedDrop + Math.sin(t * 2.1) * 0.05;

      // Captain on the left pier beside paint bucket
      placeCharacter(stage, {
        id: "captain", seed: 1, outfit: CAPTAIN, x: -0.78 + h1.driftX, y: 0.28, z: 0.62,
        scale: h1.sy, dirX: 0.25, dirZ: 1,
        expr: t >= 52.68 ? "grin" : "smile",
        front: { mode: "stand", wave: t >= 62.6 ? 0.6 : 0.35, headTilt: h1.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);

      // Angry owner cleanly separated on the right pier (x = 1.85)
      if (t >= 7.5 && t < 14.44) {
        const oPop = popReact(t, 8.2, 0.35, 1.15);
        placeCharacter(stage, {
          id: "owner", seed: 2, outfit: OWNER, x: 1.85 + h2.driftX, y: 0.28, z: 0.65,
          scale: h2.sy * oPop.sy, dirX: -0.3, dirZ: 1,
          expr: "shock",
          front: { mode: "stand", wave: 0.92, headTilt: h2.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      }

      if (t >= 62.6) {
        stage.fx.push({ key: "endRing", cw: 200, ch: 200, draw: (p) => fxRing(p, (t - 62.6) % 1.0), x: -0.78, y: 1.48, z: 0.62, w: 0.85, h: 0.85 });
      }
    } else if (inRace) {
      const struggling = t >= 35.36;
      const greyX = struggling ? 0.05 : -0.35 + ((t - 14.44) / 8.8) * 1.45;
      const redX = struggling ? 1.85 : -2.65 + ((t - 14.44) / 8.8) * 1.15;

      this.raceGreyShip.group.position.set(greyX, -0.35 + Math.sin(t * 2.5) * 0.06, 0.0);
      this.raceRedShip.group.position.set(redX, -0.35 + Math.cos(t * 2.2) * 0.05, -1.85);
      if (this.raceGreyShip.fouling) this.raceGreyShip.fouling.visible = struggling;

      // Dark smoke puffs when rival's engine screams!
      for (const { sp, seed } of this.raceGreyShip.smokePuffs) {
        if (!struggling) {
          sp.material.opacity = 0;
          continue;
        }
        const cycle = (t * 0.85 + seed) % 1.0;
        sp.position.set(-1.15 + Math.sin(t * 4 + seed * 6) * 0.25 - cycle * 0.85, 3.25 + cycle * 1.85, 0);
        const sc = 0.55 + cycle * 1.15;
        sp.scale.set(sc, sc, 1);
        sp.material.opacity = Math.sin(cycle * Math.PI) * 0.78;
      }

      placeCharacter(stage, {
        id: "rival", seed: 3, outfit: RIVAL, x: greyX + 0.66, y: 1.62, z: 0.55,
        scale: 0.88 * h2.sy, dirX: 0.2, dirZ: 1,
        expr: struggling ? "shock" : "laugh",
        front: { mode: "stand", wave: struggling ? 0.95 : 0.45, headTilt: h2.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
    } else if (inUnderwater) {
      const grow = Math.min(1, Math.max(0.05, (t - 23.24) / 7.5));
      if (this.underGreyShip.fouling) {
        this.underGreyShip.fouling.visible = true;
        this.underGreyShip.fouling.scale.setScalar(0.35 + grow * 0.85);
      }
      this.underGreyShip.group.position.y = Math.sin(t * 1.6) * 0.06;
      if (t >= 34.4 && t < 35.3) {
        stage.fx.push({ key: "dragBurst", cw: 220, ch: 220, draw: (p) => fxBurst(p, (t - 34.4) % 0.8, "#ff6b4a", 9, 20, 88), x: 0.0, y: 0.55, z: 0.9, w: 1.0, h: 1.0 });
      }
    } else if (inCompare) {
      if (t >= 45.2 && t < 48.0) {
        stage.fx.push({ key: "copperBulb", cw: 200, ch: 200, draw: (p) => fxBulb(p, (t - 45.2) % 1.0), x: 0.0, y: 2.92, z: 0.4, w: 0.72, h: 0.72 });
      }
      if (t >= 48.5) {
        stage.fx.push({ key: "cmpStars", cw: 200, ch: 200, draw: (p) => fxStars(p, (t - 48.5) % 1.0), x: 0.0, y: 1.85, z: 0.85, w: 0.78, h: 0.78 });
      }
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: 2.5, focus: [0.0, 0.9, 0.0] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new CoqueRougeV1Scene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);
