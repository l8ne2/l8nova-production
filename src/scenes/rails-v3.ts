// Pourquoi les rails de train parfaits se tordent — L8NOVA v3 (Ricks Clips Multi-Shot Edition)
// 41.24 s = 1237 frames @ 30 FPS — 11 distinct camera shots (hard cuts every 2.5–4.2s) + smooth push-in per shot!
// Uses full v9 studio acting kit (22 gestures + autoBlink + idleBreath + shiver + jumpArc + recoilBack + headNod).
// Bundles staggered foreground/background character depth, floating desert dust motes, I-beam rails, & canyon haze.
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, Gesture, fxBurst, fxBulb, fxRing, fxStars } from "../core/toon";
import { autoBlink, idleBreath, jumpArc, shiver, recoilBack, headNod, bounceReact, clamp01 } from "../core/acting";

const FPS = 30;
const TOTAL_FRAMES = 1237; // 41.24 s

// ---- Cast (Ricks Clips wide oval headRatio: 0.79 + glasses + expressive deadpan!) ----
const ENGINEER: Outfit = createOutfit({
  jacket: "#265c7d",
  pants: "#232530",
  boots: "#16141a",
  hair: "#4a3326",
  skin: "#fff3e6",
  buttons: "#e3ecf4",
  glasses: true,
  headRatio: 0.79,
});

const WORKER: Outfit = createOutfit({
  jacket: "#d28922",
  pants: "#2c3342",
  boots: "#17151b",
  hat: "cap",
  cap: "#e8b92e",
  skin: "#f8dcc4",
  buttons: "#ffe9a3",
  headRatio: 0.79,
  build: "stout",
});

// ---- Deterministic Value Noise & fBM (fast, zero external assets) ----
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function noise2(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x: number, y: number, octaves = 3): number {
  let val = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) { val += amp * noise2(x * freq, y * freq); freq *= 2.02; amp *= 0.5; }
  return val;
}
function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!];
}
function texFrom(c: HTMLCanvasElement, rx = 1, ry = 1, isColor = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry); t.anisotropy = 4; return t;
}
function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
function lerp3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function smooth(u: number): number { const x = clamp01(u); return x * x * (3 - 2 * x); }

function buildBallastTextures(rx = 18, ry = 2.6): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const S = 256;
  const [cCol, gCol] = mkCanvas(S, S), [cBmp, gBmp] = mkCanvas(S, S);
  const imgC = gCol.createImageData(S, S), imgB = gBmp.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const h = fbm(x / 18, y / 18, 3) * 0.65 + hash2(x * 1.7, y * 1.3) * 0.35;
    const i = (y * S + x) * 4;
    imgC.data[i] = Math.round(lerp(88, 178, h)); imgC.data[i + 1] = Math.round(lerp(80, 165, h)); imgC.data[i + 2] = Math.round(lerp(74, 152, h)); imgC.data[i + 3] = 255;
    const b = Math.round(lerp(40, 235, h)); imgB.data[i] = b; imgB.data[i + 1] = b; imgB.data[i + 2] = b; imgB.data[i + 3] = 255;
  }
  gCol.putImageData(imgC, 0, 0); gBmp.putImageData(imgB, 0, 0);
  for (let k = 0; k < 480; k++) {
    const px = hash2(k, 1.3) * S, py = hash2(k, 7.9) * S, r = 1.6 + hash2(k, 3.1) * 3.0, shade = hash2(k, 5.7);
    const v = Math.round(lerp(92, 198, shade));
    gCol.fillStyle = `rgb(${v + 6},${v},${v - 8})`; gCol.beginPath(); gCol.ellipse(px, py, r * 1.15, r * 0.85, shade * Math.PI, 0, Math.PI * 2); gCol.fill();
    const bv = Math.round(lerp(150, 255, shade));
    gBmp.fillStyle = `rgb(${bv},${bv},${bv})`; gBmp.beginPath(); gBmp.ellipse(px, py, r, r * 0.8, shade * Math.PI, 0, Math.PI * 2); gBmp.fill();
  }
  return { map: texFrom(cCol, rx, ry, true), bumpMap: texFrom(cBmp, rx, ry, false) };
}

function buildWoodTexture(): THREE.CanvasTexture {
  const S = 256, [c, g] = mkCanvas(S, S), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const warp = fbm(x / 10, y / 44, 3);
    const h = Math.min(1, (Math.sin((x / 5.5 + warp * 4.2) * Math.PI) * 0.5 + 0.5) * 0.72 + warp * 0.25 + hash2(x * 0.9, y * 1.9) * 0.04);
    const i = (y * S + x) * 4;
    img.data[i] = Math.round(lerp(68, 128, h)); img.data[i + 1] = Math.round(lerp(44, 86, h)); img.data[i + 2] = Math.round(lerp(28, 56, h)); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return texFrom(c, 1, 1, true);
}

