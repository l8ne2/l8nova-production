// Toilettes dans l'espace — FULL 64.4s PRODUCTION (1932 frames @ 30 FPS)
// Synced directly to the user's subtitles.ass timestamps (speech ends 63.76 s + 0.64 s hold).
// 6 richly textured 2D-in-3D sets (validated L8NOVA v2.1 look — ZERO pitch-black voids,
// crisp CanvasTexture surfaces, seamless hazard stripes, recognizable Earth & continents).
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { SpringCameraRig, CameraKeyframe, movingHold } from "../core/camera-rig";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, Expr, fxStars, fxBurst, fxRing } from "../core/toon";

const FPS = 30;
const TOTAL_FRAMES = 1932; // 64.4 s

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

function tileWallTex(base = "#e7f3f5", line = "#9ec3cc", rx = 4, ry = 3): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 512);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = line;
  g.lineWidth = 5;
  for (let i = 0; i <= 512; i += 128) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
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
        g.beginPath(); g.arc(x + rxp, y + ryp, 5.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(255,255,255,0.38)";
        g.beginPath(); g.arc(x + rxp - 1.5, y + ryp - 1.5, 2.2, 0, Math.PI * 2); g.fill();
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
    g.moveTo(x, h); g.lineTo(x + half, h); g.lineTo(x + half + h * 0.75, 0); g.lineTo(x + h * 0.75, 0);
    g.closePath(); g.fill();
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
  bg.addColorStop(0, "#09122b"); bg.addColorStop(0.55, "#122b59"); bg.addColorStop(1, "#1e4b8c");
  g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  let seed = 42;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 180; i++) {
    g.fillStyle = i % 9 === 0 ? "#ffe9b8" : i % 7 === 0 ? "#bfe0ff" : "#ffffff";
    g.globalAlpha = 0.5 + rand() * 0.5;
    g.beginPath(); g.arc(rand() * 512, rand() * 350, 0.9 + rand() * 2.2, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  const cx = 256, cy = 820, R = 520;
  const halo = g.createRadialGradient(cx, cy, R - 18, cx, cy, R + 65);
  halo.addColorStop(0, "rgba(105,215,255,0.98)"); halo.addColorStop(0.35, "rgba(65,175,255,0.6)"); halo.addColorStop(1, "rgba(30,90,220,0)");
  g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R + 65, 0, Math.PI * 2); g.fill();
  const ocean = g.createRadialGradient(cx - 80, cy - 300, 40, cx, cy, R);
  ocean.addColorStop(0, "#49c2ff"); ocean.addColorStop(0.65, "#1b80d4"); ocean.addColorStop(1, "#0f4c99");
  g.fillStyle = ocean; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = "#52b870";
  g.beginPath(); g.moveTo(60, 420); g.lineTo(135, 365); g.lineTo(220, 385); g.lineTo(195, 445); g.lineTo(95, 460); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(295, 420); g.lineTo(355, 380); g.lineTo(435, 405); g.lineTo(415, 465); g.lineTo(315, 455); g.closePath(); g.fill();
  g.fillStyle = "rgba(255,255,255,0.78)";
  for (const [ex, ey, ew, eh, rot] of [[110, 355, 76, 12, -0.15], [260, 336, 98, 14, 0.06], [390, 362, 85, 13, 0.18]]) {
    g.beginPath(); g.ellipse(ex, ey, ew, eh, rot, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  return texFrom(c, 1, 1);
}

function starfieldBackdropTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 768);
  const bg = g.createLinearGradient(0, 0, 0, 768);
  bg.addColorStop(0, "#09132e"); bg.addColorStop(0.6, "#132957"); bg.addColorStop(1, "#1c407d");
  g.fillStyle = bg; g.fillRect(0, 0, 512, 768);
  let s = 1337;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 240; i++) {
    g.fillStyle = i % 8 === 0 ? "#ffe8b0" : i % 6 === 0 ? "#bde0ff" : "#ffffff";
    g.globalAlpha = 0.45 + r() * 0.55;
    g.beginPath(); g.arc(r() * 512, r() * 768, 0.9 + r() * 2.4, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  return texFrom(c, 1, 1);
}

function earthGlobeTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(1024, 512);
  g.fillStyle = "#1979d1"; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = "#3db06a";
  const continents = [
    [[120,120],[230,100],[280,190],[210,250],[110,200]],
    [[240,270],[330,300],[290,430],[220,380]],
    [[480,110],[590,90],[650,180],[540,220],[470,170]],
    [[470,225],[600,220],[640,340],[550,420],[460,310]],
    [[640,120],[840,105],[920,210],[780,260],[660,200]],
    [[790,340],[900,350],[880,425],[780,410]],
  ];
  for (const poly of continents) {
    g.beginPath();
    poly.forEach(([x,y], i) => (i === 0 ? g.moveTo(x,y) : g.lineTo(x,y)));
    g.closePath(); g.fill();
  }
  g.fillStyle = "rgba(255,255,255,0.68)";
  for (const [cx,cy,rx,ry,rot] of [[180,140,95,18,-0.1],[420,180,110,20,0.08],[690,150,120,19,-0.05],[560,330,90,16,0.12],[820,290,85,15,-0.15]]) {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); g.fill();
  }
  return texFrom(c, 1, 1);
}

