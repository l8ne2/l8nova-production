// Heimaey 1973 : refroidir un volcan avec l'océan — L8NOVA v2 (41.72 s = 1252 frames @ 30 FPS)
// Fixed from 5-still QA:
// 1) Flame sprites (zero black rectangle outline boxes from post-process edge pass!).
// 2) Dock pilings lowered cleanly beneath the wooden deck.
// 3) Physicist, Captain & Firefighter all cleanly separated on the wooden dock (never inside lava/wall).
// 4) Organic layered lava lobes + richer molten orange/crimson/gold GLSL cracks.
// 5) Water droplets switched to sleek outline-free Sprites (zero chunky black-outlined balls) + wider shot 06.
// 6) Finale framing centers both celebrating characters + basalt breakwater wall + harbor.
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
const TOTAL_FRAMES = 1252; // 41.72 s

// ---- Cast ----
const PHYSICIST: Outfit = createOutfit({
  jacket: "#2c5a7a",
  pants: "#232533",
  boots: "#16161e",
  hair: "#5b483d",
  skin: "#ffe8d4",
  buttons: "#d9e4ec",
});

const FIREFIGHTER: Outfit = createOutfit({
  jacket: "#c9382b",
  pants: "#2a2430",
  boots: "#17151c",
  hat: "hair",
  hair: "#f2c12e",
  skin: "#f6d4bc",
  buttons: "#ffd95e",
  build: "stout",
});

const CAPTAIN: Outfit = createOutfit({
  jacket: "#1f477a",
  pants: "#222938",
  boots: "#16161c",
  hair: "#3c2a21",
  skin: "#ffe9d6",
  buttons: "#ffd452",
});

// ---- Procedural CanvasTextures ----
function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function texFrom(c: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}

function woodPlankTex(rx = 5, ry = 3): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#946941";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#5f3f24";
  g.lineWidth = 5;
  for (let y = 0; y < 256; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  return texFrom(c, rx, ry);
}

function basaltTex(rx = 3, ry = 2): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#312d3d";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = (i * 73) % 256;
    const y = (i * 131) % 256;
    const r = 8 + (i % 16);
    g.fillStyle = i % 3 === 0 ? "#464159" : "#221f2e";
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // Subtle white sea-salt deposits
  g.fillStyle = "rgba(225,235,245,0.28)";
  for (let i = 0; i < 18; i++) {
    g.beginPath();
    g.arc((i * 97) % 256, (i * 53) % 256, 6 + (i % 9), 0, Math.PI * 2);
    g.fill();
  }
  return texFrom(c, rx, ry);
}

function radialGlowTex(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const [c, g] = mkCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, inner);
  grad.addColorStop(0.45, mid);
  grad.addColorStop(1.0, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return texFrom(c, 1, 1);
}

function flamePlumeTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(128, 192);
  const grad = g.createRadialGradient(64, 138, 10, 64, 96, 86);
  grad.addColorStop(0.0, "rgba(255, 245, 150, 1.0)");
  grad.addColorStop(0.32, "rgba(255, 145, 35, 0.92)");
  grad.addColorStop(0.68, "rgba(220, 48, 22, 0.55)");
  grad.addColorStop(1.0, "rgba(180, 20, 10, 0.0)");
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(64, 112, 48, 76, 0, 0, Math.PI * 2);
  g.fill();
  return texFrom(c, 1, 1);
}

