// Pourquoi les rails de train parfaits se tordent — L8NOVA v2 (Ricks Clips Canyon Edition)
// 41.24 s = 1237 frames @ 30 FPS — 100% self-contained Three.js (zero external downloads, lightweight for 8 GB RAM)
// Upgrades vs v1:
//  - True 3/4 canyon perspective vanishing point along the railway (matching Ricks Clips composition!)
//  - Organic layered noise CanvasTextures (real crushed gravel + bumpMap, weathered wood grain, striated red-rock canyon — zero rectangles!)
//  - Extruded I-beam steel rail profile with glossy specular top head + dark iron tie plates & bolts
//  - Sculpted vertex-displaced terracotta canyon cliff wall on the right + distant haze (FogExp2) + saguaro cacti + wooden telegraph poles with sagging catenary wires + soaring birds
//  - Continuous smooth single-bell MovimentoCameraRig v3 (stronger continuous drift to eliminate dead rests & multi-peak stop-go!)
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { movingHold } from "../core/camera-rig";
import { MovimentoCameraRig, Trilha, pico, picoSuave, freioLongo } from "../core/smooth-camera";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, Gesture, fxBurst, fxBulb, fxRing, fxStars } from "../core/toon";
import { bounceReact } from "../core/acting";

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
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 3): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise2(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function texFrom(c: HTMLCanvasElement, rx = 1, ry = 1, isColor = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4; // lighter on 8 GB shared GPU RAM
  return t;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Crisp crushed railway ballast (color + matching bumpMap)
function buildBallastTextures(rx = 18, ry = 2.6): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const S = 256;
  const [cCol, gCol] = mkCanvas(S, S);
  const [cBmp, gBmp] = mkCanvas(S, S);
  const imgC = gCol.createImageData(S, S);
  const imgB = gBmp.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = fbm(x / 18, y / 18, 3);
      const fine = hash2(x * 1.7, y * 1.3);
      const h = n * 0.65 + fine * 0.35;
      const i = (y * S + x) * 4;
      imgC.data[i] = Math.round(lerpNum(88, 178, h));
      imgC.data[i + 1] = Math.round(lerpNum(80, 165, h));
      imgC.data[i + 2] = Math.round(lerpNum(74, 152, h));
      imgC.data[i + 3] = 255;

      const b = Math.round(lerpNum(40, 235, h));
      imgB.data[i] = b;
      imgB.data[i + 1] = b;
      imgB.data[i + 2] = b;
      imgB.data[i + 3] = 255;
    }
  }
  gCol.putImageData(imgC, 0, 0);
  gBmp.putImageData(imgB, 0, 0);

  // Scattered rounded gravel stones for readable close-up crunch
  for (let k = 0; k < 520; k++) {
    const px = hash2(k, 1.3) * S;
    const py = hash2(k, 7.9) * S;
    const r = 1.6 + hash2(k, 3.1) * 3.1;
    const shade = hash2(k, 5.7);
    const v = Math.round(lerpNum(92, 198, shade));
    gCol.fillStyle = `rgb(${v + 6},${v},${v - 8})`;
    gCol.beginPath();
    gCol.ellipse(px, py, r * 1.15, r * 0.85, shade * Math.PI, 0, Math.PI * 2);
    gCol.fill();

    const bv = Math.round(lerpNum(150, 255, shade));
    gBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
    gBmp.beginPath();
    gBmp.ellipse(px, py, r, r * 0.8, shade * Math.PI, 0, Math.PI * 2);
    gBmp.fill();
  }

  return {
    map: texFrom(cCol, rx, ry, true),
    bumpMap: texFrom(cBmp, rx, ry, false),
  };
}

// Organic weathered timber grain for wooden sleepers
function buildWoodTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = mkCanvas(S, S);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const warp = fbm(x / 10, y / 44, 3);
      const streak = Math.sin((x / 5.5 + warp * 4.2) * Math.PI) * 0.5 + 0.5;
      const grit = hash2(x * 0.9, y * 1.9) * 0.18;
      const h = Math.min(1, streak * 0.72 + warp * 0.25 + grit * 0.2);
      const i = (y * S + x) * 4;
      img.data[i] = Math.round(lerpNum(68, 128, h));
      img.data[i + 1] = Math.round(lerpNum(44, 86, h));
      img.data[i + 2] = Math.round(lerpNum(28, 56, h));
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return texFrom(c, 1, 1, true);
}

