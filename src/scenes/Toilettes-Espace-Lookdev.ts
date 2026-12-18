// Toilettes dans l'espace — Look-Dev v1 (L8NOVA v2.1 validated bright 2D-in-3D style).
// 2 sets (12 s = 360 frames @ 30 FPS):
//   1. ISS Bathroom / WHC (bright riveted walls, checkered floor, Earth porthole, floating water droplets,
//      3D space toilet with suction funnel hose + yellow thigh straps + red warning sign).
//   2. Recycling & Control Room (bright slate room, banner above water-recycling diagram showing 98% recovery,
//      3 clearly separated active characters with coffee & shocked reaction).
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { SpringCameraRig, CameraKeyframe, movingHold } from "../core/camera-rig";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, Expr, fxStars } from "../core/toon";

const FPS = 30;
const TOTAL_FRAMES = 360;

// ---- Cast ----
const ASTRO: Outfit = createOutfit({
  jacket: "#f4f6fa",
  pants: "#2d3b52",
  boots: "#1f2430",
  hair: "#6e4e34",
  skin: "#fff0de",
  belt: "#2e6da4",
  buttons: "#d94f3d",
});

const ENGINEER: Outfit = createOutfit({
  jacket: "#2f78b8",
  pants: "#243044",
  boots: "#1d1a22",
  hat: "hair",
  hair: "#3c3c46",
  skin: "#ffe9d6",
  buttons: "#f7d45b",
  build: "stout",
});

const FLIGHT_DOC: Outfit = createOutfit({
  jacket: "#e69a1f",
  pants: "#253145",
  boots: "#1c1a20",
  hat: "hair",
  hair: "#4a3328",
  skin: "#f6d6be",
  buttons: "#232a36",
});

// ---- Procedural Rich CanvasTextures ----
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

function checkeredFloorTex(rx = 6, ry = 6, darkCol = "#2e394d", lightCol = "#edf1f7"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 512);
  const n = 4;
  const s = 512 / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const light = (x + y) % 2 === 0;
      g.fillStyle = light ? lightCol : darkCol;
      g.fillRect(x * s, y * s, s, s);
      g.strokeStyle = light ? "rgba(120,140,170,0.32)" : "rgba(255,255,255,0.08)";
      g.lineWidth = 4;
      g.strokeRect(x * s + 2, y * s + 2, s - 4, s - 4);
    }
  }
  return texFrom(c, rx, ry);
}