function bannerTex(text: string, bg = "#d63230", fg = "#ffffff"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 112);
  g.fillStyle = bg; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = "#ffffff"; g.lineWidth = 8; g.strokeRect(8, 8, 496, 96);
  g.fillStyle = fg; g.font = "bold 40px Arial Black, Arial, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, 256, 58);
  return texFrom(c, 1, 1);
}

function consoleAlertTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 256);
  g.fillStyle = "#19263a"; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#7a95bd"; g.lineWidth = 8; g.strokeRect(4, 4, 504, 248);
  g.fillStyle = "#2b0d12"; g.fillRect(24, 24, 464, 118);
  g.fillStyle = "#ff5959"; g.font = "bold 44px Arial Black, Arial, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("COURT-CIRCUIT !", 256, 84);
  const cols = ["#ff4f4f", "#ffd54a", "#ff4f4f", "#4cc9ff", "#ff4f4f"];
  cols.forEach((col, i) => {
    g.fillStyle = col; g.beginPath(); g.arc(82 + i * 87, 198, 22, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#0e131e"; g.lineWidth = 4; g.stroke();
  });
  return texFrom(c, 1, 1);
}

/** Recycling Room Diagram — fixed 21px font on box 3 so "3. EAU POTABLE" never touches borders! */
function recyclingScreenTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(1024, 512);
  g.fillStyle = "#123059"; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = "rgba(130,190,255,0.22)"; g.lineWidth = 2;
  for (let x = 0; x <= 1024; x += 64) { g.beginPath(); g.moveTo(x, 62); g.lineTo(x, 512); g.stroke(); }
  for (let y = 64; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  g.fillStyle = "#0b1e38"; g.fillRect(0, 0, 1024, 62);
  g.fillStyle = "#ffd666"; g.font = "bold 28px Consolas, monospace"; g.fillText("ISS · ECLSS", 30, 41);
  g.fillStyle = "#48f7a6"; g.fillText("RECYCLAGE : 98 %", 690, 41);

  const boxes = [
    { x: 56, y: 185, w: 238, h: 170, col: "#e6b832", title: "1. ASPIRATION", sub: "AIR + ENTONNOIR" },
    { x: 393, y: 185, w: 238, h: 170, col: "#3ca1e8", title: "2. FILTRATION", sub: "DISTILLATION" },
    { x: 730, y: 185, w: 238, h: 170, col: "#37d48c", title: "3. EAU POTABLE", sub: "RECYCLÉE À 98 %" },
  ];
  for (const b of boxes) {
    g.fillStyle = "#0d2240"; g.fillRect(b.x, b.y, b.w, b.h);
    g.strokeStyle = b.col; g.lineWidth = 8; g.strokeRect(b.x, b.y, b.w, b.h);
    g.fillStyle = b.col; g.font = "bold 21px Arial Black, Arial, sans-serif"; g.textAlign = "center";
    g.fillText(b.title, b.x + b.w / 2, b.y + 68);
    g.fillStyle = "#eef5ff"; g.font = "bold 20px Arial, sans-serif";
    g.fillText(b.sub, b.x + b.w / 2, b.y + 118);
  }
  g.fillStyle = "#ffe36e";
  for (const ax of [312, 649]) {
    g.beginPath();
    g.moveTo(ax, 250); g.lineTo(ax + 44, 250); g.lineTo(ax + 44, 232); g.lineTo(ax + 68, 270);
    g.lineTo(ax + 44, 308); g.lineTo(ax + 44, 290); g.lineTo(ax, 290);
    g.closePath(); g.fill();
  }
  g.textAlign = "center"; g.fillStyle = "#ffd666";
  g.font = "bold 28px Arial Black, Arial, sans-serif";
  g.fillText("LE CAFÉ D'AUJOURD'HUI = LE CAFÉ DE DEMAIN", 512, 435);
  return texFrom(c, 1, 1);
}

