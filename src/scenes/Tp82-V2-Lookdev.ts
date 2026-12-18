// TP-82 Look-Dev v2.1 — Bright, high-contrast 2D-in-3D environments (Ricks Clips lighting & composition).
// Fixes from v2 stills: bright indoor walls/floors (no black voids), seamless hazard stripes,
// recognizable world map continents, banner above map screen, non-overlapping characters, crisp gun silhouette.
// 4 showcase beats (12 s = 360 frames @ 30 FPS).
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
const LEONOV: Outfit = createOutfit({
  jacket: "#e69a1f",
  pants: "#232a36",
  boots: "#1d1a20",
  hair: "#6e4e34",
  skin: "#fff0de",
  belt: "#242228",
  buttons: "#f7e188",
});

const ENGINEER: Outfit = createOutfit({
  jacket: "#f2f5fa",
  pants: "#263040",
  boots: "#1e1c22",
  hat: "hair",
  hair: "#3c3c46",
  skin: "#ffe9d6",
  buttons: "#2c3a4f",
  build: "stout",
});

const TECH_2: Outfit = createOutfit({
  jacket: "#2f78b8",
  pants: "#233044",
  boots: "#1c1a20",
  hat: "hair",
  hair: "#4a3328",
  skin: "#f6d6be",
  buttons: "#e8c45a",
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

/** High-contrast checkered floor (light ceramic + slate). */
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
      if (light) {
        const gr = g.createLinearGradient(x * s, y * s, (x + 1) * s, (y + 1) * s);
        gr.addColorStop(0, "rgba(255,255,255,0.28)");
        gr.addColorStop(1, "rgba(160,180,210,0.10)");
        g.fillStyle = gr;
        g.fillRect(x * s, y * s, s, s);
      }
    }
  }
  return texFrom(c, rx, ry);
}

/** Bright riveted steel bulkhead panels (stays colorful and well-lit under indoor lights). */
function bulkheadTex(base = "#6f83a3", rx = 4, ry = 2): THREE.CanvasTexture {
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
      // Rivets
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

/** Mathematically seamless horizontal hazard stripe ribbon (no UV pinch/zig-zag). */
function hazardRibbonTex(stripes = 10): THREE.CanvasTexture {
  const w = 512, h = 64;
  const [c, g] = mkCanvas(w, h);
  g.fillStyle = "#f5bd14";
  g.fillRect(0, 0, w, h);
  const period = w / stripes;
  const half = period * 0.48;
  g.fillStyle = "#1c202a";
  // Draw shifted across left/right edges so wrap is exact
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

/** Spacecraft porthole window: deep starry space + curved glowing Earth limb + clouds. */
function portholeSpaceTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 512);
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, "#09122b");
  bg.addColorStop(0.55, "#122b59");
  bg.addColorStop(1, "#1e4b8c");
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  // Stars
  let seed = 42;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 180; i++) {
    const sx = rand() * 512, sy = rand() * 350;
    const sr = 0.9 + rand() * 2.2;
    g.fillStyle = i % 9 === 0 ? "#ffe9b8" : i % 7 === 0 ? "#bfe0ff" : "#ffffff";
    g.globalAlpha = 0.5 + rand() * 0.5;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Atmosphere glow arc
  const cx = 256, cy = 820, R = 520;
  const halo = g.createRadialGradient(cx, cy, R - 18, cx, cy, R + 65);
  halo.addColorStop(0, "rgba(105,215,255,0.98)");
  halo.addColorStop(0.35, "rgba(65,175,255,0.6)");
  halo.addColorStop(1, "rgba(30,90,220,0)");
  g.fillStyle = halo;
  g.beginPath();
  g.arc(cx, cy, R + 65, 0, Math.PI * 2);
  g.fill();

  // Earth ocean disc
  const ocean = g.createRadialGradient(cx - 80, cy - 300, 40, cx, cy, R);
  ocean.addColorStop(0, "#49c2ff");
  ocean.addColorStop(0.65, "#1b80d4");
  ocean.addColorStop(1, "#0f4c99");
  g.fillStyle = ocean;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();

  // Continents & cloud wisps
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
    [110, 355, 76, 12, -0.15], [260, 336, 98, 14, 0.06], [390, 362, 85, 13, 0.18], [205, 430, 110, 15, -0.04],
  ]) {
    g.beginPath();
    g.ellipse(ex, ey, ew, eh, rot, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  return texFrom(c, 1, 1);
}

/** Illuminated Soyuz control panel (gauges, LEDs, waveform, clean centered label). */
function consolePanelTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 256);
  g.fillStyle = "#223047";
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#7690b8";
  g.lineWidth = 8;
  g.strokeRect(4, 4, 504, 248);

  // Waveform screen
  g.fillStyle = "#0b2633";
  g.fillRect(24, 22, 210, 118);
  g.strokeStyle = "#3ef8b2";
  g.lineWidth = 4;
  g.beginPath();
  for (let x = 0; x <= 200; x += 6) {
    const y = 81 + Math.sin(x * 0.08) * 30 * Math.cos(x * 0.015);
    if (x === 0) g.moveTo(29 + x, y);
    else g.lineTo(29 + x, y);
  }
  g.stroke();

  // Status LEDs
  const colors = ["#42f584", "#42f584", "#ffd54a", "#ff5959", "#4cc9ff", "#42f584"];
  colors.forEach((col, i) => {
    const lx = 278 + (i % 3) * 74, ly = 50 + Math.floor(i / 3) * 60;
    g.fillStyle = col;
    g.beginPath();
    g.arc(lx, ly, 15, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#101824";
    g.lineWidth = 4;
    g.stroke();
  });

  // High-contrast label plate
  g.fillStyle = "#f5c532";
  g.fillRect(24, 168, 464, 60);
  g.fillStyle = "#121824";
  g.font = "bold 32px Arial Black, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("KIT NAZ · TP-82 · 1986", 256, 199);

  return texFrom(c, 1, 1);
}