function buildCanyonTextures(rx = 4, ry = 1.5): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const S = 256, [cCol, gCol] = mkCanvas(S, S), [cBmp, gBmp] = mkCanvas(S, S);
  const imgC = gCol.createImageData(S, S), imgB = gBmp.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const warp = fbm(x / 42, y / 42, 3);
    const strata = Math.sin((y / S) * Math.PI * 11.0 + warp * 3.8) * 0.5 + 0.5;
    const fissure = Math.abs(Math.sin((x / S) * Math.PI * 6.0 + warp * 2.1));
    const shade = Math.min(1, Math.max(0, strata * 0.52 + warp * 0.34 + fissure * 0.22));
    const vGrad = 1.0 - (y / S) * 0.26;
    const i = (y * S + x) * 4;
    imgC.data[i] = Math.round(Math.min(255, lerp(142, 232, shade) * vGrad));
    imgC.data[i + 1] = Math.round(Math.min(255, lerp(62, 134, shade) * vGrad));
    imgC.data[i + 2] = Math.round(Math.min(255, lerp(38, 86, shade) * vGrad));
    imgC.data[i + 3] = 255;
    const b = Math.round(lerp(30, 240, shade));
    imgB.data[i] = b; imgB.data[i + 1] = b; imgB.data[i + 2] = b; imgB.data[i + 3] = 255;
  }
  gCol.putImageData(imgC, 0, 0); gBmp.putImageData(imgB, 0, 0);
  return { map: texFrom(cCol, rx, ry, true), bumpMap: texFrom(cBmp, rx, ry, false) };
}

function buildDesertTexture(rx = 22, ry = 16): THREE.CanvasTexture {
  const S = 256, [c, g] = mkCanvas(S, S), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 32, y / 32, 3);
    const h = n * 0.55 + (Math.sin((y / 14 + n * 1.8) * Math.PI) * 0.5 + 0.5) * 0.3 + hash2(x * 1.3, y * 1.7) * 0.14;
    const i = (y * S + x) * 4;
    img.data[i] = Math.round(lerp(178, 224, h)); img.data[i + 1] = Math.round(lerp(138, 178, h)); img.data[i + 2] = Math.round(lerp(96, 132, h)); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return texFrom(c, rx, ry, true);
}

function softGlowTex(inner: string, mid: string): THREE.CanvasTexture {
  const [c, g] = mkCanvas(96, 96);
  const grad = g.createRadialGradient(48, 48, 4, 48, 48, 46);
  grad.addColorStop(0, inner); grad.addColorStop(0.5, mid); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 96, 96); return texFrom(c, 1, 1, true);
}

function createRailSegmentGeometry(length: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.085, 0.0); s.lineTo(0.085, 0.0); s.lineTo(0.085, 0.032);
  s.lineTo(0.024, 0.048); s.lineTo(0.024, 0.132);
  s.lineTo(0.056, 0.15); s.lineTo(0.056, 0.188);
  s.quadraticCurveTo(0.0, 0.205, -0.056, 0.188);
  s.lineTo(-0.056, 0.15); s.lineTo(-0.024, 0.132);
  s.lineTo(-0.024, 0.048); s.lineTo(-0.085, 0.032); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false, curveSegments: 4 });
  geo.translate(0, 0, -length * 0.5); geo.rotateY(Math.PI / 2); geo.computeVertexNormals(); return geo;
}

// ---- 11-SHOT CINEMATIC STORYBOARD (Ricks Clips fast pacing: 1 hard cut every 3–4s!) ----
type ShotDef = {
  t0: number;
  t1: number;
  posA: [number, number, number];
  posB: [number, number, number];
  lookA: [number, number, number];
  lookB: [number, number, number];
  fovA: number;
  fovB: number;
  rollA?: number;
  rollB?: number;
  focus: [number, number, number];
  dof?: number;
};