/** Earth porcelain toilet (Set 1 comedy cutaway). */
function buildEarthToilet(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: "#f7fafc" });
  const water = new THREE.MeshBasicMaterial({ color: "#3eb8ff" });
  const chrome = new THREE.MeshLambertMaterial({ color: "#b6c2d4" });
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.85, 0.34), white); tank.position.set(0, 1.05, -0.32);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.62, 20), white); base.position.set(0, 0.31, 0.12);
  const bowl = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 12, 24), white); bowl.rotation.x = Math.PI / 2; bowl.position.set(0, 0.64, 0.14);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), water); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.62, 0.14);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.06), chrome); handle.position.set(-0.34, 1.32, -0.14);
  g.add(tank, base, bowl, pool, handle);
  return g;
}

/** ISS Space Toilet — yellow hose + funnel angled INWARD so it never clips off the right edge! */
function buildSpaceToilet(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: "#b6c2d4" });
  const darkMetal = new THREE.MeshLambertMaterial({ color: "#3d495e" });
  const yellow = new THREE.MeshLambertMaterial({ color: "#f5bd14" });
  const cyan = new THREE.MeshBasicMaterial({ color: "#4cc9ff" });

  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.82), metal);
  cabinet.position.set(0, 0.425, 0);
  const seat = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 12, 24), darkMetal);
  seat.rotation.x = Math.PI / 2; seat.position.set(0, 0.88, 0.04);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ color: "#121824" }));
  hole.rotation.x = -Math.PI / 2; hole.position.set(0, 0.86, 0.04);

  const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.56, 10);
  const barL = new THREE.Mesh(barGeo, yellow); barL.position.set(-0.42, 0.96, 0.14); barL.rotation.x = 0.7;
  const barR = new THREE.Mesh(barGeo, yellow); barR.position.set(0.42, 0.96, 0.14); barR.rotation.x = 0.7;

  // Suction urine hose + yellow funnel angled INWARD so 100% stays in frame
  const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.9, 10), darkMetal);
  hose.position.set(0.45, 1.15, 0.15); hose.rotation.z = 0.18;
  const funnel = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 16, 1, true), yellow);
  funnel.position.set(0.36, 1.56, 0.15); funnel.rotation.z = 0.18;

  const glow = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 24), cyan);
  glow.rotation.x = Math.PI / 2; glow.position.set(0, 0.90, 0.04);
  const trim = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.09), new THREE.MeshBasicMaterial({ map: hazardRibbonTex(8) }));
  trim.position.set(0, 0.78, 0.415);

  g.add(cabinet, seat, hole, barL, barR, hose, funnel, glow, trim);
  return g;
}

/** Progress-style cargo ship with glowing fiery cone on re-entry. */
function buildCargoShip(): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 1.35, 16).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#dce4f0" }));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 16), new THREE.MeshLambertMaterial({ color: "#4d5e78" }));
  nose.position.set(0.68, 0, 0);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 0.42, 16).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#e69a1f" }));
  tail.position.set(-0.85, 0, 0);
  const panelGeo = new THREE.BoxGeometry(0.18, 0.04, 1.6);
  const panelMat = new THREE.MeshLambertMaterial({ color: "#2b6eb5" });
  const p1 = new THREE.Mesh(panelGeo, panelMat); p1.position.set(-0.6, 0, 1.15);
  const p2 = new THREE.Mesh(panelGeo, panelMat); p2.position.set(-0.6, 0, -1.15);
  g.add(hull, nose, tail, p1, p2);
  return g;
}