/** Draw a polygon continent on the Mission Control map. */
function drawPoly(g: CanvasRenderingContext2D, pts: Array<[number, number]>) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.closePath();
  g.fill();
  g.stroke();
}

/** Giant Mission Control Wall Map with recognizable stylized continents + orbital track. */
function missionControlMapTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(1024, 512);
  g.fillStyle = "#13325c";
  g.fillRect(0, 0, 1024, 512);

  // Subtle lat/lon grid
  g.strokeStyle = "rgba(130,190,255,0.22)";
  g.lineWidth = 2;
  for (let x = 0; x <= 1024; x += 64) { g.beginPath(); g.moveTo(x, 62); g.lineTo(x, 512); g.stroke(); }
  for (let y = 64; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }

  // Top telemetry header bar
  g.fillStyle = "#0b1e38";
  g.fillRect(0, 0, 1024, 62);
  g.fillStyle = "#ffd666";
  g.font = "bold 28px Consolas, monospace";
  g.fillText("GMT  325:21:41:57", 28, 41);
  g.fillText("MET  012:04:17:38", 380, 41);
  g.fillStyle = "#48f7a6";
  g.fillText("ORBIT  OK", 760, 41);

  // Stylized recognizable continents (teal-green with light coastline)
  g.fillStyle = "#2b9e84";
  g.strokeStyle = "#78e0c4";
  g.lineWidth = 2;
  // North America
  drawPoly(g, [[85,120],[150,95],[240,105],[285,140],[245,195],[215,245],[195,270],[165,245],[140,210],[105,170]]);
  // South America
  drawPoly(g, [[220,275],[275,275],[320,330],[285,415],[245,460],[230,395],[215,320]]);
  // Europe + Scandinavia
  drawPoly(g, [[465,125],[535,110],[560,145],[530,185],[480,195],[455,170]]);
  // Africa
  drawPoly(g, [[455,215],[545,210],[595,270],[565,365],[520,425],[485,360],[445,280]]);
  // Eurasia / Siberia
  drawPoly(g, [[555,120],[685,100],[840,115],[935,155],[885,220],[800,255],[710,270],[645,235],[570,210]]);
  // Australia
  drawPoly(g, [[795,350],[875,345],[900,395],[855,425],[790,400]]);

  // Glowing yellow orbital sine track
  g.strokeStyle = "#ffe36e";
  g.lineWidth = 7;
  g.beginPath();
  for (let x = 20; x <= 1004; x += 8) {
    const y = 270 + Math.sin((x - 140) * 0.0085) * 140;
    if (x === 20) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();

  // Siberia off-course target marker
  g.strokeStyle = "#ff4e42";
  g.lineWidth = 6;
  g.beginPath();
  g.arc(765, 168, 28, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#ff5c52";
  g.font = "bold 24px Arial Black, Arial, sans-serif";
  g.fillText("SIBÉRIE +380 KM", 650, 126);

  return texFrom(c, 1, 1);
}

/** Bold readable status banner painted inside the room. */
function bannerTex(text: string, bg = "#d63230", fg = "#ffffff"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 112);
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 112);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 8;
  g.strokeRect(8, 8, 496, 96);
  g.fillStyle = fg;
  g.font = "bold 46px Arial Black, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 58);
  return texFrom(c, 1, 1);
}