const SHOTS: ShotDef[] = [
  // 1. HOOK — Tight bust close-up on Engineer (fills 65% of screen like Ricks Clips!)
  { t0: 0.0, t1: 3.0, posA: [-1.6, 1.88, 5.1], posB: [-1.25, 1.82, 4.45], lookA: [-1.05, 1.52, 2.0], lookB: [-1.05, 1.54, 2.0], fovA: 42, fovB: 39, rollA: -0.6, rollB: 0.4, focus: [-1.05, 1.5, 2.0], dof: 3.2 },
  // 2. ESTABLISHING — Wide 3/4 canyon showing staggered depth (Eng foreground left, Worker midground right)
  { t0: 3.0, t1: 6.8, posA: [-4.6, 2.55, 8.8], posB: [-2.6, 2.25, 7.6], lookA: [0.4, 1.05, 0.2], lookB: [0.2, 1.08, 0.2], fovA: 52, fovB: 48, rollA: -0.8, rollB: 0.3, focus: [0.0, 1.1, 0.8], dof: 1.5 },
  // 3. REACTION — Tight close-up on Worker shrugging & squinting
  { t0: 6.8, t1: 10.2, posA: [2.05, 1.72, 3.65], posB: [1.65, 1.66, 3.2], lookA: [1.15, 1.42, 0.15], lookB: [1.15, 1.45, 0.15], fovA: 42, fovB: 38, rollA: 0.8, rollB: -0.3, focus: [1.15, 1.42, 0.15], dof: 3.0 },
  // 4. MACRO — Ultra-low skim along the glossy I-beam rail as the gap slams shut!
  { t0: 10.2, t1: 14.2, posA: [-3.1, 0.68, 2.35], posB: [-1.4, 0.62, 1.85], lookA: [0.6, 0.42, 0.45], lookB: [0.1, 0.44, 0.65], fovA: 46, fovB: 40, rollA: -1.4, rollB: 0.6, focus: [0.0, 0.45, 0.65], dof: 2.6 },
  // 5. LOW-ANGLE HEATWAVE — Red compression arrows slamming inward + Worker panicking behind!
  { t0: 14.2, t1: 18.2, posA: [-2.4, 0.88, 5.2], posB: [-1.4, 1.12, 4.4], lookA: [0.25, 0.86, 0.35], lookB: [0.35, 1.02, 0.25], fovA: 50, fovB: 45, rollA: 1.2, rollB: -0.8, focus: [0.0, 0.85, 0.55], dof: 2.0 },
  // 6. CLOSE-UP PANIC — Tight on Engineer clutching his head (headHold + shiver!)
  { t0: 18.2, t1: 21.8, posA: [-1.7, 1.85, 4.95], posB: [-1.15, 1.8, 4.3], lookA: [-1.05, 1.5, 2.0], lookB: [-1.05, 1.52, 2.0], fovA: 40, fovB: 36, rollA: 1.5, rollB: -1.2, focus: [-1.05, 1.5, 2.0], dof: 3.4 },
  // 7. AERIAL SUN KINK — High top-down 3/4 view showing the glowing S-curve buckling across sleepers!
  { t0: 21.8, t1: 25.0, posA: [-2.8, 5.9, 6.2], posB: [1.6, 5.2, 5.4], lookA: [0.0, 0.4, 0.0], lookB: [0.0, 0.45, 0.0], fovA: 50, fovB: 44, rollA: -2.0, rollB: 1.2, focus: [0.0, 0.45, 0.0], dof: 1.2 },
  // 8. TRACK-LEVEL — Old steel wheelset hopping violently over the joint gap!
  { t0: 25.0, t1: 28.4, posA: [-3.8, 0.92, 4.0], posB: [2.2, 0.86, 3.6], lookA: [0.0, 0.72, 0.0], lookB: [0.4, 0.72, 0.0], fovA: 48, fovB: 44, rollA: 1.0, rollB: -0.9, focus: [0.0, 0.75, 0.0], dof: 2.0 },
  // 9. HEROIC TGV — Low trackside angle as the sleek TGV rockets across welded concrete rails!
  { t0: 28.4, t1: 32.2, posA: [4.8, 1.35, 6.2], posB: [2.8, 1.48, 5.5], lookA: [-0.5, 1.15, 0.0], lookB: [0.2, 1.2, 0.0], fovA: 52, fovB: 48, rollA: -1.2, rollB: 0.4, focus: [0.0, 1.2, 0.0], dof: 1.5 },
  // 10. OVER-THE-SHOULDER SECRET — Engineer large foreground left (pointUp/whisper), clamps & Worker behind!
  { t0: 32.2, t1: 35.8, posA: [-2.1, 1.88, 5.1], posB: [-1.55, 1.82, 4.55], lookA: [0.15, 1.25, 0.6], lookB: [0.35, 1.2, 0.4], fovA: 44, fovB: 40, rollA: 0.6, rollB: -0.4, focus: [-0.85, 1.4, 1.8], dof: 2.2 },
  // 11. PAYOFF DUO — Wide pulling back as both celebrate (thumbsUp / cheer) along gleaming CWR track!
  { t0: 35.8, t1: 42.0, posA: [-2.6, 2.05, 7.2], posB: [-4.2, 2.55, 9.1], lookA: [0.1, 1.1, 0.7], lookB: [0.2, 1.15, 0.5], fovA: 46, fovB: 52, rollA: 0.5, rollB: -0.6, focus: [0.0, 1.15, 1.1], dof: 1.4 },
];

function sampleShot(t: number): { pos: [number, number, number]; look: [number, number, number]; fov: number; roll: number; focus: [number, number, number]; dof: number } {
  let shot = SHOTS[SHOTS.length - 1];
  for (const s of SHOTS) { if (t >= s.t0 && t < s.t1) { shot = s; break; } }
  const u = smooth((t - shot.t0) / Math.max(0.1, shot.t1 - shot.t0));
  return {
    pos: lerp3(shot.posA, shot.posB, u),
    look: lerp3(shot.lookA, shot.lookB, u),
    fov: lerp(shot.fovA, shot.fovB, u),
    roll: lerp(shot.rollA ?? 0, shot.rollB ?? 0, u),
    focus: shot.focus,
    dof: shot.dof ?? 1.8,
  };
}