function bulkheadTex(base = "#7388a8", rx = 4, ry = 2): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 512);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  const cols = 2, rows = 2;
  const pw = 512 / cols, ph = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * pw, y = r * ph;
      const gr = g.createLinearGradient(x, y, x, y + ph);
      gr.addColorStop(0, "rgba(255,255,255,0.14)");
      gr.addColorStop(0.5, "rgba(255,255,255,0.02)");
      gr.addColorStop(1, "rgba(20,30,50,0.16)");
      g.fillStyle = gr;
      g.fillRect(x + 4, y + 4, pw - 8, ph - 8);
      g.strokeStyle = "#313e54";
      g.lineWidth = 6;
      g.strokeRect(x + 3, y + 3, pw - 6, ph - 6);
      for (const [rxp, ryp] of [
        [18, 18], [pw - 18, 18], [18, ph - 18], [pw - 18, ph - 18],
        [pw / 2, 18], [pw / 2, ph - 18], [18, ph / 2], [pw - 18, ph / 2],
      ]) {
        g.fillStyle = "#3c4a63";
        g.beginPath();
        g.arc(x + rxp, y + ryp, 5.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.38)";
        g.beginPath();
        g.arc(x + rxp - 1.5, y + ryp - 1.5, 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  return texFrom(c, rx, ry);
}

function hazardRibbonTex(stripes = 10): THREE.CanvasTexture {
  const w = 512, h = 64;
  const [c, g] = mkCanvas(w, h);
  g.fillStyle = "#f5bd14";
  g.fillRect(0, 0, w, h);
  const period = w / stripes;
  const half = period * 0.48;
  g.fillStyle = "#1c202a";
  for (let i = -2; i <= stripes + 2; i++) {
    const x = i * period;
    g.beginPath();
    g.moveTo(x, h);
    g.lineTo(x + half, h);
    g.lineTo(x + half + h * 0.75, 0);
    g.lineTo(x + h * 0.75, 0);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

function portholeSpaceTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 512);
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, "#09122b");
  bg.addColorStop(0.55, "#122b59");
  bg.addColorStop(1, "#1e4b8c");
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);
  let seed = 42;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 180; i++) {
    const sx = rand() * 512, sy = rand() * 350;
    g.fillStyle = i % 9 === 0 ? "#ffe9b8" : i % 7 === 0 ? "#bfe0ff" : "#ffffff";
    g.globalAlpha = 0.5 + rand() * 0.5;
    g.beginPath();
    g.arc(sx, sy, 0.9 + rand() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const cx = 256, cy = 820, R = 520;
  const halo = g.createRadialGradient(cx, cy, R - 18, cx, cy, R + 65);
  halo.addColorStop(0, "rgba(105,215,255,0.98)");
  halo.addColorStop(0.35, "rgba(65,175,255,0.6)");
  halo.addColorStop(1, "rgba(30,90,220,0)");
  g.fillStyle = halo;
  g.beginPath();
  g.arc(cx, cy, R + 65, 0, Math.PI * 2);
  g.fill();
  const ocean = g.createRadialGradient(cx - 80, cy - 300, 40, cx, cy, R);
  ocean.addColorStop(0, "#49c2ff");
  ocean.addColorStop(0.65, "#1b80d4");
  ocean.addColorStop(1, "#0f4c99");
  g.fillStyle = ocean;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = "#52b870";
  g.beginPath();
  g.moveTo(60, 420); g.lineTo(135, 365); g.lineTo(220, 385); g.lineTo(195, 445); g.lineTo(95, 460); g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(295, 420); g.lineTo(355, 380); g.lineTo(435, 405); g.lineTo(415, 465); g.lineTo(315, 455); g.closePath();
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.78)";
  for (const [ex, ey, ew, eh, rot] of [
    [110, 355, 76, 12, -0.15], [260, 336, 98, 14, 0.06], [390, 362, 85, 13, 0.18],
  ]) {
    g.beginPath();
    g.ellipse(ex, ey, ew, eh, rot, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  return texFrom(c, 1, 1);
}

function bannerTex(text: string, bg = "#d63230", fg = "#ffffff"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 112);
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 112);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 8;
  g.strokeRect(8, 8, 496, 96);
  g.fillStyle = fg;
  g.font = "bold 42px Arial Black, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 58);
  return texFrom(c, 1, 1);
}

/** Big ISS Water Recovery Diagram Screen (shows Urine -> Filter -> 98% Drinking Water). */
function recyclingScreenTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(1024, 512);
  g.fillStyle = "#123059";
  g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = "rgba(130,190,255,0.22)";
  g.lineWidth = 2;
  for (let x = 0; x <= 1024; x += 64) { g.beginPath(); g.moveTo(x, 62); g.lineTo(x, 512); g.stroke(); }
  for (let y = 64; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }

  // Header
  g.fillStyle = "#0b1e38";
  g.fillRect(0, 0, 1024, 62);
  g.fillStyle = "#ffd666";
  g.font = "bold 28px Consolas, monospace";
  g.fillText("ISS · ECLSS", 30, 41);
  g.fillStyle = "#48f7a6";
  g.fillText("RECYCLAGE : 98 %", 690, 41);

  // 3 flow boxes
  const boxes = [
    { x: 60, y: 185, w: 230, h: 170, col: "#e6b832", title: "1. ASPIRATION", sub: "AIR + ENTONNOIR" },
    { x: 396, y: 185, w: 230, h: 170, col: "#3ca1e8", title: "2. FILTRATION", sub: "DISTILLATION" },
    { x: 732, y: 185, w: 230, h: 170, col: "#37d48c", title: "3. EAU POTABLE", sub: "RECYCLÉE À 98 %" },
  ];
  for (const b of boxes) {
    g.fillStyle = "#0d2240";
    g.fillRect(b.x, b.y, b.w, b.h);
    g.strokeStyle = b.col;
    g.lineWidth = 8;
    g.strokeRect(b.x, b.y, b.w, b.h);
    g.fillStyle = b.col;
    g.font = "bold 26px Arial Black, Arial, sans-serif";
    g.textAlign = "center";
    g.fillText(b.title, b.x + b.w / 2, b.y + 68);
    g.fillStyle = "#eef5ff";
    g.font = "bold 21px Arial, sans-serif";
    g.fillText(b.sub, b.x + b.w / 2, b.y + 118);
  }
  // Glowing arrows
  g.fillStyle = "#ffe36e";
  for (const ax of [312, 648]) {
    g.beginPath();
    g.moveTo(ax, 250);
    g.lineTo(ax + 48, 250);
    g.lineTo(ax + 48, 232);
    g.lineTo(ax + 72, 270);
    g.lineTo(ax + 48, 308);
    g.lineTo(ax + 48, 290);
    g.lineTo(ax, 290);
    g.closePath();
    g.fill();
  }
  // Footer joke
  g.textAlign = "center";
  g.fillStyle = "#ffd666";
  g.font = "bold 28px Arial Black, Arial, sans-serif";
  g.fillText("LE CAFÉ D'AUJOURD'HUI = LE CAFÉ DE DEMAIN", 512, 435);
  return texFrom(c, 1, 1);
}