function buildDetailedTP82(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: "#4e5b70" });
  const rim = new THREE.MeshLambertMaterial({ color: "#9aa8be" });
  const wood = new THREE.MeshLambertMaterial({ color: "#a86232" });
  const blade = new THREE.MeshLambertMaterial({ color: "#d8e2f0" });

  // Two upper smoothbore barrels + lower rifled barrel
  const bGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.72, 14).rotateZ(Math.PI / 2);
  const b1 = new THREE.Mesh(bGeo, steel); b1.position.set(0.22, 0.064, 0.038);
  const b2 = new THREE.Mesh(bGeo, steel); b2.position.set(0.22, 0.064, -0.038);
  const b3 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.70, 14).rotateZ(Math.PI / 2), steel);
  b3.position.set(0.21, 0.002, 0);

  const ringGeo = new THREE.TorusGeometry(0.036, 0.008, 8, 16).rotateY(Math.PI / 2);
  const r1 = new THREE.Mesh(ringGeo, rim); r1.position.set(0.58, 0.064, 0.038);
  const r2 = new THREE.Mesh(ringGeo, rim); r2.position.set(0.58, 0.064, -0.038);

  // Receiver + barrel clamp
  const rec = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.145, 0.13), steel);
  rec.position.set(-0.15, 0.026, 0);
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.13), rim);
  clamp.position.set(0.42, 0.038, 0);

  // Wooden grip + trigger guard
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.24, 0.08), wood);
  grip.position.set(-0.27, -0.10, 0);
  grip.rotation.z = -0.34;
  const tg = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 8, 12), rim);
  tg.position.set(-0.17, -0.075, 0);

  // Detachable machete stock + sheath
  const machete = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.135, 0.036), blade);
  machete.position.set(-0.50, -0.01, 0);
  const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.155, 0.07), wood);
  sheath.position.set(-0.41, -0.01, 0);

  g.add(b1, b2, b3, r1, r2, rec, clamp, grip, tg, machete, sheath);
  return g;
}

const CAM_KEYS: CameraKeyframe[] = [
  // Frame 0: Bright capsule wide hero shot — Leonov waving + TP-82 + Earth porthole
  { t: 0.0, pos: [0.12, 1.56, 4.9], look: [-0.02, 1.38, -0.8], fov: 46, halflife: 0.25 },
  // Beat 2: Close-up framing BOTH full TP-82 AND full console label
  { t: 2.8, pos: [0.35, 1.32, 3.05], look: [0.22, 1.05, 0.15], fov: 42, halflife: 0.28 },
  // Beat 3: Bright Mission Control wide — banner above map, all 3 chars clearly separated
  { t: 5.8, pos: [-0.15, 1.82, 5.45], look: [0.0, 1.72, -1.8], fov: 48, halflife: 0.26 },
  // Beat 4: Mission Control medium punch-in on shocked engineer + red button
  { t: 8.8, pos: [0.55, 1.55, 3.35], look: [0.42, 1.52, -1.0], fov: 42, halflife: 0.3 },
];