// ---- GLSL Shaders ----
function createOceanShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDay: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.55 + uTime * 1.45) * 0.10;
        float w2 = cos(p.y * 0.45 - uTime * 1.15) * 0.08;
        p.z += w1 + w2;
        vWave = w1 + w2;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDay;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vec3 nightDeep = vec3(0.08, 0.24, 0.42);
        vec3 nightTop  = vec3(0.18, 0.52, 0.72);
        vec3 dayDeep   = vec3(0.08, 0.36, 0.60);
        vec3 dayTop    = vec3(0.25, 0.70, 0.88);
        vec3 deep = mix(nightDeep, dayDeep, uDay);
        vec3 shallow = mix(nightTop, dayTop, uDay);
        float f = smoothstep(-0.14, 0.14, vWave);
        vec3 col = mix(deep, shallow, f);
        float foam = smoothstep(0.105, 0.16, vWave + sin(vUv.x * 28.0 + uTime * 2.2) * 0.03);
        col = mix(col, vec3(0.92, 0.96, 1.0), foam * 0.65);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createLavaShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCool: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uCool;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float flow = (1.0 - uCool * 0.85);
        float h = sin(p.x * 1.1 - uTime * 1.2 * flow) * 0.06 + cos(p.z * 0.9 + uTime * 0.8 * flow) * 0.05;
        p.y += h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCool;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec2 uv = vUv * 4.2 - vec2(uTime * 0.18 * (1.0 - uCool * 0.9), 0.0);
        float n = fbm(uv);
        float n2 = fbm(uv * 1.8 + vec2(uTime * 0.09, -uTime * 0.07));
        float crack = smoothstep(0.20, 0.72, n * 0.65 + n2 * 0.50);

        vec3 crust   = vec3(0.20, 0.11, 0.18);
        vec3 crimson = vec3(0.86, 0.14, 0.06);
        vec3 orange  = vec3(1.00, 0.44, 0.07);
        vec3 gold    = vec3(1.00, 0.90, 0.34);

        vec3 hotCol = mix(crust, crimson, smoothstep(0.10, 0.36, crack));
        hotCol = mix(hotCol, orange, smoothstep(0.35, 0.60, crack));
        hotCol = mix(hotCol, gold, smoothstep(0.60, 0.88, crack));

        float salt = smoothstep(0.64, 0.80, fbm(vUv * 8.0 + vec2(2.3, 1.7)));
        vec3 coldCol = mix(vec3(0.20, 0.18, 0.27), vec3(0.86, 0.91, 0.96), salt * 0.65);

        vec3 col = mix(hotCol, coldCol, smoothstep(0.0, 1.0, uCool));
        col += vec3(0.95, 0.32, 0.05) * (1.0 - uCool) * 0.24 * crack;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function safeGlb(url: string, height: number, pos: [number, number, number], rotY = 0): THREE.Object3D {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  g.rotation.y = rotY;
  loadToonGlb(url, { height, pos: [0, 0, 0], rot: [0, 0, 0] })
    .then((obj) => {
      if (obj) g.add(obj);
    })
    .catch(() => {});
  return g;
}

function buildFishingBoat(hullColor = "#1f477a", stripeColor = "#f4f6f9"): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshToonMaterial({ color: hullColor });
  const redBottomMat = new THREE.MeshToonMaterial({ color: "#b52520" });
  const stripeMat = new THREE.MeshToonMaterial({ color: stripeColor });
  const cabinMat = new THREE.MeshToonMaterial({ color: "#eceff4" });
  const roofMat = new THREE.MeshToonMaterial({ color: "#c93b2e" });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 1.0), hullMat);
  hull.position.set(0, 0.32, 0);
  g.add(hull);

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.28, 1.02), redBottomMat);
  bottom.position.set(0, 0.08, 0);
  g.add(bottom);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.08, 1.04), stripeMat);
  stripe.position.set(0, 0.24, 0);
  g.add(stripe);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.9, 4), hullMat);
  bow.rotation.set(0, Math.PI / 4, -Math.PI / 2);
  bow.scale.set(0.65, 1.0, 1.0);
  bow.position.set(1.7, 0.32, 0);
  g.add(bow);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.76), cabinMat);
  cabin.position.set(-0.55, 0.96, 0);
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.82), roofMat);
  roof.position.set(-0.55, 1.38, 0);
  g.add(roof);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 8), cabinMat);
  mast.position.set(0.45, 1.15, 0);
  g.add(mast);

  return g;
}