/** Build detailed 3D ISS Space Toilet (UWMS-inspired) with suction hose & yellow funnel. */
function buildSpaceToilet(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: "#b6c2d4" });
  const darkMetal = new THREE.MeshLambertMaterial({ color: "#3d495e" });
  const yellow = new THREE.MeshLambertMaterial({ color: "#f5bd14" });
  const cyan = new THREE.MeshBasicMaterial({ color: "#4cc9ff" });

  // Main titanium cabinet base
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.82), metal);
  cabinet.position.set(0, 0.425, 0);

  // Small contoured seat ring + tiny suction hole
  const seat = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 12, 24), darkMetal);
  seat.rotation.x = Math.PI / 2;
  seat.position.set(0, 0.88, 0.04);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ color: "#121824" }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.set(0, 0.86, 0.04);

  // Thigh restraints / yellow grab bars on both sides
  const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.56, 10);
  const barL = new THREE.Mesh(barGeo, yellow);
  barL.position.set(-0.42, 0.96, 0.14);
  barL.rotation.x = 0.7;
  const barR = new THREE.Mesh(barGeo, yellow);
  barR.position.set(0.42, 0.96, 0.14);
  barR.rotation.x = 0.7;

  // Suction urine hose + yellow funnel
  const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.95, 10), darkMetal);
  hose.position.set(0.56, 1.08, 0.15);
  hose.rotation.z = -0.35;
  const funnel = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 16, 1, true), yellow);
  funnel.position.set(0.75, 1.52, 0.15);
  funnel.rotation.z = -0.35;

  // Vacuum status glowing ring
  const glow = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 8, 24), cyan);
  glow.rotation.x = Math.PI / 2;
  glow.position.set(0, 0.90, 0.04);

  // Front hazard strip
  const trim = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.09), new THREE.MeshBasicMaterial({ map: hazardRibbonTex(8) }));
  trim.position.set(0, 0.78, 0.415);

  g.add(cabinet, seat, hole, barL, barR, hose, funnel, glow, trim);
  return g;
}

const CAM_KEYS: CameraKeyframe[] = [
  // Frame 0: Bright ISS bathroom wide — astronaut waving next to space toilet & floating water drops
  { t: 0.0, pos: [0.1, 1.56, 4.9], look: [0.0, 1.38, -0.8], fov: 46, halflife: 0.25 },
  // Beat 2: Punch-in on the suction toilet, yellow funnel & floating water droplets
  { t: 2.8, pos: [0.55, 1.48, 2.75], look: [0.35, 1.08, 0.3], fov: 40, halflife: 0.28 },
  // Beat 3: Bright recycling room wide — banner above 98% diagram, 3 separated chars
  { t: 5.8, pos: [-0.12, 1.82, 5.45], look: [0.0, 1.72, -1.8], fov: 48, halflife: 0.26 },
  // Beat 4: Medium punch-in on shocked engineer drinking recycled coffee
  { t: 8.8, pos: [0.52, 1.55, 3.35], look: [0.42, 1.52, -1.0], fov: 42, halflife: 0.3 },
];