// ---- 25 Camera Keyframes synced to subtitles.ass (landing 6–10 frames before spoken cue!) ----
const CAM_KEYS: CameraKeyframe[] = [
  // 01: 0.00s Earth bathroom WS
  { t: 0.0, pos: [0.1, 1.52, 4.7], look: [0.0, 1.22, -0.8], fov: 46, halflife: 0.25 },
  // 02: 2.30s ISS WHC WS ("Dans l'espace...")
  { t: 2.3, pos: [0.1, 1.56, 4.95], look: [0.0, 1.38, -0.8], fov: 46, halflife: 0.25 },
  // 03: 4.55s WHC MS ("Si un astronaute tirait...")
  { t: 4.55, pos: [0.35, 1.48, 3.25], look: [0.18, 1.25, 0.1], fov: 42, halflife: 0.26 },
  // 04: 7.10s CU floating bubbles ("l'eau ne coulerait pas...")
  { t: 7.1, pos: [0.22, 1.88, 2.75], look: [0.2, 1.82, 0.3], fov: 38, halflife: 0.26 },
  // 05: 8.90s WHC WS swirling bubbles ("Elle formerait des boules...")
  { t: 8.9, pos: [-0.25, 1.68, 5.1], look: [0.05, 1.45, -0.6], fov: 48, halflife: 0.28 },
  // 06: 11.15s Control Rack short circuit ("court-circuiter les ordinateurs")
  { t: 11.15, pos: [0.15, 1.55, 4.45], look: [0.0, 1.45, -1.2], fov: 44, halflife: 0.25 },
  // 07: 14.65s WHC hero toilet ("Voyez, sans gravité...")
  { t: 14.65, pos: [0.12, 1.56, 4.85], look: [0.1, 1.28, -0.5], fov: 46, halflife: 0.25 },
  // 08: 16.85s Low-angle suction ("comme de gros aspirateurs")
  { t: 16.85, pos: [0.42, 1.25, 2.85], look: [0.25, 0.96, 0.3], fov: 40, halflife: 0.26 },
  // 09: 19.35s Astronaut straps WS ("D'abord, l'astronaute s'attache")
  { t: 19.35, pos: [-0.2, 1.55, 4.7], look: [0.0, 1.25, 0.0], fov: 46, halflife: 0.28 },
  // 10: 22.00s CU yellow bars & boots ("des sangles et des cale-pieds")
  { t: 22.0, pos: [-0.1, 0.95, 2.9], look: [0.15, 0.72, 0.3], fov: 40, halflife: 0.26 },
  // 11: 24.00s MS yellow hose & funnel ("Pour l'urine, il utilise un tuyau")
  { t: 24.0, pos: [0.45, 1.58, 3.05], look: [0.35, 1.38, 0.3], fov: 40, halflife: 0.26 },
  // 12: 26.50s CU funnel suction ("aspire le liquide...")
  { t: 26.5, pos: [0.4, 1.66, 2.35], look: [0.5, 1.5, 0.35], fov: 36, halflife: 0.26 },
  // 13: 30.00s High-angle INSERT toilet hole ("Pour le solide, le trou du siège")
  { t: 30.0, pos: [0.25, 2.05, 2.2], look: [0.25, 0.88, 0.35], fov: 40, halflife: 0.25 },
  // 14: 32.50s Quick cutaway Earth toilet ("plus petit qu'un WC normal")
  { t: 32.5, pos: [0.12, 1.48, 3.6], look: [0.1, 1.0, 0.0], fov: 44, halflife: 0.2 },
  // 15: 33.80s WHC suction canister ("Un ventilateur aspire tout...")
  { t: 33.8, pos: [0.25, 1.42, 3.1], look: [0.22, 1.02, 0.25], fov: 42, halflife: 0.25 },
  // 16: 37.45s Orbit EWS ("Et la suite est encore plus folle")
  { t: 37.45, pos: [0.0, 2.4, 9.2], look: [0.0, 0.8, -4.0], fov: 48, halflife: 0.28 },
  // 17: 39.80s Orbit MS cargo ship ("chargés dans des vaisseaux cargo")
  { t: 39.8, pos: [0.6, 1.8, 5.2], look: [0.0, 1.1, 0.0], fov: 42, halflife: 0.26 },
  // 18: 42.50s Re-entry Sunset ("brûlent entièrement dans l'atmosphère")
  { t: 42.5, pos: [0.4, 1.9, 6.2], look: [0.0, 1.25, -0.5], fov: 46, halflife: 0.26 },
  // 19: 44.70s Recycling room WS ("L'urine, elle, est distillée")
  { t: 44.7, pos: [-0.12, 1.82, 5.45], look: [0.0, 1.72, -1.8], fov: 48, halflife: 0.25 },
  // 20: 48.00s MS 98% diagram box 3 ("récupérer près de 98 %")
  { t: 48.0, pos: [0.65, 2.22, 3.15], look: [0.62, 2.28, -3.2], fov: 42, halflife: 0.26 },
  // 21: 51.60s WHC titanium upgrade WS ("À bord de l'ISS, la NASA...")
  { t: 51.6, pos: [0.1, 1.56, 4.95], look: [0.0, 1.4, -0.8], fov: 46, halflife: 0.25 },
  // 22: 55.30s MS titanium toilet 23M$ ("imprimé en titane de 23 M$")
  { t: 55.3, pos: [-0.45, 1.48, 3.15], look: [0.22, 1.15, 0.2], fov: 42, halflife: 0.28 },
  // 23: 58.15s CU compact seat ("65 % plus petit")
  { t: 58.15, pos: [0.25, 1.42, 2.55], look: [0.25, 0.98, 0.3], fov: 38, halflife: 0.26 },
  // 24: 60.05s Recycling room WS 3 chars ("Comme disent les astronautes")
  { t: 60.05, pos: [-0.12, 1.82, 5.45], look: [0.0, 1.72, -1.8], fov: 48, halflife: 0.25 },
  // 25: 62.10s MS punch-in coffee gag ("le café d'aujourd'hui...")
  { t: 62.1, pos: [0.28, 1.56, 3.45], look: [0.15, 1.45, -0.5], fov: 42, halflife: 0.28 },
];