// ---- SmoothSplineCameraRig v2 Shots (ALL single-bell + continuous micro-push!) ----
const CAM_SHOTS: SmoothShotDef[] = [
  {
    name: "01_hook_eruption",
    start: 0.0,
    easeMode: "bell",
    microPushPerFrame: 0.0012,
    driftPerSec: [0.05, 0.02, -0.09],
    keys: [
      { t: 0.0, pos: [-1.4, 2.35, 9.6], look: [0.4, 1.9, -2.5], fov: 46, bank: -1.0 },
      { t: 5.9, pos: [0.2, 2.1, 7.2], look: [0.6, 1.95, -2.2], fov: 42, bank: 0.8 },
    ],
  },
  {
    name: "02_lava_to_harbor",
    start: 5.95,
    easeMode: "bell",
    microPushPerFrame: 0.0010,
    driftPerSec: [0.08, -0.02, -0.06],
    keys: [
      { t: 5.95, pos: [-3.1, 3.7, 9.2], look: [1.3, 0.95, -1.0], fov: 47, bank: 1.3 },
      { t: 8.2, pos: [-1.0, 2.85, 7.5], look: [1.1, 0.95, -0.8], fov: 43, bank: 0.0 },
    ],
  },
  {
    name: "03_worried_dock",
    start: 8.25,
    easeMode: "bell",
    microPushPerFrame: 0.0011,
    driftPerSec: [0.04, 0.01, -0.05],
    keys: [
      { t: 8.25, pos: [-2.4, 1.65, 5.4], look: [-1.1, 1.35, 0.8], fov: 40, bank: -0.6 },
      { t: 10.4, pos: [-1.5, 1.55, 4.6], look: [-0.9, 1.38, 0.7], fov: 38, bank: 0.4 },
    ],
  },
  {
    name: "04_crazy_idea",
    start: 10.45,
    easeMode: "bell",
    microPushPerFrame: 0.0012,
    driftPerSec: [-0.04, 0.02, -0.06],
    keys: [
      { t: 10.45, pos: [0.1, 1.75, 5.9], look: [-0.65, 1.5, 0.95], fov: 42, bank: 0.7 },
      { t: 14.8, pos: [-0.5, 1.68, 4.9], look: [-0.65, 1.55, 0.85], fov: 39, bank: -0.4 },
    ],
  },
  {
    name: "05_deploy_pumps",
    start: 14.85,
    easeMode: "bell",
    microPushPerFrame: 0.0011,
    driftPerSec: [0.07, 0.0, -0.05],
    keys: [
      { t: 14.85, pos: [-2.9, 2.35, 7.9], look: [0.4, 1.15, -0.3], fov: 45, bank: -0.9 },
      { t: 19.95, pos: [-0.2, 2.05, 6.6], look: [0.9, 1.05, -0.5], fov: 42, bank: 0.4 },
    ],
  },
  {
    name: "06_pipes_on_lava",
    start: 20.0,
    easeMode: "bell",
    microPushPerFrame: 0.0012,
    driftPerSec: [0.06, -0.01, -0.06],
    keys: [
      { t: 20.0, pos: [-0.4, 1.85, 6.2], look: [1.85, 0.85, -0.6], fov: 44, bank: 0.8 },
      { t: 24.85, pos: [0.7, 1.55, 5.1], look: [2.1, 0.75, -0.7], fov: 41, bank: -0.4 },
    ],
  },
  {
    name: "07_water_vs_lava",
    start: 24.9,
    easeMode: "bell",
    microPushPerFrame: 0.0011,
    driftPerSec: [-0.05, 0.03, -0.07],
    keys: [
      { t: 24.9, pos: [-1.8, 2.75, 8.6], look: [1.1, 1.2, -0.8], fov: 46, bank: -1.0 },
      { t: 34.8, pos: [0.6, 2.25, 6.8], look: [1.4, 1.15, -0.9], fov: 42, bank: 0.6 },
    ],
  },
  {
    name: "08_payoff_harbor",
    start: 34.85,
    easeMode: "bell",
    microPushPerFrame: 0.0012,
    driftPerSec: [0.04, 0.03, -0.08],
    keys: [
      { t: 34.85, pos: [-1.5, 2.35, 8.9], look: [-1.25, 1.35, -0.1], fov: 48, bank: -0.5 },
      { t: 41.72, pos: [-0.2, 3.05, 10.4], look: [-0.65, 1.25, -0.5], fov: 48, bank: 0.3 },
    ],
  },
];