class RailsV3Scene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = FPS;
  readonly totalFrames = TOTAL_FRAMES;

  private sky!: ReturnType<typeof createSkyDome>;
  private sunDisc!: THREE.Mesh;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;
  private cast!: CastRenderer;
  private camRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private sleepers: THREE.Mesh[] = [];
  private sleeperMatWood!: THREE.MeshStandardMaterial;
  private sleeperMatConcrete!: THREE.MeshStandardMaterial;

  private readonly SEGS = 34;
  private readonly TRACK_LEN = 34.0;
  private railsFront: THREE.Mesh[] = [];
  private railsBack: THREE.Mesh[] = [];
  private railMat!: THREE.MeshStandardMaterial;

  private arrowsGroup!: THREE.Group;
  private arrowLeft!: THREE.Mesh;
  private arrowRight!: THREE.Mesh;
  private clampGroup!: THREE.Group;
  private heatSprites: Array<{ sp: THREE.Sprite; seed: number }> = [];
  private dustSprites: Array<{ sp: THREE.Sprite; x: number; y: number; z: number; spd: number; seed: number }> = [];
  private birds: Array<{ grp: THREE.Group; baseX: number; baseY: number; baseZ: number; speed: number; seed: number }> = [];
  private wheelset!: THREE.Group;
  private tgvNose!: THREE.Group;

  private buildCactus(mat: THREE.MeshStandardMaterial, scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.55, 8), mat);
    trunk.position.y = 0.775; trunk.castShadow = true; g.add(trunk);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mat); cap.position.y = 1.55; g.add(cap);
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.55, 7), mat); armL.position.set(-0.24, 0.96, 0); armL.rotation.z = 0.45; g.add(armL);
    const armLUp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.48, 7), mat); armLUp.position.set(-0.37, 1.32, 0); g.add(armLUp);
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.48, 7), mat); armR.position.set(0.22, 0.78, 0); armR.rotation.z = -0.42; g.add(armR);
    const armRUp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.42, 7), mat); armRUp.position.set(0.34, 1.1, 0); g.add(armRUp);
    g.scale.setScalar(scale); return g;
  }

  private buildTelegraphPole(poleMat: THREE.MeshStandardMaterial, ceramicMat: THREE.MeshStandardMaterial): THREE.Group {
    const g = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 8), poleMat); mast.position.y = 2.3; mast.castShadow = true; g.add(mast);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.09), poleMat); cross.position.set(0, 4.15, 0); g.add(cross);
    for (const dx of [-0.58, 0.58]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 6), ceramicMat); ins.position.set(dx, 4.24, 0); g.add(ins);
    }
    return g;
  }

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day"); scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.fog = new THREE.FogExp2("#c7e2f7", 0.011); scene.fog = this.fog;

    this.sun = new THREE.DirectionalLight("#fff5df", 3.15);
    this.sun.position.set(-8, 16, 12); this.sun.castShadow = true; scene.add(this.sun);
    this.hemi = new THREE.HemisphereLight("#c2e2ff", "#9b6d4e", 1.18); scene.add(this.hemi);
    this.cast = new CastRenderer(scene);

    // Desert Ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 90),
      new THREE.MeshStandardMaterial({ map: buildDesertTexture(24, 18), roughness: 0.94 }),
    );
    ground.rotation.x = -Math.PI / 2; ground.position.set(6, -0.02, -4); ground.receiveShadow = true; scene.add(ground);

    // Sloped Gravel Ballast Embankment
    const ballastTex = buildBallastTextures(26, 3.2);
    const ballastShape = new THREE.Shape();
    ballastShape.moveTo(-2.15, 0); ballastShape.lineTo(2.15, 0);
    ballastShape.lineTo(1.45, 0.24); ballastShape.lineTo(-1.45, 0.24); ballastShape.closePath();
    const ballastGeo = new THREE.ExtrudeGeometry(ballastShape, { depth: 56, bevelEnabled: false });
    ballastGeo.translate(0, 0, -28); ballastGeo.rotateY(Math.PI / 2);
    const ballast = new THREE.Mesh(ballastGeo, new THREE.MeshStandardMaterial({ map: ballastTex.map, bumpMap: ballastTex.bumpMap, bumpScale: 0.06, roughness: 0.96 }));
    ballast.position.set(6, -0.02, 0); ballast.receiveShadow = true; scene.add(ballast);

    // Sculpted Terracotta Canyon Ridge (clean open blue sky above!)
    const canyonTex = buildCanyonTextures(4, 1.5);
    const canyonMat = new THREE.MeshStandardMaterial({ map: canyonTex.map, bumpMap: canyonTex.bumpMap, bumpScale: 0.14, roughness: 0.91 });
    const makeMesa = (x: number, z: number, w: number, h: number, d: number, rotY: number, tint = "#ffffff") => {
      const geo = new THREE.BoxGeometry(w, h, d, 14, 10, 6);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const hNorm = (vy + h * 0.5) / h;
        const n = fbm((vx + x) * 0.28, (vy + 4) * 0.42 + vz * 0.2, 3);
        vx *= 1.0 - hNorm * 0.22;
        vz += (n - 0.5) * 1.6 + Math.sin(vy * 0.85 + n * 2.1) * 0.32;
        if (vy > h * 0.42) vy += (n - 0.5) * 0.7;
        pos.setXYZ(i, vx, vy, vz);
      }
      geo.computeVertexNormals();
      const mat = tint === "#ffffff" ? canyonMat : canyonMat.clone();
      if (tint !== "#ffffff") mat.color = new THREE.Color(tint);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, h * 0.42 - 0.4, z); m.rotation.y = rotY; m.receiveShadow = true; scene.add(m);
    };
    makeMesa(9.5, -18.5, 22, 6.2, 6.2, -0.22);
    makeMesa(25.0, -16.5, 18, 6.8, 5.8, -0.32, "#ebb89c");
    makeMesa(-7.5, -21.0, 16, 4.8, 5.5, 0.16, "#dba98d");
    makeMesa(37.0, -24.0, 22, 5.8, 6.5, -0.12, "#a8b4d0");
    makeMesa(-22.0, -28.0, 18, 4.5, 6.0, 0.22, "#adb9d4");

    // Props: Cacti, Rocks, Telegraph Poles, Sagging Wires, Birds
    const cactusMat = new THREE.MeshStandardMaterial({ color: "#5d7d4d", roughness: 0.86 });
    for (const [cx, cz, cs] of [[-1.8, -3.6, 0.92], [3.2, -3.9, 1.15], [6.8, -3.4, 0.84], [11.4, -3.8, 1.22], [-4.2, -4.6, 0.78]] as Array<[number, number, number]>) {
      const c = this.buildCactus(cactusMat, cs); c.position.set(cx, 0, cz); c.rotation.y = (cx * 1.7) % Math.PI; scene.add(c);
    }
    const rockMat = new THREE.MeshStandardMaterial({ color: "#b66844", roughness: 0.92 });
    for (let i = 0; i < 12; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 4) * 0.14, 0), rockMat);
      r.scale.set(1.3, 0.7, 1.1); r.position.set(-6 + i * 2.1, 0.08, -3.1 - (i % 4) * 1.15);
      r.rotation.set(i * 0.5, i * 1.1, 0); scene.add(r);
    }
    const poleMat = new THREE.MeshStandardMaterial({ color: "#5c402c", roughness: 0.92 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: "#dce6ea", roughness: 0.35 });
    const wireMat = new THREE.LineBasicMaterial({ color: "#2d282c" });
    const poleXs = [-7, 2.5, 12, 21.5, 31];
    for (let p = 0; p < poleXs.length; p++) {
      const pole = this.buildTelegraphPole(poleMat, ceramicMat); pole.position.set(poleXs[p], 0, -3.25); scene.add(pole);
      if (p < poleXs.length - 1) {
        const x1 = poleXs[p], x2 = poleXs[p + 1];
        for (const dz of [-0.58, 0.58]) {
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(x1, 4.24, -3.25 + dz),
            new THREE.Vector3((x1 + x2) * 0.5, 3.68, -3.25 + dz),
            new THREE.Vector3(x2, 4.24, -3.25 + dz),
          );
          scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(12)), wireMat));
        }
      }
    }

    const birdMat = new THREE.MeshBasicMaterial({ color: "#2b2a33", side: THREE.DoubleSide });
    for (const [bx, by, bz, spd, sd] of [[-1.5, 4.6, -13.5, 0.65, 0], [4.2, 5.2, -14.5, 0.52, 2.1], [9.5, 4.9, -14.0, 0.72, 4.2]]) {
      const grp = new THREE.Group();
      const wL = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.1), birdMat); wL.position.x = -0.22;
      const wR = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.1), birdMat); wR.position.x = 0.22;
      grp.add(wL, wR); grp.position.set(bx, by, bz); scene.add(grp);
      this.birds.push({ grp, baseX: bx, baseY: by, baseZ: bz, speed: spd, seed: sd });
    }

    // Sleepers + Tie Plates
    this.sleeperMatWood = new THREE.MeshStandardMaterial({ map: buildWoodTexture(), roughness: 0.9 });
    this.sleeperMatConcrete = new THREE.MeshStandardMaterial({ color: "#cdd0d4", roughness: 0.85 });
    const tiePlateMat = new THREE.MeshStandardMaterial({ color: "#2c2a2e", metalness: 0.65, roughness: 0.52 });
    const sleeperGeo = new THREE.BoxGeometry(0.32, 0.14, 2.38);
    const plateGeo = new THREE.BoxGeometry(0.24, 0.03, 0.26);
    for (let i = -24; i <= 38; i++) {
      const sx = i * 0.72;
      const s = new THREE.Mesh(sleeperGeo, this.sleeperMatWood);
      s.position.set(sx, 0.25, 0); s.receiveShadow = true; s.castShadow = true; scene.add(s); this.sleepers.push(s);
      for (const rz of [-0.65, 0.65]) {
        const plate = new THREE.Mesh(plateGeo, tiePlateMat); plate.position.set(sx, 0.33, rz); scene.add(plate);
      }
    }

    // Extruded I-Beam Steel Rails
    this.railMat = new THREE.MeshStandardMaterial({ color: "#cfd6de", metalness: 0.8, roughness: 0.26, emissive: "#000000" });
    const railGeo = createRailSegmentGeometry((this.TRACK_LEN / this.SEGS) * 1.03);
    for (let i = 0; i < this.SEGS; i++) {
      const rf = new THREE.Mesh(railGeo, this.railMat), rb = new THREE.Mesh(railGeo, this.railMat);
      rf.castShadow = true; rb.castShadow = true; scene.add(rf, rb);
      this.railsFront.push(rf); this.railsBack.push(rb);
    }

    // Red Compression Arrows
    this.arrowsGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({ color: "#ff3326", emissive: "#b81208", emissiveIntensity: 0.45, roughness: 0.35 });
    this.arrowLeft = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.88, 10), arrowMat); this.arrowLeft.rotation.z = -Math.PI / 2;
    this.arrowRight = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.88, 10), arrowMat); this.arrowRight.rotation.z = Math.PI / 2;
    this.arrowsGroup.add(this.arrowLeft, this.arrowRight); this.arrowsGroup.visible = false; scene.add(this.arrowsGroup);

    // Hydraulic Clamps (CWR payoff)
    this.clampGroup = new THREE.Group();
    const clampMat = new THREE.MeshStandardMaterial({ color: "#e8b423", metalness: 0.55, roughness: 0.35 });
    for (const cx of [-2.0, -0.7, 0.7, 2.0]) for (const cz of [-0.65, 0.65]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.32), clampMat); c.position.set(cx, 0.42, cz); this.clampGroup.add(c);
    }
    this.clampGroup.visible = false; scene.add(this.clampGroup);

    // Heat Shimmer Sprites
    const hTex = softGlowTex("rgba(255,195,70,0.85)", "rgba(255,90,25,0.42)");
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, transparent: true, opacity: 0, depthWrite: false }));
      sp.position.set((i - 3.5) * 1.4, 0.82, 0); sp.scale.set(1.5, 1.85, 1); scene.add(sp);
      this.heatSprites.push({ sp, seed: i * 0.41 });
    }

    // Floating Atmospheric Dust Motes (adds Ricks Clips depth/atmosphere on every shot!)
    const dTex = softGlowTex("rgba(255,244,218,0.65)", "rgba(255,220,175,0.22)");
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dTex, transparent: true, opacity: 0.42, depthWrite: false }));
      const dx = (hash2(i, 2.1) - 0.5) * 10;
      const dy = 0.6 + hash2(i, 4.7) * 3.8;
      const dz = -1.5 + hash2(i, 8.3) * 6.5;
      const sz = 0.08 + hash2(i, 1.9) * 0.14;
      sp.scale.set(sz, sz, 1); sp.position.set(dx, dy, dz); scene.add(sp);
      this.dustSprites.push({ sp, x: dx, y: dy, z: dz, spd: 0.35 + hash2(i, 6.2) * 0.55, seed: i * 1.3 });
    }

    // Old Train Wheelset (Shot 8)
    this.wheelset = new THREE.Group();
    const wheelMat = new THREE.MeshStandardMaterial({ color: "#3b424c", metalness: 0.72, roughness: 0.32 });
    const wGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 18); wGeo.rotateX(Math.PI / 2);
    const wF = new THREE.Mesh(wGeo, wheelMat); wF.position.set(0, 0, 0.65);
    const wB = new THREE.Mesh(wGeo, wheelMat); wB.position.set(0, 0, -0.65);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.48, 10), wheelMat); axle.rotation.x = Math.PI / 2;
    this.wheelset.add(wF, wB, axle); this.wheelset.visible = false; scene.add(this.wheelset);

    // Sleek Extruded Side-Profile TGV (one unified aerodynamic silhouette, zero sticking parts!)
    this.tgvNose = new THREE.Group();
    const tgvBodyMat = new THREE.MeshStandardMaterial({ color: "#f1f4f8", metalness: 0.28, roughness: 0.24 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: "#1d4ed8", roughness: 0.22 });
    const accentMat = new THREE.MeshStandardMaterial({ color: "#e11d48", roughness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#132234", metalness: 0.85, roughness: 0.08 });
    const bogieMat = new THREE.MeshStandardMaterial({ color: "#22262e", metalness: 0.6, roughness: 0.45 });
    const lightMat = new THREE.MeshBasicMaterial({ color: "#fff6cc" });

    // Clean unified side profile extruded along Z (width = 1.56)
    const p = new THREE.Shape();
    p.moveTo(-6.2, 0.72);
    p.lineTo(1.1, 0.72);
    p.quadraticCurveTo(2.45, 0.74, 2.55, 0.98);
    p.quadraticCurveTo(2.45, 1.32, 1.35, 1.62);
    p.quadraticCurveTo(0.85, 1.76, 0.35, 2.08);
    p.quadraticCurveTo(0.05, 2.22, -0.35, 2.24);
    p.lineTo(-6.2, 2.24);
    p.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(p, {
      depth: 1.48,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
      curveSegments: 10,
    });
    hullGeo.translate(0, 0, -0.74);
    const hull = new THREE.Mesh(hullGeo, tgvBodyMat);
    hull.castShadow = true;
    this.tgvNose.add(hull);

    // Classic blue & red livery stripes tucked cleanly along the hull
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.19, 1.68), stripeMat);
    stripe.position.set(-2.35, 1.06, 0);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.07, 1.68), accentMat);
    accent.position.set(-2.35, 1.22, 0);
    // Dark slanted cockpit windshield wrapping the sloped nose
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 1.34), glassMat);
    cabWin.position.set(0.72, 1.84, 0);
    cabWin.rotation.z = -0.52;
    this.tgvNose.add(stripe, accent, cabWin);

    // 5 dark passenger windows
    for (let i = 0; i < 5; i++) {
      const wSide = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 1.68), glassMat);
      wSide.position.set(-5.3 + i * 1.05, 1.68, 0);
      this.tgvNose.add(wSide);
    }

    // Dual bogie wheel assemblies seated squarely on the steel rails
    for (const bx of [-4.7, -0.45]) {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.24, 1.34), bogieMat);
      bogie.position.set(bx, 0.68, 0);
      this.tgvNose.add(bogie);
      for (const dx of [-0.42, 0.42]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.48, 12), bogieMat);
        w.rotation.x = Math.PI / 2; w.position.set(bx + dx, 0.58, 0);
        this.tgvNose.add(w);
      }
    }

    // Dual warm headlights embedded in the nose
    for (const lz of [-0.36, 0.36]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), lightMat);
      lamp.position.set(2.38, 0.96, lz);
      this.tgvNose.add(lamp);
    }
    this.tgvNose.visible = false; scene.add(this.tgvNose);
  }

  update(_frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const cam = sampleShot(t);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    // Dynamic lighting: bright day -> amber heatwave (7–24s) -> crisp day
    const heat = t >= 7.0 && t < 24.5 ? Math.min(1.0, (t - 7.0) / 3.0) * (1.0 - Math.max(0, (t - 23.5) / 1.0)) : 0.0;
    const light: LightKey = heat > 0.45 ? "sunset" : "day";
    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    const bg = new THREE.Color("#9fd2f5").lerp(new THREE.Color("#f7b67a"), heat * 0.72);
    scene.background = bg; this.fog.color.copy(bg); this.fog.density = 0.011 + heat * 0.008; this.hemi.intensity = 1.22;

    // Animated birds & drifting atmospheric dust motes
    for (const b of this.birds) {
      b.grp.position.set(b.baseX + t * b.speed * 0.35, b.baseY + Math.sin(t * 1.4 + b.seed) * 0.25, b.baseZ);
      const flap = Math.sin(t * 5.2 + b.seed) * 0.28;
      b.grp.children[0].rotation.z = flap; b.grp.children[1].rotation.z = -flap;
    }
    for (const d of this.dustSprites) {
      const ox = ((t * d.spd + d.seed) % 8.0) - 4.0;
      d.sp.position.set(d.x + ox * 0.45, d.y + Math.sin(t * 1.2 + d.seed) * 0.22, d.z);
    }

    // Wood -> Concrete sleepers for modern TGV (28.4s+)
    const isModern = t >= 28.4;
    for (const s of this.sleepers) s.material = isModern ? this.sleeperMatConcrete : this.sleeperMatWood;

    // Rail glow, expansion gap, & S-curve sun kink
    const glowAmt = heat * 0.65;
    this.railMat.color.set("#cfd6de").lerp(new THREE.Color("#ff6e2a"), glowAmt * 0.85);
    this.railMat.emissive.set("#ff3b08").multiplyScalar(glowAmt * 0.52);

    let gap = 0.0;
    if (t < 10.2) gap = 0.48;
    else if (t < 14.5) gap = 0.48 * (1 - (t - 10.2) / 4.3);
    else if (t >= 25.0 && t < 28.4) gap = 0.36;

    let kink = 0.0;
    if (t >= 18.8 && t < 24.8) {
      if (t < 21.8) kink = 0.28 * ((t - 18.8) / 3.0);
      else kink = 0.28 + 1.22 * Math.min(1.0, (t - 21.8) / 0.55);
    }

    const segLen = this.TRACK_LEN / this.SEGS, mid = this.SEGS / 2;
    for (let i = 0; i < this.SEGS; i++) {
      let x = (i - mid + 0.5) * segLen + (i < mid ? -gap * 0.5 : gap * 0.5);
      const env = Math.exp(-Math.pow(x / 3.8, 2));
      const zOff = kink * Math.sin(x * 0.72) * env;
      const rotY = -Math.atan(kink * 0.72 * Math.cos(x * 0.72) * env);
      this.railsFront[i].position.set(x, 0.34, 0.65 + zOff); this.railsFront[i].rotation.y = rotY;
      this.railsBack[i].position.set(x, 0.34, -0.65 + zOff); this.railsBack[i].rotation.y = rotY;
    }

    for (const { sp, seed } of this.heatSprites) {
      sp.material.opacity = heat * (0.28 + Math.sin(t * 6.0 + seed * 12.0) * 0.14);
      sp.position.y = 0.72 + ((t * 0.8 + seed) % 1.0) * 0.85;
    }

    const showArrows = t >= 14.2 && t < 21.8;
    this.arrowsGroup.visible = showArrows;
    if (showArrows) {
      const pulse = Math.sin(t * 10.0) * 0.15;
      this.arrowLeft.position.set(-0.92 + pulse, 0.76, 0.65);
      this.arrowRight.position.set(0.92 - pulse, 0.76, 0.65);
    }

    const showWheel = t >= 25.0 && t < 28.4;
    this.wheelset.visible = showWheel;
    if (showWheel) {
      const u = (t - 25.0) / 3.4;
      const wx = -5.5 + u * 11.0;
      this.wheelset.position.set(wx, 0.79 + Math.exp(-Math.pow(wx / 0.35, 2)) * 0.16, 0);
      this.wheelset.rotation.z = -wx * 2.5;
    }

    const showTgv = t >= 28.4 && t < 32.2;
    this.tgvNose.visible = showTgv;
    if (showTgv) {
      const u = (t - 28.4) / 3.8;
      this.tgvNose.position.set(-6.0 + u * 10.5, 0, 0);
    }

    this.clampGroup.visible = t >= 32.2;

    // ---- Staggered Foreground/Background Depth + Full v9 Acting ----
    const stage: Stage = { places: [], fx: [] };
    const b1 = idleBreath(t, 1), b2 = idleBreath(t, 2);
    const jEng = jumpArc(t, 21.82, 0.65, 0.42);
    const jWrk = jumpArc(t, 21.95, 0.72, 0.48);
    const recEng = recoilBack(t, 14.3, 0.55, 0.25);
    const bEng = bounceReact(t, 21.82, 0.42, 0.14, 2);
    const bWrk = bounceReact(t, 14.35, 0.38, 0.12, 2);

    const engExpr =
      t >= 35.8 ? "grin" :
      t >= 32.2 ? "smug" :
      t >= 28.4 ? "smug" :
      t >= 18.2 && t < 25.0 ? "worried" :
      t >= 14.2 ? "shock" :
      t >= 3.0 && t < 6.8 ? "deadpan" :
      "skeptical";

    const workExpr =
      t >= 35.8 ? "grin" :
      t >= 28.4 ? "smile" :
      t >= 21.8 && t < 25.0 ? "shock" :
      t >= 14.2 ? "nervous" :
      t >= 6.8 ? "worried" :
      "deadpan";

    const engGesture: Gesture =
      t >= 35.8 ? "cheer" :
      t >= 32.2 ? "whisper" :
      t >= 28.4 ? "present" :
      t >= 25.0 ? "shrug" :
      t >= 21.8 ? "headHold" :
      t >= 18.2 ? "headHold" :
      t >= 14.2 ? "stop" :
      t >= 10.2 ? "pointDown" :
      t >= 6.8 ? "talk" :
      t >= 3.0 ? "pointDown" :
      t >= 1.5 ? "point" :
      "think";

    const workGesture: Gesture =
      t >= 35.8 ? "thumbsUp" :
      t >= 32.2 ? "pointLeft" :
      t >= 28.4 ? "clap" :
      t >= 25.0 ? "talk" :
      t >= 14.2 ? "panic" :
      t >= 6.8 ? "shrug" :
      t >= 3.0 ? "hips" :
      "cross";

    const engShv = shiver(t, 18.2, 22.8, 0.03, 32);
    const wrkShv = shiver(t, 14.2, 23.0, 0.038, 36);

    // Engineer positioned FOREGROUND LEFT (z=2.0) for real depth separation!
    placeCharacter(
      stage,
      {
        id: "engineer",
        seed: 1,
        outfit: ENGINEER,
        x: -1.05 + recEng.dx + engShv,
        y: 0.24 + jEng.dy,
        z: t >= 28.4 && t < 32.2 ? 2.15 : 2.0,
        scale: b1.sy * jEng.sy * bEng.sy,
        dirX: 0.35,
        dirZ: 1,
        expr: engExpr,
        front: {
          mode: "stand",
          gesture: engGesture,
          gestureT: t,
          tilt: b1.tilt + recEng.tilt,
          headTilt: b1.headTilt + headNod(t, 0.6, 2.2, 5, 5),
          blink: autoBlink(t, 1, 3.1, 0.14),
        },
      },
      this.tmpPos, this.camRight, sunDir, light, t, this.fps,
    );

    // Worker positioned MIDGROUND RIGHT (z=0.15) — true cinema depth, NOT side-by-side!
    placeCharacter(
      stage,
      {
        id: "worker",
        seed: 2,
        outfit: WORKER,
        x: 1.15 + wrkShv,
        y: 0.24 + jWrk.dy,
        z: t >= 28.4 && t < 32.2 ? -1.65 : 0.15,
        scale: b2.sy * jWrk.sy * bWrk.sy,
        dirX: -0.35,
        dirZ: 1,
        expr: workExpr,
        front: {
          mode: "stand",
          gesture: workGesture,
          gestureT: t + 0.65,
          tilt: b2.tilt + (workGesture === "panic" ? Math.sin(t * 14) * 4.5 : 0),
          headTilt: b2.headTilt + (workGesture === "shrug" ? -6 : 0),
          blink: autoBlink(t, 2, 2.7, 0.14),
        },
      },
      this.tmpPos, this.camRight, sunDir, light, t, this.fps,
    );

    // Comic Accent FX synced to key cuts
    if (t >= 14.3 && t < 15.5) stage.fx.push({ key: "hitBurst", cw: 220, ch: 220, draw: (p) => fxBurst(p, (t - 14.3) % 0.8, "#ff6b3d", 9, 20, 88), x: 0.0, y: 0.82, z: 0.65, w: 1.15, h: 1.15 });
    if (t >= 21.8 && t < 23.2) stage.fx.push({ key: "kinkBurst", cw: 220, ch: 220, draw: (p) => fxBurst(p, (t - 21.8) % 0.8, "#ffdd55", 10, 22, 95), x: 0.0, y: 0.95, z: 0.35, w: 1.45, h: 1.45 });
    if (t >= 32.2 && t < 34.4) stage.fx.push({ key: "secretBulb", cw: 200, ch: 200, draw: (p) => fxBulb(p, (t - 32.2) % 1.0), x: -1.05, y: 2.38, z: 2.0, w: 0.72, h: 0.72 });
    if (t >= 36.2) {
      stage.fx.push({ key: "payoffStars", cw: 200, ch: 200, draw: (p) => fxStars(p, (t - 36.2) % 1.0), x: 0.0, y: 1.75, z: 1.1, w: 0.95, h: 0.95 });
      stage.fx.push({ key: "endRing", cw: 200, ch: 200, draw: (p) => fxRing(p, (t - 36.2) % 1.0), x: -1.05, y: 1.38, z: 2.0, w: 0.88, h: 0.88 });
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: cam.dof, focus: cam.focus },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new RailsV3Scene();
const engine = new L8novaEngine(canvas, story, {
  multisampling: 4,
  grain: true,
  grainAmount: 0.006,
  worldInk: false,
});
attachBrowserBridge(engine, story);
engine.renderFrame(0);