// Organic striated terracotta canyon rock (smooth natural strata, zero rectangles!)
function buildCanyonTextures(rx = 3, ry = 1): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const S = 256;
  const [cCol, gCol] = mkCanvas(S, S);
  const [cBmp, gBmp] = mkCanvas(S, S);
  const imgC = gCol.createImageData(S, S);
  const imgB = gBmp.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nx = x / 42;
      const ny = y / 42;
      const warp = fbm(nx, ny, 3);
      // Organic wavy sedimentary layers
      const strata =
        Math.sin((y / S) * Math.PI * 11.0 + warp * 3.8) * 0.5 + 0.5;
      // Vertical canyon fissure accent
      const fissure = Math.abs(Math.sin((x / S) * Math.PI * 6.0 + warp * 2.1));
      const shade = Math.min(1, Math.max(0, strata * 0.52 + warp * 0.34 + fissure * 0.22));
      const vGrad = 1.0 - (y / S) * 0.28; // brighter upper cliff, richer deeper base

      const i = (y * S + x) * 4;
      imgC.data[i] = Math.round(Math.min(255, lerpNum(142, 232, shade) * vGrad));
      imgC.data[i + 1] = Math.round(Math.min(255, lerpNum(62, 134, shade) * vGrad));
      imgC.data[i + 2] = Math.round(Math.min(255, lerpNum(38, 86, shade) * vGrad));
      imgC.data[i + 3] = 255;

      const b = Math.round(lerpNum(30, 240, shade));
      imgB.data[i] = b;
      imgB.data[i + 1] = b;
      imgB.data[i + 2] = b;
      imgB.data[i + 3] = 255;
    }
  }
  gCol.putImageData(imgC, 0, 0);
  gBmp.putImageData(imgB, 0, 0);
  return {
    map: texFrom(cCol, rx, ry, true),
    bumpMap: texFrom(cBmp, rx, ry, false),
  };
}

// Fine dusty desert sand with soft wind ripples
function buildDesertTexture(rx = 18, ry = 14): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = mkCanvas(S, S);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = fbm(x / 32, y / 32, 3);
      const ripple = Math.sin((y / 14 + n * 1.8) * Math.PI) * 0.5 + 0.5;
      const grain = hash2(x * 1.3, y * 1.7) * 0.14;
      const h = n * 0.55 + ripple * 0.3 + grain;
      const i = (y * S + x) * 4;
      img.data[i] = Math.round(lerpNum(178, 224, h));
      img.data[i + 1] = Math.round(lerpNum(138, 178, h));
      img.data[i + 2] = Math.round(lerpNum(96, 132, h));
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return texFrom(c, rx, ry, true);
}

function heatGlowTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, "rgba(255, 195, 70, 0.85)");
  grad.addColorStop(0.5, "rgba(255, 90, 25, 0.42)");
  grad.addColorStop(1, "rgba(255, 40, 0, 0.0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return texFrom(c, 1, 1, true);
}