class HeimaeyV1Scene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = FPS;
  readonly totalFrames = TOTAL_FRAMES;

  private sky!: ReturnType<typeof createSkyDome>;
  private sunDisc!: THREE.Mesh;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private lavaGlow!: THREE.PointLight;
  private cast!: CastRenderer;
  private camRig = new SmoothSplineCameraRig(CAM_SHOTS, FPS, 0.01);
  private camRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private oceanMat!: THREE.ShaderMaterial;
  private lavaMat!: THREE.ShaderMaterial;

  private lavaGroup!: THREE.Group;
  private breakwaterGroup!: THREE.Group;
  private pipeGroup!: THREE.Group;
  private pipeWaterPulse!: THREE.Sprite;
  private boat!: THREE.Group;
  private firetruckGroup!: THREE.Object3D;
  private flameSprites: Array<{ sp: THREE.Sprite; seed: number; baseX: number; baseZ: number }> = [];
  private steamPuffs: Array<{ sp: THREE.Sprite; seed: number; baseX: number; baseZ: number }> = [];
  private droplets: Array<{ sp: THREE.Sprite; seed: number }> = [];
  private embers: Array<{ sp: THREE.Sprite; seed: number }> = [];

  init(scene: THREE.Scene) {
    this.camRig.logMetrics();

    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");

    this.sun = new THREE.DirectionalLight("#ffd9b8", 2.9);
    this.sun.position.set(8, 14, 9);
    scene.add(this.sun);

    this.hemi = new THREE.HemisphereLight("#8fa8e8", "#35284c", 1.25);
    scene.add(this.hemi);

    this.lavaGlow = new THREE.PointLight("#ff5a1f", 6.5, 22);
    this.lavaGlow.position.set(3.2, 2.4, -1.8);
    scene.add(this.lavaGlow);

    this.cast = new CastRenderer(scene);

    // ---- Animated North Atlantic Ocean ----
    this.oceanMat = createOceanShader();
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(54, 48, 48, 36), this.oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -0.32, 0);
    scene.add(ocean);

    // ---- Wooden Harbor Dock ----
    const dockTex = woodPlankTex(6, 3);
    const dock = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.56, 3.8),
      new THREE.MeshToonMaterial({ map: dockTex }),
    );
    dock.position.set(-2.9, 0.0, 1.3);
    scene.add(dock);

    // Dock pilings safely UNDERNEATH the planks (top at y = 0.02 < 0.28!)
    const pileMat = new THREE.MeshToonMaterial({ color: "#4d3624" });
    for (let px = -5.8; px <= 0.4; px += 1.55) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.4, 8), pileMat);
      pile.position.set(px, -0.68, 3.05);
      scene.add(pile);
    }

    // Dock props (.glb)
    scene.add(safeGlb("/kits/pirates/barrel.glb", 0.72, [-4.1, 0.28, 0.45], 0.3));
    scene.add(safeGlb("/kits/pirates/crate.glb", 0.65, [-4.8, 0.28, 0.55], -0.4));
    scene.add(safeGlb("/kits/pirates/boat-row-small.glb", 0.75, [-5.2, -0.18, -1.6], 0.4));

    // ---- Fishing Boat in the Harbor ----
    this.boat = buildFishingBoat("#1d4a7d", "#f2f5f8");
    this.boat.position.set(-2.8, -0.12, -2.6);
    this.boat.rotation.y = 0.18;
    scene.add(this.boat);

    // ---- Icelandic Town Houses (.glb) ----
    scene.add(safeGlb("/kits/city/house_type01.glb", 2.3, [-5.0, 0.25, -4.6], 0.3));
    scene.add(safeGlb("/kits/city/house_type02.glb", 2.1, [-2.6, 0.25, -5.2], 0.12));
    scene.add(safeGlb("/kits/city/house_type03.glb", 2.4, [-0.2, 0.25, -5.0], -0.15));
    scene.add(safeGlb("/kits/city/house_type04.glb", 2.0, [-3.9, 0.25, -6.9], 0.08));
    scene.add(safeGlb("/kits/city/house_type05.glb", 2.2, [-1.5, 0.25, -7.2], -0.22));

    // ---- Sculpted Eldfell Volcano Cone & Basalt Foothills (replaces blocky cliff_block cubes!) ----
    const volcMat = new THREE.MeshToonMaterial({ map: basaltTex(4, 3) });
    const volcano = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 4.85, 4.9, 11), volcMat);
    volcano.position.set(4.15, 2.05, -6.2);
    scene.add(volcano);

    // Glowing crater rim
    const craterGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 0.75, 0.35, 11),
      new THREE.MeshBasicMaterial({ color: "#ff5a1a" }),
    );
    craterGlow.position.set(4.15, 4.42, -6.2);
    scene.add(craterGlow);

    // Secondary rocky ridges framing the valley
    const ridgeR = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), volcMat);
    ridgeR.scale.set(1.4, 1.0, 1.1);
    ridgeR.position.set(7.4, 1.0, -5.5);
    scene.add(ridgeR);

    const ridgeL = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 0), volcMat);
    ridgeL.scale.set(1.5, 0.9, 1.1);
    ridgeL.position.set(-7.6, 0.85, -6.0);
    scene.add(ridgeL);

    // ---- Firetruck (.glb) on the dock ----
    this.firetruckGroup = safeGlb("/kits/cars/firetruck.glb", 1.55, [-3.65, 0.28, 1.15], 0.12);
    scene.add(this.firetruckGroup);

    // ---- Organic Layered Lava Flow (RIGHT of the dock!) ----
    this.lavaGroup = new THREE.Group();
    this.lavaMat = createLavaShader();

    const lobeCoords: Array<[number, number, number, number, number]> = [
      [3.2, -0.05, -1.6, 3.1, 2.7],
      [4.5, 0.18, -2.5, 2.8, 2.6],
      [2.65, -0.18, -0.9, 2.0, 1.9],
      [4.2, 0.05, -0.8, 2.3, 2.1],
      [3.4, 0.35, -3.5, 3.0, 2.4],
    ];
    for (const [lx, ly, lz, sx, sz] of lobeCoords) {
      const geo = new THREE.SphereGeometry(1.0, 24, 14);
      const lobe = new THREE.Mesh(geo, this.lavaMat);
      lobe.scale.set(sx, 0.62, sz);
      lobe.position.set(lx, ly, lz);
      this.lavaGroup.add(lobe);
    }

    // ---- Flame Plume SPRITES (zero black rectangular outlines!) ----
    const fTex = flamePlumeTex();
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.SpriteMaterial({
        map: fTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.9,
      });
      const sp = new THREE.Sprite(mat);
      const baseX = 2.6 + (i % 5) * 0.65;
      const baseZ = -4.0 - Math.floor(i / 5) * 0.6;
      sp.position.set(baseX, 1.95, baseZ);
      this.lavaGroup.add(sp);
      this.flameSprites.push({ sp, seed: i * 0.19, baseX, baseZ });
    }
    scene.add(this.lavaGroup);

    // ---- Organic Rocky Breakwater Wall (rises along x = 1.25 when cooled) ----
    this.breakwaterGroup = new THREE.Group();
    const rockMat = new THREE.MeshToonMaterial({ map: basaltTex(2, 2) });
    const rocks: Array<[number, number, number, number]> = [
      [1.25, 0.0, -0.4, 0.62],
      [1.35, 0.12, -1.15, 0.78],
      [1.22, 0.08, -1.95, 0.72],
      [1.45, 0.18, -2.75, 0.85],
      [1.28, -0.02, -3.55, 0.68],
    ];
    for (const [rx, ry, rz, rr] of rocks) {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), rockMat);
      b.scale.set(0.95, 1.15, 1.05);
      b.position.set(rx, ry, rz);
      this.breakwaterGroup.add(b);
    }
    this.breakwaterGroup.position.y = -1.6;
    scene.add(this.breakwaterGroup);

    // ---- Plastic Pipes & Pumps (dock right edge -> lava edge) ----
    this.pipeGroup = new THREE.Group();
    const pipeMat = new THREE.MeshToonMaterial({ color: "#2d4c6b" });
    const pumpMat = new THREE.MeshToonMaterial({ color: "#e04836" });

    const pump1 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.68, 12), pumpMat);
    pump1.position.set(0.15, 0.58, 0.55);
    this.pipeGroup.add(pump1);
    const pump2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.58, 12), pumpMat);
    pump2.position.set(0.58, 0.53, 0.75);
    this.pipeGroup.add(pump2);

    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, 0.50, 0.9),
      new THREE.Vector3(0.15, 0.52, 0.55),
      new THREE.Vector3(1.55, 0.76, -0.25),
      new THREE.Vector3(2.95, 0.95, -0.95),
    ]);
    const pipeMesh = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 28, 0.12, 10, false), pipeMat);
    this.pipeGroup.add(pipeMesh);

    const pulseTex = radialGlowTex("rgba(165,245,255,1.0)", "rgba(70,210,255,0.75)", "rgba(40,180,255,0.0)");
    this.pipeWaterPulse = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: pulseTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.pipeWaterPulse.scale.set(0.58, 0.58, 1);
    this.pipeGroup.add(this.pipeWaterPulse);
    scene.add(this.pipeGroup);

    // ---- Sleek Outline-Free Water Droplet Sprites ----
    const dropTex = radialGlowTex("rgba(220,250,255,0.95)", "rgba(95,220,255,0.78)", "rgba(40,180,255,0.0)");
    for (let i = 0; i < 28; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: dropTex, transparent: true, depthWrite: false, opacity: 0.9 }),
      );
      const sz = 0.22 + (i % 3) * 0.08;
      sp.scale.set(sz, sz * 1.15, 1);
      scene.add(sp);
      this.droplets.push({ sp, seed: i / 28 });
    }

    // ---- Billowing Steam Plumes ----
    const steamTex = radialGlowTex("rgba(255,255,255,0.88)", "rgba(215,235,252,0.52)", "rgba(215,235,252,0.0)");
    for (let i = 0; i < 16; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }),
      );
      const baseX = 1.95 + (i % 5) * 0.55;
      const baseZ = -0.8 - Math.floor(i / 5) * 0.55;
      sp.position.set(baseX, 0.9, baseZ);
      scene.add(sp);
      this.steamPuffs.push({ sp, seed: (i * 0.173) % 1.0, baseX, baseZ });
    }

    // ---- Rising Volcanic Embers ----
    const emberTex = radialGlowTex("rgba(255,230,120,0.95)", "rgba(255,110,25,0.55)", "rgba(255,50,0,0.0)");
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: emberTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.85,
        }),
      );
      scene.add(sp);
      this.embers.push({ sp, seed: (i * 0.29) % 1.0 });
    }
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const cam = this.camRig.sample(frame);

    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const dayMix = Math.max(0, Math.min(1, (t - 34.4) / 1.4));
    const coolProgress = Math.max(0, Math.min(1, (t - 25.0) / 8.5));
    const light: LightKey = dayMix > 0.5 ? "day" : "sunset";
    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    const nightSky = new THREE.Color("#2b2652");
    const duskSky = new THREE.Color("#42386e");
    const daySky = new THREE.Color("#8ecbf2");
    if (t < 15.0) {
      scene.background = nightSky.clone().lerp(duskSky, t / 15.0);
      this.hemi.intensity = 1.15;
    } else if (t < 34.4) {
      scene.background = duskSky.clone().lerp(new THREE.Color("#5b749e"), (t - 15.0) / 19.4);
      this.hemi.intensity = 1.25;
    } else {
      scene.background = new THREE.Color("#5b749e").lerp(daySky, dayMix);
      this.hemi.intensity = 1.38;
    }

    this.lavaGlow.intensity = (1.0 - coolProgress * 0.88) * (6.2 + Math.sin(t * 9.0) * 1.1);

    // Update shaders
    this.oceanMat.uniforms.uTime.value = t;
    this.oceanMat.uniforms.uDay.value = dayMix;
    this.lavaMat.uniforms.uTime.value = t;
    this.lavaMat.uniforms.uCool.value = coolProgress;

    // Gentle lava advance (stays cleanly RIGHT of the wooden dock!)
    const lavaAdvance = Math.min(1.0, t / 18.0) * (1.0 - coolProgress * 0.15);
    this.lavaGroup.position.x = -lavaAdvance * 0.55;

    // Animate flame plume sprites (vanish as lava cools)
    const flameStrength = Math.max(0.0, 1.0 - coolProgress * 1.08);
    for (const { sp, seed, baseX, baseZ } of this.flameSprites) {
      if (flameStrength <= 0.02) {
        sp.material.opacity = 0;
        continue;
      }
      const pulse = 0.82 + Math.sin(t * 7.5 + seed * 14.0) * 0.22;
      sp.position.set(baseX + Math.sin(t * 2.8 + seed * 9.0) * 0.18, 2.0 + pulse * 0.45, baseZ);
      sp.scale.set(2.2 * pulse, 3.6 * pulse * flameStrength + 0.6, 1);
      sp.material.opacity = 0.82 * flameStrength;
    }

    // Breakwater rock wall rises cleanly along x = 1.25
    const wallRise = Math.max(0, Math.min(1, (t - 28.0) / 5.5));
    this.breakwaterGroup.position.y = -1.55 + wallRise * 1.85;

    // Boat glides peacefully into the sheltered harbor in the finale
    const boatIn = t >= 34.8 ? Math.min(1.0, (t - 34.8) / 5.5) : 0.0;
    this.boat.position.set(
      -2.8 + boatIn * 1.15,
      -0.12 + Math.sin(t * 2.2) * 0.06,
      -2.6 + boatIn * 0.45,
    );

    // Pipes & firetruck deploy at 14.85s
    const deployed = t >= 14.8;
    this.pipeGroup.visible = deployed;
    this.firetruckGroup.visible = deployed;
    if (deployed) {
      const pulseU = (t * 0.95) % 1.0;
      const pX = -2.6 + pulseU * 5.55;
      const pY = 0.52 + Math.sin(pulseU * Math.PI) * 0.22 + pulseU * 0.35;
      const pZ = 0.9 - pulseU * 1.85;
      this.pipeWaterPulse.position.set(pX, pY, pZ);
    }

    // Sleek water spray droplets arcing onto the lava front
    const spraying = t >= 20.0 && t <= 34.8;
    for (const { sp, seed } of this.droplets) {
      sp.visible = spraying;
      if (!spraying) continue;
      const u = (t * 1.65 + seed) % 1.0;
      const sx = 2.95 + 0.95 * u; // shoots cleanly OUT of the nozzle tip rightward onto lava
      const sy = 0.95 + Math.sin(u * Math.PI) * 1.25 - u * 0.45;
      const sz = -0.95 + Math.sin(seed * 19.0) * 0.14;
      sp.position.set(sx, sy, sz);
    }

    // Steam plumes where water meets lava
    const steamActive = Math.max(0, Math.min(1, (t - 20.5) / 1.5)) * (1.0 - Math.max(0, (t - 35.0) / 3.0));
    for (const { sp, seed, baseX, baseZ } of this.steamPuffs) {
      if (steamActive <= 0.01) {
        sp.material.opacity = 0;
        continue;
      }
      const c = (t * 0.55 + seed) % 1.0;
      sp.position.set(baseX + Math.sin(t * 2.1 + seed * 10.0) * 0.28, 0.85 + c * 3.1, baseZ);
      const sc = 0.85 + c * 2.05;
      sp.scale.set(sc, sc, 1);
      sp.material.opacity = Math.sin(c * Math.PI) * 0.68 * steamActive;
    }

    // Rising embers
    const emberActive = Math.max(0, 1.0 - coolProgress * 1.15);
    for (const { sp, seed } of this.embers) {
      if (emberActive <= 0.02) {
        sp.material.opacity = 0;
        continue;
      }
      const c = (t * 0.65 + seed) % 1.0;
      sp.position.set(2.2 + Math.sin(seed * 31.0 + t * 1.6) * 1.8, 0.9 + c * 4.8, -3.5 - seed * 1.8);
      const sc = 0.16 + (1.0 - c) * 0.22;
      sp.scale.set(sc, sc, 1);
      sp.material.opacity = Math.sin(c * Math.PI) * 0.85 * emberActive;
    }

    // ---- Cast (ALL cleanly grounded on the wooden dock!) ----
    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);

    // Captain on left side of the dock
    if (t < 14.8 || t >= 34.85) {
      const celebrate = t >= 34.85;
      placeCharacter(
        stage,
        {
          id: "captain",
          seed: 1,
          outfit: CAPTAIN,
          x: -1.65 + h1.driftX,
          y: 0.28,
          z: 1.05,
          scale: h1.sy,
          dirX: 0.35,
          dirZ: 1,
          expr: celebrate ? "grin" : "shock",
          front: { mode: "stand", wave: celebrate ? 0.85 : 0.3, headTilt: h1.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps,
      );
    }

    // Physicist cleanly on center-right of the wooden dock (x = -0.55)
    if ((t >= 10.45 && t < 14.8) || t >= 34.85) {
      const pPop = popReact(t, 11.88, 0.32, 1.16);
      const celebrate = t >= 34.85;
      placeCharacter(
        stage,
        {
          id: "physicist",
          seed: 2,
          outfit: PHYSICIST,
          x: -0.55 + h2.driftX,
          y: 0.28,
          z: 0.92,
          scale: h2.sy * pPop.sy,
          dirX: 0.1,
          dirZ: 1,
          expr: celebrate ? "laugh" : "grin",
          front: { mode: "stand", wave: celebrate ? 0.92 : 0.65, headTilt: h2.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps,
      );
    }

    // Firefighter near firetruck & pump manifold
    if (t >= 14.85) {
      const fPop = popReact(t, 15.2, 0.3, 1.12);
      placeCharacter(
        stage,
        {
          id: "firefighter",
          seed: 3,
          outfit: FIREFIGHTER,
          x: -2.45 + h1.driftX,
          y: 0.28,
          z: 0.72,
          scale: h1.sy * fPop.sy,
          dirX: 0.7,
          dirZ: 0.7,
          expr: t >= 34.85 ? "grin" : "smile",
          front: { mode: "stand", wave: t >= 34.85 ? 0.78 : 0.45, headTilt: h1.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps,
      );
    }

    // Accent FX synced to words.json
    if (t >= 11.88 && t < 14.4) {
      stage.fx.push({
        key: "ideaBulb",
        cw: 200,
        ch: 200,
        draw: (p) => fxBulb(p, (t - 11.88) % 1.0),
        x: -0.55,
        y: 2.38,
        z: 0.92,
        w: 0.74,
        h: 0.74,
      });
    }
    if (t >= 31.8 && t < 33.4) {
      stage.fx.push({
        key: "stopBurst",
        cw: 220,
        ch: 220,
        draw: (p) => fxBurst(p, (t - 31.8) % 0.8, "#8ce7ff", 10, 22, 92),
        x: 1.35,
        y: 1.35,
        z: -0.6,
        w: 1.25,
        h: 1.25,
      });
    }
    if (t >= 35.4 && t < 41.72) {
      stage.fx.push({
        key: "winStars",
        cw: 200,
        ch: 200,
        draw: (p) => fxStars(p, (t - 35.4) % 1.0),
        x: -0.55,
        y: 2.28,
        z: 0.92,
        w: 0.82,
        h: 0.82,
      });
      if (t >= 39.2) {
        stage.fx.push({
          key: "endRing",
          cw: 200,
          ch: 200,
          draw: (p) => fxRing(p, (t - 39.2) % 1.0),
          x: -0.55,
          y: 1.48,
          z: 0.92,
          w: 0.92,
          h: 0.92,
        });
      }
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: 2.2, focus: [0.0, 1.15, -0.2] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new HeimaeyV1Scene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);