class SpaceToiletFullScene implements L8novaScene {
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

  private earthBath!: THREE.Group;
  private whc!: THREE.Group;
  private rackRoom!: THREE.Group;
  private orbitSet!: THREE.Group;
  private reentrySet!: THREE.Group;
  private recycleRoom!: THREE.Group;

  private whcBanner!: THREE.Mesh;
  private noFlushTex!: THREE.CanvasTexture;
  private uwmsTex!: THREE.CanvasTexture;
  private droplets: THREE.Mesh[] = [];
  private cargoOrbit!: THREE.Group;
  private cargoReentry!: THREE.Group;
  private flameCone!: THREE.Mesh;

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
    this.roomFill = new THREE.PointLight("#dcebff", 2.5, 20, 1.2);
    this.roomFill.position.set(0, 3.2, 2.4);
    scene.add(this.roomFill);

    this.cast = new CastRenderer(scene);

    // ==================== SET 1: EARTH BATHROOM ====================
    this.earthBath = new THREE.Group();
    const ebFloor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshLambertMaterial({ map: checkeredFloorTex(6, 6, "#6ca8b5", "#f5fbff") }));
    ebFloor.rotation.x = -Math.PI / 2;
    const ebWall = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 0.3), new THREE.MeshLambertMaterial({ map: tileWallTex("#e8f5f7", "#a5cbd4", 5, 3) }));
    ebWall.position.set(0, 3, -3.2);
    const ebSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.52), new THREE.MeshBasicMaterial({ map: bannerTex("SUR TERRE : OK", "#219653") }));
    ebSign.position.set(0, 3.35, -2.95);
    const eToilet = buildEarthToilet();
    eToilet.position.set(0.35, 0, 0.15);
    this.earthBath.add(ebFloor, ebWall, ebSign, eToilet);
    scene.add(this.earthBath);

    // ==================== SET 2: ISS TOILET (WHC) ====================
    this.whc = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.8, 32), new THREE.MeshLambertMaterial({ map: checkeredFloorTex(5, 5) }));
    floor.rotation.x = -Math.PI / 2;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 5.2, 32, 1, true), new THREE.MeshLambertMaterial({ map: bulkheadTex("#788dad", 5, 2), side: THREE.BackSide }));
    wall.position.y = 2.6;
    const portholeFrame = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.13, 14, 32), new THREE.MeshLambertMaterial({ color: "#a4b2c9" }));
    portholeFrame.position.set(0, 2.38, -3.55);
    const portholeGlass = new THREE.Mesh(new THREE.CircleGeometry(1.06, 32), new THREE.MeshBasicMaterial({ map: portholeSpaceTex() }));
    portholeGlass.position.set(0, 2.38, -3.58);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.28), new THREE.MeshBasicMaterial({ color: "#fff6dc" }));
    lamp.position.set(0, 3.92, -1.6);

    this.noFlushTex = bannerTex("PAS DE CHASSE !", "#d63230");
    this.uwmsTex = bannerTex("TITANE : 23 M$ (-65 %)", "#1e6fa8");
    this.whcBanner = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.50), new THREE.MeshBasicMaterial({ map: this.noFlushTex }));
    this.whcBanner.position.set(0, 3.58, -3.22);

    const toilet = buildSpaceToilet();
    toilet.position.set(0.25, 0, 0.35);

    const dropMat = new THREE.MeshBasicMaterial({ color: "#5cd6ff", transparent: true, opacity: 0.88 });
    const dropCoords: Array<[number, number, number, number]> = [
      [0.15, 1.55, 0.45, 0.08], [0.5, 1.92, 0.35, 0.06], [0.02, 2.1, 0.25, 0.055],
      [0.72, 1.65, 0.2, 0.07], [-0.18, 1.75, 0.55, 0.05], [0.38, 2.25, 0.55, 0.065],
    ];
    for (const [dx, dy, dz, r] of dropCoords) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 14), dropMat);
      m.position.set(dx, dy, dz);
      m.userData = { baseY: dy, phase: dx * 3.1 + dy * 1.7 };
      this.droplets.push(m);
      this.whc.add(m);
    }
    this.whc.add(floor, wall, portholeFrame, portholeGlass, lamp, this.whcBanner, toilet);
    scene.add(this.whc);

    // ==================== SET 3: CONTROL RACK (SHORT CIRCUIT) ====================
    this.rackRoom = new THREE.Group();
    const rkFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshLambertMaterial({ map: checkeredFloorTex(6, 6) }));
    rkFloor.rotation.x = -Math.PI / 2;
    const rkBack = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 0.35), new THREE.MeshLambertMaterial({ map: bulkheadTex("#5d7294", 5, 2) }));
    rkBack.position.set(0, 3, -3.2);
    const rkScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshBasicMaterial({ map: consoleAlertTex() }));
    rkScreen.position.set(0, 2.35, -2.98);
    const rkHazard = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.14), new THREE.MeshBasicMaterial({ map: hazardRibbonTex(14) }));
    rkHazard.position.set(0, 1.0, -2.95);
    this.rackRoom.add(rkFloor, rkBack, rkScreen, rkHazard);
    scene.add(this.rackRoom);

    // ==================== SET 4: ORBIT (STARFIELD + TEXTURED EARTH + CARGO SHIP) ====================
    this.orbitSet = new THREE.Group();
    const starWall = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 34),
      new THREE.MeshBasicMaterial({ map: starfieldBackdropTex() }),
    );
    starWall.position.set(0, 2.0, -14.0);
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 40, 40),
      new THREE.MeshLambertMaterial({ map: earthGlobeTex() }),
    );
    earth.position.set(0, -6.8, -5.5);
    earth.rotation.y = -0.8;
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(7.48, 32, 32),
      new THREE.MeshBasicMaterial({ color: "#6ad6ff", transparent: true, opacity: 0.28 }),
    );
    atmo.position.copy(earth.position);
    this.cargoOrbit = buildCargoShip();
    this.cargoOrbit.position.set(0, 1.45, 0);
    this.orbitSet.add(starWall, earth, atmo, this.cargoOrbit);
    scene.add(this.orbitSet);

    // ==================== SET 5: RE-ENTRY SUNSET (GLOWING BOW SHOCK + TRAIL) ====================
    this.reentrySet = new THREE.Group();
    this.cargoReentry = buildCargoShip();
    this.cargoReentry.position.set(0, 1.5, -0.5);
    this.cargoReentry.rotation.z = -0.25;
    // Glowing plasma bow-shock cap in front of the nose (+x)
    const bowShock = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.45).rotateZ(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#fff0a6", transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    bowShock.position.set(0.68, 0, 0);
    // Clean orange flame trail streaming BEHIND the ship (-x)
    this.flameCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.88, 2.8, 20, 1, true).rotateZ(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#ff731d", transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    this.flameCone.position.set(-1.35, 0, 0);
    const innerTrail = new THREE.Mesh(
      new THREE.ConeGeometry(0.52, 1.9, 16, 1, true).rotateZ(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#ffe15e", transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    innerTrail.position.set(-1.1, 0, 0);
    this.cargoReentry.add(bowShock, this.flameCone, innerTrail);
    this.reentrySet.add(this.cargoReentry);
    scene.add(this.reentrySet);

    // ==================== SET 6: WATER RECYCLING ROOM ====================
    this.recycleRoom = new THREE.Group();
    const ctrlFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshLambertMaterial({ map: checkeredFloorTex(7, 7, "#4d5e78", "#d7e0ed") }));
    ctrlFloor.rotation.x = -Math.PI / 2;
    const ctrlBack = new THREE.Mesh(new THREE.BoxGeometry(14, 6.6, 0.35), new THREE.MeshLambertMaterial({ map: bulkheadTex("#5d7294", 5, 2) }));
    ctrlBack.position.set(0, 3.3, -3.5);
    const ctrlLamp = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.32), new THREE.MeshBasicMaterial({ color: "#fff8e8" }));
    ctrlLamp.position.set(0, 4.18, -1.6);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 0.56), new THREE.MeshBasicMaterial({ map: bannerTex("RECYCLAGE : 98 %", "#1f8f5f") }));
    banner.position.set(0, 3.68, -3.22);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: recyclingScreenTex() }));
    screen.position.set(0, 2.42, -3.28);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.88, 0.9), new THREE.MeshLambertMaterial({ color: "#425069" }));
    desk.position.set(0, 0.44, -1.55);
    const deskTrim = new THREE.Mesh(new THREE.PlaneGeometry(4.44, 0.11), new THREE.MeshBasicMaterial({ map: hazardRibbonTex(16) }));
    deskTrim.position.set(0, 0.88, -1.095);
    this.recycleRoom.add(ctrlFloor, ctrlBack, ctrlLamp, banner, screen, desk, deskTrim);
    scene.add(this.recycleRoom);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const isEarth = t < 2.3 || (t >= 32.5 && t < 33.8);
    const isRack = t >= 11.15 && t < 14.65;
    const isOrbit = t >= 37.45 && t < 42.5;
    const isReentry = t >= 42.5 && t < 44.7;
    const isRecycle = (t >= 44.7 && t < 51.6) || t >= 60.05;
    const isWHC = !isEarth && !isRack && !isOrbit && !isReentry && !isRecycle;

    this.earthBath.visible = isEarth;
    this.rackRoom.visible = isRack;
    this.orbitSet.visible = isOrbit;
    this.reentrySet.visible = isReentry;
    this.recycleRoom.visible = isRecycle;
    this.whc.visible = isWHC;

    const light: LightKey = isEarth ? "day" : isOrbit ? "night" : isReentry ? "sunset" : "indoor";
    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);
    if (isOrbit) {
      scene.background = new THREE.Color("#102247");
      this.hemi.intensity = 1.0;
      this.roomFill.intensity = 1.4;
    } else if (isReentry) {
      scene.background = new THREE.Color("#d96a38");
      this.hemi.intensity = 1.1;
      this.roomFill.intensity = 1.0;
    } else if (isEarth) {
      scene.background = new THREE.Color("#cbeaf2");
      this.hemi.intensity = 1.2;
      this.roomFill.intensity = 2.0;
    } else {
      scene.background = new THREE.Color(isWHC ? "#4d6080" : "#3f5270");
      this.hemi.intensity = 1.25;
      this.roomFill.intensity = 2.6;
    }

    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);
    const h3 = movingHold(t, 3);

    if (isEarth) {
      placeCharacter(stage, {
        id: "astro_earth", seed: 1, outfit: ASTRO, x: -0.68 + h1.driftX, y: 0, z: 0.25, scale: h1.sy,
        dirX: 0.3, dirZ: 1, expr: t < 2.3 ? "grin" : "smile",
        front: { mode: "stand", wave: 0.5 + 0.4 * Math.sin(t * 4), headTilt: h1.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
    } else if (isWHC) {
      const mat = this.whcBanner.material as THREE.MeshBasicMaterial;
      mat.map = t >= 51.6 ? this.uwmsTex : this.noFlushTex;
      mat.needsUpdate = true;

      for (const d of this.droplets) {
        const { baseY, phase } = d.userData as { baseY: number; phase: number };
        d.position.y = baseY + Math.sin(t * 2.2 + phase) * 0.14;
      }
      const expr: Expr = t >= 51.6 ? "grin" : t < 10.5 ? "shock" : "nervous";
      placeCharacter(stage, {
        id: "astro_whc", seed: 1, outfit: ASTRO, x: -0.78 + h1.driftX, y: 0, z: 0.25, scale: h1.sy,
        dirX: 0.35, dirZ: 1, expr,
        front: { mode: "stand", headTilt: h1.headTiltDeg + 4 * Math.sin(t * 2.2), tilt: 4 * Math.sin(t * 1.5), wave: t >= 51.6 ? 0.7 : 0.9, look: 0.4 },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);

      if (t >= 26.5 && t < 30.0) {
        stage.fx.push({ key: "suckRing", cw: 200, ch: 200, draw: (p) => fxRing(p, (t - 26.5) % 1.0), x: 0.56, y: 1.58, z: 0.55, w: 0.55, h: 0.55 });
      }
      if (t >= 55.3 && t < 59.8) {
        stage.fx.push({ key: "uwmsSpark", cw: 240, ch: 240, draw: (p) => fxBurst(p, (t - 55.3) % 1.0, "#ffe36e", 8, 25, 85), x: 0.25, y: 1.35, z: 0.5, w: 0.9, h: 0.9 });
      }
    } else if (isRack) {
      placeCharacter(stage, {
        id: "eng_rack", seed: 2, outfit: ENGINEER, x: 0.45 + h2.driftX, y: 0, z: 0.1, scale: h2.sy,
        dirX: -0.2, dirZ: 1, expr: "shock",
        front: { mode: "stand", wave: 1.0, headTilt: h2.headTiltDeg + 6 * Math.sin(t * 5) },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      stage.fx.push({ key: "rackSpark", cw: 240, ch: 240, draw: (p) => fxBurst(p, (t - 11.15) % 0.8, "#ffdd55", 10, 20, 95), x: -0.35, y: 2.15, z: -2.4, w: 1.1, h: 1.1 });
      stage.fx.push({ key: "rackStars", cw: 200, ch: 200, draw: (p) => fxStars(p, (t - 11.15) % 1.0), x: 0.45, y: 2.02, z: 0.15, w: 0.55, h: 0.55 });
    } else if (isOrbit) {
      this.cargoOrbit.rotation.y = Math.sin((t - 37.45) * 0.6) * 0.22;
      this.cargoOrbit.position.y = 1.35 + Math.sin(t * 1.4) * 0.1;
    } else if (isReentry) {
      this.cargoReentry.position.x = -0.3 + (t - 42.5) * 0.28;
      this.flameCone.scale.setScalar(0.9 + 0.18 * Math.sin(t * 18));
    } else if (isRecycle) {
      placeCharacter(stage, {
        id: "doc_wc", seed: 3, outfit: FLIGHT_DOC, x: -1.08 + h3.driftX, y: 0, z: -2.15, scale: h3.sy * 0.96,
        dirX: 0.2, dirZ: 1, expr: "smile", front: { mode: "stand", prop: "coffee", headTilt: h3.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      placeCharacter(stage, {
        id: "astro_rec", seed: 1, outfit: ASTRO, x: -0.32 + h1.driftX, y: 0, z: 0.25, scale: h1.sy,
        dirX: 0.25, dirZ: 1, expr: "grin", front: { mode: "stand", prop: "coffee", headTilt: h1.headTiltDeg - 4, tilt: 3 },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      placeCharacter(stage, {
        id: "eng_rec", seed: 2, outfit: ENGINEER, x: 0.56 + h2.driftX, y: 0, z: 0.05, scale: h2.sy,
        dirX: -0.15, dirZ: 1, expr: "shock",
        front: { mode: "stand", headTilt: h2.headTiltDeg + 6 * Math.sin(t * 4.5), tilt: -5 * Math.sin(t * 3.0), wave: 1.0, look: -0.3 },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      if (t >= 62.1) {
        stage.fx.push({ key: "coffeeStars", cw: 220, ch: 220, draw: (p) => fxStars(p, (t - 62.1) % 1.0), x: 0.56, y: 1.98, z: 0.08, w: 0.55, h: 0.55 });
      }
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: isWHC ? 4 : isOrbit || isReentry ? 2 : 3.5, focus: isWHC ? [0.15, 1.25, 0.25] : [0.1, 1.5, -0.3] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new SpaceToiletFullScene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);