// Build authentic I-beam rail segment aligned along X-axis
function createRailSegmentGeometry(length: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Cross section in (Z, Y) plane, then rotated around Y so extrusion runs along X
  s.moveTo(-0.085, 0.0);
  s.lineTo(0.085, 0.0);
  s.lineTo(0.085, 0.032);
  s.lineTo(0.024, 0.048);
  s.lineTo(0.024, 0.132);
  s.lineTo(0.056, 0.15);
  s.lineTo(0.056, 0.188);
  s.quadraticCurveTo(0.0, 0.205, -0.056, 0.188);
  s.lineTo(-0.056, 0.15);
  s.lineTo(-0.024, 0.132);
  s.lineTo(-0.024, 0.048);
  s.lineTo(-0.085, 0.032);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 4,
  });
  // Center extrusion along Z, then rotate +90° around Y so length runs along X
  geo.translate(0, 0, -length * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// ---- Continuous Single-Bell Camera (3/4 Canyon Vanishing Point + active drift!) ----
// Every move is spaced cleanly so smooth_camera.py gets crisp single-peak bells & minimal dead rest!
const camRig = new MovimentoCameraRig(
  {
    baseFov: 50,
    posX: new Trilha(-3.4, 0.04)
      .add(0.0, 4.2, 0.7, picoSuave)
      .add(5.2, 3.8, 0.9, picoSuave)
      .add(10.2, 3.8, -0.7, picoSuave)
      .add(15.0, 3.8, 0.85, pico)
      .add(19.8, 3.6, -0.8, picoSuave)
      .add(24.6, 3.6, 0.7, picoSuave)
      .add(29.4, 3.8, -0.75, pico)
      .add(34.4, 4.2, 0.65, picoSuave),
    posY: new Trilha(2.25, -0.004)
      .add(4.8, 3.4, -0.28, picoSuave)
      .add(9.8, 3.4, 0.42, picoSuave)
      .add(14.8, 3.2, -0.25, picoSuave)
      .add(19.6, 3.2, 0.65, picoSuave)
      .add(24.4, 3.2, -0.45, picoSuave)
      .add(29.2, 3.2, 0.35, picoSuave)
      .add(34.2, 3.6, 0.15, picoSuave),
    posZ: new Trilha(9.4, -0.025)
      .add(4.8, 3.6, -0.65, picoSuave)
      .add(9.8, 3.6, 0.75, picoSuave)
      .add(14.8, 3.4, -0.7, picoSuave)
      .add(19.6, 3.4, 0.95, picoSuave)
      .add(24.4, 3.4, -0.55, picoSuave)
      .add(29.2, 3.4, 0.65, picoSuave)
      .add(34.2, 3.8, -0.35, picoSuave),
    lookX: new Trilha(0.05, 0.0)
      .add(5.0, 3.4, -0.1, freioLongo)
      .add(14.6, 3.4, 0.1, picoSuave)
      .add(19.8, 3.4, -0.1, picoSuave)
      .add(28.4, 3.4, 0.12, picoSuave)
      .add(34.2, 3.8, -0.05, picoSuave),
    lookY: new Trilha(1.18, 0.002)
      .add(4.8, 3.0, -0.12, picoSuave)
      .add(10.0, 3.0, 0.12, picoSuave)
      .add(19.6, 3.0, 0.05, picoSuave),
    lookZ: new Trilha(0.25, 0.0),
    logZoom: new Trilha(0.0, 0.006)
      .addArrive(6.2, 2.8, 0.06, picoSuave)
      .add(11.0, 3.2, -0.06, picoSuave)
      .addArrive(15.6, 2.8, 0.08, pico)
      .add(20.4, 3.2, -0.08, picoSuave)
      .addArrive(24.8, 2.6, 0.05, picoSuave)
      .add(29.6, 3.2, -0.05, picoSuave)
      .addArrive(35.0, 3.0, 0.06, picoSuave),
    bankDeg: new Trilha(-0.6, 0.015)
      .add(5.0, 3.4, 0.75, picoSuave)
      .add(14.6, 3.4, -0.95, picoSuave)
      .add(19.8, 3.2, 1.15, picoSuave)
      .add(25.0, 3.4, -0.95, picoSuave)
      .add(34.2, 3.8, 0.45, picoSuave),
  },
  FPS,
);

class RailsV2Scene implements L8novaScene {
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

  // Segmented I-beam steel rails so they can expand, close gaps, & buckle in an S-curve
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
  private birds: Array<{ grp: THREE.Group; baseX: number; baseY: number; baseZ: number; speed: number; seed: number }> = [];
  private wheelset!: THREE.Group;
  private tgvNose!: THREE.Group;

  private buildCactus(mat: THREE.MeshStandardMaterial, scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.55, 8), mat);
    trunk.position.y = 0.775;
    trunk.castShadow = true;
    g.add(trunk);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mat);
    cap.position.y = 1.55;
    g.add(cap);

    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.55, 7), mat);
    armL.position.set(-0.24, 0.96, 0);
    armL.rotation.z = 0.45;
    g.add(armL);
    const armLUp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.48, 7), mat);
    armLUp.position.set(-0.37, 1.32, 0);
    g.add(armLUp);

    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.48, 7), mat);
    armR.position.set(0.22, 0.78, 0);
    armR.rotation.z = -0.42;
    g.add(armR);
    const armRUp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.42, 7), mat);
    armRUp.position.set(0.34, 1.1, 0);
    g.add(armRUp);

    g.scale.setScalar(scale);
    return g;
  }

  private buildTelegraphPole(poleMat: THREE.MeshStandardMaterial, ceramicMat: THREE.MeshStandardMaterial): THREE.Group {
    const g = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 8), poleMat);
    mast.position.y = 2.3;
    mast.castShadow = true;
    g.add(mast);

    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.09), poleMat);
    cross.position.set(0, 4.15, 0);
    g.add(cross);

    for (const dx of [-0.58, 0.58]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 6), ceramicMat);
      ins.position.set(dx, 4.24, 0);
      g.add(ins);
    }
    return g;
  }

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");

    // Soft atmospheric canyon haze for instant depth
    this.fog = new THREE.FogExp2("#c7e2f7", 0.011);
    scene.fog = this.fog;

    this.sun = new THREE.DirectionalLight("#fff5df", 3.15);
    this.sun.position.set(-8, 16, 12);
    this.sun.castShadow = true;
    scene.add(this.sun);

    this.hemi = new THREE.HemisphereLight("#c2e2ff", "#9b6d4e", 1.18);
    scene.add(this.hemi);

    this.cast = new CastRenderer(scene);

    // ---- Desert Ground (organic noise sand) ----
    const desertTex = buildDesertTexture(24, 18);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 90),
      new THREE.MeshStandardMaterial({ map: desertTex, roughness: 0.94 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(6, -0.02, -4);
    ground.receiveShadow = true;
    scene.add(ground);

    // ---- Sloped Gravel Ballast Embankment (color + bumpMap) ----
    const ballastTex = buildBallastTextures(26, 3.2);
    const ballastShape = new THREE.Shape();
    ballastShape.moveTo(-2.15, 0);
    ballastShape.lineTo(2.15, 0);
    ballastShape.lineTo(1.45, 0.24);
    ballastShape.lineTo(-1.45, 0.24);
    ballastShape.closePath();
    const ballastGeo = new THREE.ExtrudeGeometry(ballastShape, { depth: 56, bevelEnabled: false });
    ballastGeo.translate(0, 0, -28);
    ballastGeo.rotateY(Math.PI / 2);
    const ballast = new THREE.Mesh(
      ballastGeo,
      new THREE.MeshStandardMaterial({
        map: ballastTex.map,
        bumpMap: ballastTex.bumpMap,
        bumpScale: 0.06,
        roughness: 0.96,
      }),
    );
    ballast.position.set(6, -0.02, 0);
    ballast.receiveShadow = true;
    scene.add(ballast);

    // ---- Sculpted Terracotta Canyon Wall (framing right/back side like Ricks Clips!) ----
    const canyonTex = buildCanyonTextures(4, 1.5);
    const canyonMat = new THREE.MeshStandardMaterial({
      map: canyonTex.map,
      bumpMap: canyonTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.91,
    });

    const makeMesa = (
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rotY: number,
      tint = "#ffffff",
    ) => {
      const geo = new THREE.BoxGeometry(w, h, d, 14, 10, 6);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        const hNorm = (vy + h * 0.5) / h; // 0 bottom -> 1 top
        // Natural tapered mesa silhouette
        const taper = 1.0 - hNorm * 0.22;
        const n = fbm((vx + x) * 0.28, (vy + 4) * 0.42 + vz * 0.2, 3);
        const ledge = Math.sin(vy * 0.85 + n * 2.1) * 0.32;
        vx *= taper;
        vz += (n - 0.5) * 1.6 + ledge;
        if (vy > h * 0.42) vy += (n - 0.5) * 0.7;
        pos.setXYZ(i, vx, vy, vz);
      }
      geo.computeVertexNormals();
      const mat = tint === "#ffffff" ? canyonMat : canyonMat.clone();
      if (tint !== "#ffffff") mat.color = new THREE.Color(tint);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, h * 0.42 - 0.4, z);
      mesh.rotation.y = rotY;
      mesh.receiveShadow = true;
      scene.add(mesh);
    };

    // Sculpted terracotta canyon ridge pushed back & lowered so blue sky fills top 40%
    makeMesa(9.5, -18.5, 22, 6.2, 6.2, -0.22);
    makeMesa(25.0, -16.5, 18, 6.8, 5.8, -0.32, "#ebb89c");
    makeMesa(-7.5, -21.0, 16, 4.8, 5.5, 0.16, "#dba98d");
    // Distant cool-tinted mesas fading softly into atmospheric sky haze
    makeMesa(37.0, -24.0, 22, 5.8, 6.5, -0.12, "#a8b4d0");
    makeMesa(-22.0, -28.0, 18, 4.5, 6.0, 0.22, "#adb9d4");

    // ---- Desert Props: Saguaro Cacti, Rocks, Telegraph Poles & Sagging Wires ----
    const cactusMat = new THREE.MeshStandardMaterial({ color: "#5d7d4d", roughness: 0.86 });
    const cactusSpots: Array<[number, number, number]> = [
      [-1.8, -3.6, 0.92],
      [3.2, -3.9, 1.15],
      [6.8, -3.4, 0.84],
      [11.4, -3.8, 1.22],
      [16.0, -3.5, 0.95],
      [-4.2, -4.6, 0.78],
      [4.9, 3.1, 0.72],
    ];
    for (const [cx, cz, cs] of cactusSpots) {
      const c = this.buildCactus(cactusMat, cs);
      c.position.set(cx, 0, cz);
      c.rotation.y = (cx * 1.7) % Math.PI;
      scene.add(c);
    }

    const rockMat = new THREE.MeshStandardMaterial({ color: "#b66844", roughness: 0.92 });
    for (let i = 0; i < 14; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 4) * 0.14, 0), rockMat);
      const rx = -6 + i * 2.1;
      const rz = -3.1 - (i % 4) * 1.15;
      r.scale.set(1.3, 0.7, 1.1);
      r.position.set(rx, 0.08, rz);
      r.rotation.set(i * 0.5, i * 1.1, 0);
      scene.add(r);
    }

    const poleMat = new THREE.MeshStandardMaterial({ color: "#5c402c", roughness: 0.92 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: "#dce6ea", roughness: 0.35 });
    const wireMat = new THREE.LineBasicMaterial({ color: "#2d282c" });
    const poleXs = [-7, 2.5, 12, 21.5, 31];
    for (let p = 0; p < poleXs.length; p++) {
      const pole = this.buildTelegraphPole(poleMat, ceramicMat);
      pole.position.set(poleXs[p], 0, -3.25);
      scene.add(pole);

      if (p < poleXs.length - 1) {
        const x1 = poleXs[p];
        const x2 = poleXs[p + 1];
        for (const dz of [-0.58, 0.58]) {
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(x1, 4.24, -3.25 + dz),
            new THREE.Vector3((x1 + x2) * 0.5, 3.68, -3.25 + dz),
            new THREE.Vector3(x2, 4.24, -3.25 + dz),
          );
          const pts = curve.getPoints(12);
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          scene.add(new THREE.Line(lineGeo, wireMat));
        }
      }
    }

    // Distant soaring birds (subtle life in the sky!)
    const birdMat = new THREE.MeshBasicMaterial({ color: "#2b2a33", side: THREE.DoubleSide });
    const birdSpecs: Array<[number, number, number, number]> = [
      [-1.5, 4.6, -13.5, 0.65],
      [4.2, 5.2, -14.5, 0.52],
      [9.5, 4.9, -14.0, 0.72],
    ];
    for (let b = 0; b < birdSpecs.length; b++) {
      const [bx, by, bz, spd] = birdSpecs[b];
      const grp = new THREE.Group();
      const wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.1), birdMat);
      wingL.position.x = -0.22;
      wingL.rotation.z = 0.28;
      const wingR = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.1), birdMat);
      wingR.position.x = 0.22;
      wingR.rotation.z = -0.28;
      grp.add(wingL, wingR);
      grp.position.set(bx, by, bz);
      scene.add(grp);
      this.birds.push({ grp, baseX: bx, baseY: by, baseZ: bz, speed: spd, seed: b * 2.1 });
    }

    // ---- Weathered Wood Sleepers (switching to concrete for TGV modern beat!) + Tie Plates ----
    const woodTex = buildWoodTexture();
    this.sleeperMatWood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 });
    this.sleeperMatConcrete = new THREE.MeshStandardMaterial({ color: "#cdd0d4", roughness: 0.85 });
    const tiePlateMat = new THREE.MeshStandardMaterial({ color: "#2c2a2e", metalness: 0.65, roughness: 0.52 });
    const sleeperGeo = new THREE.BoxGeometry(0.32, 0.14, 2.38);
    const plateGeo = new THREE.BoxGeometry(0.24, 0.03, 0.26);

    for (let i = -24; i <= 38; i++) {
      const sx = i * 0.72;
      const s = new THREE.Mesh(sleeperGeo, this.sleeperMatWood);
      s.position.set(sx, 0.25, 0);
      s.receiveShadow = true;
      s.castShadow = true;
      scene.add(s);
      this.sleepers.push(s);

      for (const rz of [-0.65, 0.65]) {
        const plate = new THREE.Mesh(plateGeo, tiePlateMat);
        plate.position.set(sx, 0.33, rz);
        scene.add(plate);
      }
    }

    // ---- Extruded I-Beam Steel Rails (seamless welded look when gap === 0!) ----
    this.railMat = new THREE.MeshStandardMaterial({
      color: "#c8d0d8",
      metalness: 0.8,
      roughness: 0.26,
      emissive: "#000000",
    });
    const segLen = this.TRACK_LEN / this.SEGS;
    const railGeo = createRailSegmentGeometry(segLen * 1.03);
    for (let i = 0; i < this.SEGS; i++) {
      const rf = new THREE.Mesh(railGeo, this.railMat);
      const rb = new THREE.Mesh(railGeo, this.railMat);
      rf.castShadow = true;
      rb.castShadow = true;
      scene.add(rf, rb);
      this.railsFront.push(rf);
      this.railsBack.push(rb);
    }

    // ---- Red Compression Arrows (placed cleanly above the steel rail heads, zero torso clash!) ----
    this.arrowsGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: "#ff3326",
      emissive: "#b81208",
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    this.arrowLeft = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.88, 10), arrowMat);
    this.arrowLeft.rotation.z = -Math.PI / 2;
    this.arrowRight = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.88, 10), arrowMat);
    this.arrowRight.rotation.z = Math.PI / 2;
    this.arrowsGroup.add(this.arrowLeft, this.arrowRight);
    this.arrowsGroup.visible = false;
    scene.add(this.arrowsGroup);

    // ---- Hydraulic Tension Clamps (modern CWR payoff at 34.4s+) ----
    this.clampGroup = new THREE.Group();
    const clampMat = new THREE.MeshStandardMaterial({ color: "#e8b423", metalness: 0.55, roughness: 0.35 });
    for (const cx of [-2.0, -0.7, 0.7, 2.0]) {
      for (const cz of [-0.65, 0.65]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.32), clampMat);
        c.position.set(cx, 0.42, cz);
        this.clampGroup.add(c);
      }
    }
    this.clampGroup.visible = false;
    scene.add(this.clampGroup);

    // ---- Heat Shimmer Sprites (soft glow, zero InkPass borders!) ----
    const hTex = heatGlowTex();
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: hTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      sp.position.set((i - 3.5) * 1.4, 0.82, 0);
      sp.scale.set(1.5, 1.85, 1);
      scene.add(sp);
      this.heatSprites.push({ sp, seed: i * 0.41 });
    }

    // ---- Old Train Wheelset (24.2–28.0s beat) ----
    this.wheelset = new THREE.Group();
    const wheelMat = new THREE.MeshStandardMaterial({ color: "#3b424c", metalness: 0.72, roughness: 0.32 });
    const wGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 18);
    wGeo.rotateX(Math.PI / 2);
    const wF = new THREE.Mesh(wGeo, wheelMat);
    wF.position.set(0, 0, 0.65);
    const wB = new THREE.Mesh(wGeo, wheelMat);
    wB.position.set(0, 0, -0.65);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.48, 10), wheelMat);
    axle.rotation.x = Math.PI / 2;
    this.wheelset.add(wF, wB, axle);
    this.wheelset.visible = false;
    scene.add(this.wheelset);

    // ---- Sleek TGV Nose (28.6–33.8s beat) ----
    this.tgvNose = new THREE.Group();
    const tgvBodyMat = new THREE.MeshStandardMaterial({ color: "#eef2f6", metalness: 0.35, roughness: 0.22 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: "#2d6cdf", roughness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#1c2b3a", metalness: 0.85, roughness: 0.1 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.55, 1.65), tgvBodyMat);
    body.position.set(-2.2, 1.32, 0);
    this.tgvNose.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.2, 14), tgvBodyMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.set(1.6, 1.12, 0);
    this.tgvNose.add(nose);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.69), stripeMat);
    stripe.position.set(-2.2, 1.12, 0);
    this.tgvNose.add(stripe);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 1.2), glassMat);
    win.position.set(0.2, 1.65, 0);
    this.tgvNose.add(win);
    this.tgvNose.visible = false;
    scene.add(this.tgvNose);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const cam = camRig.sample(frame);

    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    // Smooth atmospheric lighting shift: crisp blue desert day -> warm amber heatwave (7–23.6s) -> crisp day
    const heat =
      t >= 7.0 && t < 24.0
        ? Math.min(1.0, (t - 7.0) / 3.0) * (1.0 - Math.max(0, (t - 23.0) / 1.0))
        : 0.0;
    const light: LightKey = heat > 0.45 ? "sunset" : "day";
    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    const daySky = new THREE.Color("#9fd2f5");
    const hotSky = new THREE.Color("#f7b67a");
    const bg = daySky.clone().lerp(hotSky, heat * 0.72);
    scene.background = bg;
    this.fog.color.copy(bg);
    this.fog.density = 0.013 + heat * 0.008;
    this.hemi.intensity = 1.22;

    // Gentle soaring birds
    for (const b of this.birds) {
      b.grp.position.set(b.baseX + t * b.speed * 0.35, b.baseY + Math.sin(t * 1.4 + b.seed) * 0.25, b.baseZ);
      const flap = Math.sin(t * 5.2 + b.seed) * 0.28;
      b.grp.children[0].rotation.z = flap;
      b.grp.children[1].rotation.z = -flap;
    }

    // Concrete sleepers appear for modern TGV welded rail (28.0s+)
    const isModern = t >= 28.0;
    for (const s of this.sleepers) {
      s.material = isModern ? this.sleeperMatConcrete : this.sleeperMatWood;
    }

    // Rail heat glow & expansion gap math
    const glowAmt = heat * 0.65;
    this.railMat.color.set("#cfd6de").lerp(new THREE.Color("#ff6e2a"), glowAmt * 0.85);
    this.railMat.emissive.set("#ff3b08").multiplyScalar(glowAmt * 0.52);

    let gap = 0.0;
    if (t < 9.5) gap = 0.48;
    else if (t < 15.2) gap = 0.48 * (1 - (t - 9.5) / 5.7);
    else if (t >= 24.2 && t < 28.0) gap = 0.36;
    else gap = 0.0;

    // Violent S-curve sun kink buckling at t = 22.12s!
    let kink = 0.0;
    if (t >= 19.5 && t < 24.1) {
      if (t < 22.0) kink = 0.25 * ((t - 19.5) / 2.5);
      else kink = 0.25 + 1.18 * Math.min(1.0, (t - 22.0) / 0.55);
    }

    const segLen = this.TRACK_LEN / this.SEGS;
    const mid = this.SEGS / 2;
    for (let i = 0; i < this.SEGS; i++) {
      let x = (i - mid + 0.5) * segLen;
      if (i < mid) x -= gap * 0.5;
      else x += gap * 0.5;

      const env = Math.exp(-Math.pow(x / 3.8, 2));
      const zOff = kink * Math.sin(x * 0.72) * env;
      const slope = kink * 0.72 * Math.cos(x * 0.72) * env;
      const rotY = -Math.atan(slope);

      this.railsFront[i].position.set(x, 0.34, 0.65 + zOff);
      this.railsFront[i].rotation.y = rotY;
      this.railsBack[i].position.set(x, 0.34, -0.65 + zOff);
      this.railsBack[i].rotation.y = rotY;
    }

    // Heat shimmer sprites above steel during heatwave
    for (const { sp, seed } of this.heatSprites) {
      sp.material.opacity = heat * (0.28 + Math.sin(t * 6.0 + seed * 12.0) * 0.14);
      sp.position.y = 0.72 + ((t * 0.8 + seed) % 1.0) * 0.85;
    }

    // Red compression arrows clearly centered right above the rails (zero clash with torsos!)
    const showArrows = t >= 14.4 && t < 22.0;
    this.arrowsGroup.visible = showArrows;
    if (showArrows) {
      const pulse = Math.sin(t * 10.0) * 0.15;
      this.arrowLeft.position.set(-0.92 + pulse, 0.76, 0.65);
      this.arrowRight.position.set(0.92 - pulse, 0.76, 0.65);
    }

    // Old wheelset rolling & hopping on joint gaps (24.2–28.0s)
    const showWheel = t >= 24.2 && t < 28.0;
    this.wheelset.visible = showWheel;
    if (showWheel) {
      const u = (t - 24.2) / 3.8;
      const wx = -5.5 + u * 11.0;
      const nearJoint = Math.exp(-Math.pow(wx / 0.35, 2));
      this.wheelset.position.set(wx, 0.79 + nearJoint * 0.14, 0);
      this.wheelset.rotation.z = -wx * 2.4;
    }

    // Sleek TGV gliding cleanly over continuous welded rails (28.6–33.8s)
    const showTgv = t >= 28.6 && t < 33.8;
    this.tgvNose.visible = showTgv;
    if (showTgv) {
      const u = (t - 28.6) / 3.4;
      this.tgvNose.position.set(-9.5 + u * 22.0, 0, 0);
    }

    this.clampGroup.visible = t >= 34.4;

    // ---- Cast & Ricks-style deadpan acting ----
    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);

    const engExpr =
      t >= 34.4 ? "smug" :
      t >= 28.3 ? "smug" :
      t >= 19.3 && t < 24.1 ? "worried" :
      t >= 14.4 ? "shock" :
      t >= 3.2 && t < 7.0 ? "deadpan" :
      "skeptical";

    const workExpr =
      t >= 34.4 ? "grin" :
      t >= 19.3 && t < 24.1 ? "shock" :
      t >= 7.0 ? "nervous" :
      "deadpan";

    const bEng = bounceReact(t, 22.12, 0.44, 0.14, 2);
    const bWrk = bounceReact(t, 15.22, 0.4, 0.12, 2);

    // Beat-by-beat Ricks Clips body gestures (NO frozen arm poses!)
    const engGesture: Gesture =
      t >= 34.4 ? "hips" :
      t >= 28.3 ? "present" :
      t >= 24.1 ? "shrug" :
      t >= 19.3 ? "headHold" :
      t >= 14.4 ? "pointDown" :
      t >= 10.5 ? "present" :
      t >= 7.0 ? "talk" :
      t >= 3.2 ? "pointDown" :
      "hips";

    const workGesture: Gesture =
      t >= 34.4 ? "present" :
      t >= 28.3 ? "pointLeft" :
      t >= 24.1 ? "talk" :
      t >= 14.4 ? "panic" :
      t >= 7.0 ? "hips" :
      t >= 3.2 ? "shrug" :
      "cross";

    // Subtle body lean matching each gesture
    const engTilt =
      engGesture === "pointDown" || engGesture === "present" ? 4.5 :
      engGesture === "headHold" ? Math.sin(t * 14) * 3.5 :
      engGesture === "talk" ? Math.sin(t * 3.2) * 2.8 :
      0;
    const workTilt =
      workGesture === "panic" ? Math.sin(t * 12) * 4.2 :
      workGesture === "pointLeft" ? -4.2 :
      workGesture === "talk" ? Math.sin(t * 3.6 + 1.0) * 2.6 :
      0;

    placeCharacter(
      stage,
      {
        id: "engineer",
        seed: 1,
        outfit: ENGINEER,
        x: -0.95 + h1.driftX,
        y: 0.24,
        z: 1.52,
        scale: h1.sy * bEng.sy,
        dirX: 0.35,
        dirZ: 1,
        expr: engExpr,
        front: {
          mode: "stand",
          gesture: engGesture,
          gestureT: t,
          tilt: engTilt,
          headTilt: h1.headTiltDeg + (engGesture === "shrug" ? 6 : 0),
        },
      },
      this.tmpPos,
      this.camRight,
      sunDir,
      light,
      t,
      this.fps,
    );

    placeCharacter(
      stage,
      {
        id: "worker",
        seed: 2,
        outfit: WORKER,
        x: 1.05 + h2.driftX,
        y: 0.24,
        z: 1.42,
        scale: h2.sy * bWrk.sy,
        dirX: -0.35,
        dirZ: 1,
        expr: workExpr,
        front: {
          mode: "stand",
          gesture: workGesture,
          gestureT: t + 0.7,
          tilt: workTilt,
          headTilt: h2.headTiltDeg + (workGesture === "shrug" ? -6 : 0),
        },
      },
      this.tmpPos,
      this.camRight,
      sunDir,
      light,
      t,
      this.fps,
    );

    if (t >= 15.22 && t < 16.4) {
      stage.fx.push({
        key: "hitBurst",
        cw: 220,
        ch: 220,
        draw: (p) => fxBurst(p, (t - 15.22) % 0.8, "#ff6b3d", 9, 20, 88),
        x: 0.0,
        y: 0.82,
        z: 0.65,
        w: 1.15,
        h: 1.15,
      });
    }
    if (t >= 22.1 && t < 23.4) {
      stage.fx.push({
        key: "kinkBurst",
        cw: 220,
        ch: 220,
        draw: (p) => fxBurst(p, (t - 22.1) % 0.8, "#ffdd55", 10, 22, 95),
        x: 0.0,
        y: 0.95,
        z: 0.35,
        w: 1.35,
        h: 1.35,
      });
    }
    if (t >= 33.1 && t < 35.0) {
      stage.fx.push({
        key: "secretBulb",
        cw: 200,
        ch: 200,
        draw: (p) => fxBulb(p, (t - 33.1) % 1.0),
        x: -0.95,
        y: 2.38,
        z: 1.52,
        w: 0.72,
        h: 0.72,
      });
    }
    if (t >= 38.2) {
      stage.fx.push({
        key: "payoffStars",
        cw: 200,
        ch: 200,
        draw: (p) => fxStars(p, (t - 38.2) % 1.0),
        x: 0.05,
        y: 1.72,
        z: 1.1,
        w: 0.95,
        h: 0.95,
      });
      stage.fx.push({
        key: "endRing",
        cw: 200,
        ch: 200,
        draw: (p) => fxRing(p, (t - 38.2) % 1.0),
        x: -0.95,
        y: 1.38,
        z: 1.52,
        w: 0.88,
        h: 0.88,
      });
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: 1.8, focus: [0.05, 0.95, 1.1] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new RailsV2Scene();
// worldInk: false -> true Ricks Clips look (ZERO black outlines on the 3D world!)
const engine = new L8novaEngine(canvas, story, {
  multisampling: 4,
  grain: true,
  grainAmount: 0.006,
  worldInk: false,
});
attachBrowserBridge(engine, story);
engine.renderFrame(0);