class Tp82LookdevScene implements L8novaScene {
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

  private capsule!: THREE.Group;
  private control!: THREE.Group;
  private gun!: THREE.Group;

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.sun = new THREE.DirectionalLight("#fff7eb", 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight("#eef5ff", "#7b8ba6", 1.15);
    scene.add(this.hemi);

    // Extra soft indoor bounce fill so walls & characters never crush to black
    this.roomFill = new THREE.PointLight("#dcebff", 2.4, 18, 1.2);
    this.roomFill.position.set(0, 3.2, 2.2);
    scene.add(this.roomFill);

    this.cast = new CastRenderer(scene);

    // ==================== SET 1: CAPSULE INTERIOR ====================
    this.capsule = new THREE.Group();
    const floorMat = new THREE.MeshLambertMaterial({ map: checkeredFloorTex(5, 5) });
    const wallMat = new THREE.MeshLambertMaterial({ map: bulkheadTex("#7589ab", 5, 2), side: THREE.BackSide });
    const capFloor = new THREE.Mesh(new THREE.CircleGeometry(3.8, 32), floorMat);
    capFloor.rotation.x = -Math.PI / 2;
    const capWall = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 5.2, 32, 1, true), wallMat);
    capWall.position.y = 2.6;

    // Glowing Earth porthole window
    const portholeFrame = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.14, 14, 32),
      new THREE.MeshLambertMaterial({ color: "#9aa8bf" }),
    );
    portholeFrame.position.set(0, 2.48, -3.55);
    const portholeGlass = new THREE.Mesh(
      new THREE.CircleGeometry(1.12, 32),
      new THREE.MeshBasicMaterial({ map: portholeSpaceTex() }),
    );
    portholeGlass.position.set(0, 2.48, -3.58);

    // Overhead glowing practical lamp strip
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.12, 0.28),
      new THREE.MeshBasicMaterial({ color: "#fff6dc" }),
    );
    lamp.position.set(0, 3.88, -1.6);

    // Illuminated instrument panel placed neatly below porthole, above crate
    const consoleMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 0.86),
      new THREE.MeshBasicMaterial({ map: consolePanelTex() }),
    );
    consoleMesh.position.set(0.28, 1.05, -2.15);

    // NAZ Survival Crate with seamless hazard front/side trim + clean solid yellow rim on top
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.56, 0.78), new THREE.MeshLambertMaterial({ color: "#e0842c" }));
    crate.position.set(0.32, 0.28, 0.45);
    const hazardFront = new THREE.Mesh(
      new THREE.PlaneGeometry(1.29, 0.11),
      new THREE.MeshBasicMaterial({ map: hazardRibbonTex(9) }),
    );
    hazardFront.position.set(0.32, 0.565, 0.861);
    const hazardTopRim = new THREE.Mesh(
      new THREE.BoxGeometry(1.29, 0.08, 0.82),
      new THREE.MeshLambertMaterial({ color: "#f5bd14" }),
    );
    hazardTopRim.position.set(0.32, 0.56, 0.45);

    // Detailed TP-82 positioned cleanly above crate (no overlap with Leonov's face)
    this.gun = buildDetailedTP82();
    this.gun.position.set(0.38, 1.0, 0.5);
    this.gun.scale.setScalar(0.92);

    this.capsule.add(capFloor, capWall, portholeFrame, portholeGlass, lamp, consoleMesh, crate, hazardTopRim, hazardFront, this.gun);
    scene.add(this.capsule);

    // ==================== SET 2: MISSION CONTROL ====================
    this.control = new THREE.Group();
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

    // Glowing overhead ceiling light strip
    const ctrlLamp = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.12, 0.32),
      new THREE.MeshBasicMaterial({ color: "#fff8e8" }),
    );
    ctrlLamp.position.set(0, 4.18, -1.6);

    // Red alert banner cleanly ABOVE the world map screen (never behind heads!)
    const alertBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.75, 0.58),
      new THREE.MeshBasicMaterial({ map: bannerTex("PAS D'ALIENS !") }),
    );
    alertBanner.position.set(0, 3.68, -3.22);

    // Giant glowing world map wall screen
    const mapScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.7),
      new THREE.MeshBasicMaterial({ map: missionControlMapTex() }),
    );
    mapScreen.position.set(0, 2.42, -3.28);

    // Operator desks with seamless hazard trim ribbon
    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.88, 0.9), new THREE.MeshLambertMaterial({ color: "#425069" }));
    desk.position.set(0, 0.44, -1.55);
    const deskTrim = new THREE.Mesh(
      new THREE.PlaneGeometry(4.44, 0.11),
      new THREE.MeshBasicMaterial({ map: hazardRibbonTex(16) }),
    );
    deskTrim.position.set(0, 0.88, -1.095);

    // Pedestal red button prop
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.05, 10), new THREE.MeshLambertMaterial({ color: "#9aa8be" }));
    stand.position.set(1.08, 0.52, -0.2);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.06, 16), new THREE.MeshLambertMaterial({ color: "#f5bd14" }));
    base.position.set(1.08, 0.03, -0.2);
    const redBtn = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28), new THREE.MeshBasicMaterial({ color: "#ff5544" }));
    redBtn.position.set(1.08, 1.08, -0.2);

    this.control.add(ctrlFloor, ctrlBack, ctrlLamp, alertBanner, mapScreen, desk, deskTrim, stand, base, redBtn);
    scene.add(this.control);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const isCapsule = t < 5.8;
    this.capsule.visible = isCapsule;
    this.control.visible = !isCapsule;

    // Bright indoor lighting for BOTH sets (no night void!)
    const light: LightKey = "indoor";
    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    // Keep background bright slate-blue instead of pitch black
    scene.background = new THREE.Color(isCapsule ? "#4d6080" : "#3f5270");
    this.hemi.intensity = 1.25;
    this.roomFill.intensity = 2.6;

    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);
    const h3 = movingHold(t, 3);

    if (isCapsule) {
      this.gun.rotation.y = Math.sin(t * 1.1) * 0.28 + (t > 2.8 ? (t - 2.8) * 0.35 : 0);
      this.gun.position.y = 1.02 + Math.sin(t * 2.4) * 0.03;
      const expr: Expr = t < 2.2 ? "grin" : "smile";
      placeCharacter(
        stage,
        {
          id: "leonov_v2",
          seed: 1,
          outfit: LEONOV,
          x: -0.78 + h1.driftX,
          y: 0,
          z: 0.2,
          scale: h1.sy,
          dirX: 0.35,
          dirZ: 1,
          expr,
          front: {
            mode: "stand",
            headTilt: h1.headTiltDeg + 4 * Math.sin(t * 2.0),
            tilt: 4 * Math.sin(t * 1.4),
            wave: 0.6 + 0.4 * Math.sin(t * 5.0),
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
      // Three clearly separated silhouettes
      placeCharacter(
        stage,
        {
          id: "tech_bg_v2",
          seed: 3,
          outfit: TECH_2,
          x: -1.08 + h3.driftX,
          y: 0,
          z: -1.08,
          scale: h3.sy * 0.94,
          dirX: 0.2,
          dirZ: 1,
          expr: "nervous",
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
          id: "leo_ctrl_v2",
          seed: 1,
          outfit: LEONOV,
          x: -0.32 + h1.driftX,
          y: 0,
          z: 0.25,
          scale: h1.sy,
          dirX: 0.25,
          dirZ: 1,
          expr: "smile",
          front: {
            mode: "stand",
            headTilt: h1.headTiltDeg - 4,
            tilt: 3,
            look: 0.5,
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
          id: "eng_v2",
          seed: 2,
          outfit: ENGINEER,
          x: 0.55 + h2.driftX,
          y: 0,
          z: 0.0,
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
          x: 0.55,
          y: 1.98,
          z: 0.05,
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
        cInf: isCapsule ? 4 : 3.5,
        focus: isCapsule ? [0.1, 1.2, 0.25] : [0.1, 1.5, -0.3],
      },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new Tp82LookdevScene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);