class SpaceToiletLookdevScene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = FPS;
  readonly totalFrames = TOTAL_FRAMES;

  private sky!: ReturnType<typeof createSkyDome>;
  private sunDisc!: THREE.Mesh;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private roomFill!: THREE.PointLight;
  private cast!: CastRenderer;
  private camRig = new SpringCameraRig(CAM_KEYS, FPS, 0.025);
  private camRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private whc!: THREE.Group;
  private recycleRoom!: THREE.Group;
  private droplets: THREE.Mesh[] = [];

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.sun = new THREE.DirectionalLight("#fff7eb", 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight("#eef5ff", "#7b8ba6", 1.2);
    scene.add(this.hemi);
    this.roomFill = new THREE.PointLight("#dcebff", 2.5, 18, 1.2);
    this.roomFill.position.set(0, 3.2, 2.2);
    scene.add(this.roomFill);

    this.cast = new CastRenderer(scene);

    // ==================== SET 1: ISS TOILET (WHC) ====================
    this.whc = new THREE.Group();
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 32),
      new THREE.MeshLambertMaterial({ map: checkeredFloorTex(5, 5) }),
    );
    floor.rotation.x = -Math.PI / 2;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 5.2, 32, 1, true),
      new THREE.MeshLambertMaterial({ map: bulkheadTex("#788dad", 5, 2), side: THREE.BackSide }),
    );
    wall.position.y = 2.6;

    const portholeFrame = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.13, 14, 32),
      new THREE.MeshLambertMaterial({ color: "#a4b2c9" }),
    );
    portholeFrame.position.set(0, 2.38, -3.55);
    const portholeGlass = new THREE.Mesh(
      new THREE.CircleGeometry(1.06, 32),
      new THREE.MeshBasicMaterial({ map: portholeSpaceTex() }),
    );
    portholeGlass.position.set(0, 2.38, -3.58);

    // Overhead practical light + red warning sign ABOVE porthole
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.28), new THREE.MeshBasicMaterial({ color: "#fff6dc" }));
    lamp.position.set(0, 3.92, -1.6);
    const noFlushBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.48),
      new THREE.MeshBasicMaterial({ map: bannerTex("PAS DE CHASSE !") }),
    );
    noFlushBanner.position.set(0, 3.58, -3.22);

    // Space toilet
    const toilet = buildSpaceToilet();
    toilet.position.set(0.35, 0, 0.35);

    // Floating water droplets (microgravity gag!)
    const dropMat = new THREE.MeshBasicMaterial({ color: "#60d4ff", transparent: true, opacity: 0.85 });
    const dropCoords: Array<[number, number, number, number]> = [
      [0.2, 1.55, 0.45, 0.08], [0.58, 1.9, 0.35, 0.06], [0.05, 2.1, 0.25, 0.055],
      [0.85, 1.65, 0.2, 0.07], [-0.15, 1.75, 0.55, 0.05], [0.42, 2.25, 0.55, 0.065],
    ];
    for (const [dx, dy, dz, r] of dropCoords) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 14), dropMat);
      m.position.set(dx, dy, dz);
      m.userData = { baseY: dy, phase: dx * 3.1 + dy * 1.7 };
      this.droplets.push(m);
      this.whc.add(m);
    }

    this.whc.add(floor, wall, portholeFrame, portholeGlass, lamp, noFlushBanner, toilet);
    scene.add(this.whc);

    // ==================== SET 2: WATER RECYCLING ROOM ====================
    this.recycleRoom = new THREE.Group();
    const ctrlFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshLambertMaterial({ map: checkeredFloorTex(7, 7, "#4d5e78", "#d7e0ed") }),
    );
    ctrlFloor.rotation.x = -Math.PI / 2;
    const ctrlBack = new THREE.Mesh(
      new THREE.BoxGeometry(14, 6.6, 0.35),
      new THREE.MeshLambertMaterial({ map: bulkheadTex("#5d7294", 5, 2) }),
    );
    ctrlBack.position.set(0, 3.3, -3.5);
    const ctrlLamp = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.32), new THREE.MeshBasicMaterial({ color: "#fff8e8" }));
    ctrlLamp.position.set(0, 4.18, -1.6);

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.85, 0.56),
      new THREE.MeshBasicMaterial({ map: bannerTex("RECYCLAGE : 98 %", "#1f8f5f") }),
    );
    banner.position.set(0, 3.68, -3.22);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.7),
      new THREE.MeshBasicMaterial({ map: recyclingScreenTex() }),
    );
    screen.position.set(0, 2.42, -3.28);

    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.88, 0.9), new THREE.MeshLambertMaterial({ color: "#425069" }));
    desk.position.set(0, 0.44, -1.55);
    const deskTrim = new THREE.Mesh(
      new THREE.PlaneGeometry(4.44, 0.11),
      new THREE.MeshBasicMaterial({ map: hazardRibbonTex(16) }),
    );
    deskTrim.position.set(0, 0.88, -1.095);

    this.recycleRoom.add(ctrlFloor, ctrlBack, ctrlLamp, banner, screen, desk, deskTrim);
    scene.add(this.recycleRoom);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const isWHC = t < 5.8;
    this.whc.visible = isWHC;
    this.recycleRoom.visible = !isWHC;

    const light: LightKey = "indoor";
    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);
    scene.background = new THREE.Color(isWHC ? "#4d6080" : "#3f5270");
    this.hemi.intensity = 1.25;
    this.roomFill.intensity = 2.6;

    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);
    const h3 = movingHold(t, 3);

    if (isWHC) {
      // Animate floating water spheres gently upward/bobbing
      for (const d of this.droplets) {
        const { baseY, phase } = d.userData as { baseY: number; phase: number };
        d.position.y = baseY + Math.sin(t * 2.1 + phase) * 0.12;
      }
      const expr: Expr = t < 2.2 ? "shock" : "nervous";
      placeCharacter(
        stage,
        {
          id: "astro_wc",
          seed: 1,
          outfit: ASTRO,
          x: -0.78 + h1.driftX,
          y: 0,
          z: 0.25,
          scale: h1.sy,
          dirX: 0.35,
          dirZ: 1,
          expr,
          front: {
            mode: "stand",
            headTilt: h1.headTiltDeg + 5 * Math.sin(t * 2.4),
            tilt: 4 * Math.sin(t * 1.6),
            wave: 0.8,
            look: 0.4,
          },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps,
      );
    } else {
      // TECH cleanly BEHIND the desk (z = -2.15 so legs never poke through!)
      placeCharacter(
        stage,
        {
          id: "doc_wc",
          seed: 3,
          outfit: FLIGHT_DOC,
          x: -1.08 + h3.driftX,
          y: 0,
          z: -2.15,
          scale: h3.sy * 0.96,
          dirX: 0.2,
          dirZ: 1,
          expr: "smile",
          front: {
            mode: "stand",
            prop: "coffee",
            headTilt: h3.headTiltDeg,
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
          id: "astro_rec",
          seed: 1,
          outfit: ASTRO,
          x: -0.32 + h1.driftX,
          y: 0,
          z: 0.25,
          scale: h1.sy,
          dirX: 0.25,
          dirZ: 1,
          expr: "grin",
          front: {
            mode: "stand",
            prop: "coffee",
            headTilt: h1.headTiltDeg - 4,
            tilt: 3,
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
          id: "eng_rec",
          seed: 2,
          outfit: ENGINEER,
          x: 0.56 + h2.driftX,
          y: 0,
          z: 0.05,
          scale: h2.sy,
          dirX: -0.15,
          dirZ: 1,
          expr: "shock",
          front: {
            mode: "stand",
            headTilt: h2.headTiltDeg + 6 * Math.sin(t * 4.5),
            tilt: -5 * Math.sin(t * 3.0),
            wave: 1.0,
            look: -0.3,
          },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps,
      );
      if (t >= 8.8) {
        stage.fx.push({
          key: "shockStars",
          cw: 220,
          ch: 220,
          draw: (p) => fxStars(p, (t - 8.8) % 1.0),
          x: 0.56,
          y: 1.98,
          z: 0.08,
          w: 0.55,
          h: 0.55,
        });
      }
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: {
        cInf: isWHC ? 4 : 3.5,
        focus: isWHC ? [0.15, 1.25, 0.25] : [0.1, 1.5, -0.3],
      },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new SpaceToiletLookdevScene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);