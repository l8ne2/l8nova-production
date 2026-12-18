// Poignée fluo de coffre de voiture — L8NOVA v3.1 (61.96 s = 1859 frames @ 30 FPS)
// Fixed from preview stills 0, 280, 580, 1080, 1360:
// - Sculpted cartoon sedan (rounded roof/bumpers, wheel rims, recessed arches, door seams, license plate,
//   dual taillights + real fluorescent T-handle pull lever & cord).
// - Upgraded San Francisco house (windows with mullions, porch steps, roof trim, shutters, streetlamp, bush).
// - Trunk interior ceiling extends cleanly over the camera (ZERO black void), flush torn carpet mat,
//   curved wall-mounted wire harnesses (TubeGeometry), glow T-handle with mounting bracket.
// - ZERO character-to-car clipping (all street positions strictly outside car bbox [-1.05..+1.55] x [-0.69..+0.69]).
// - Safe 9:16 framing on still 280 (Janette centered & visible).
// - Hearing room upgraded (no tall paper stack blocking the officer's face; wainscoting, brass seal, sconces, gavel).
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { SpringCameraRig, CameraKeyframe, movingHold } from "../core/camera-rig";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, Expr, fxStars, fxBurst, fxRing } from "../core/toon";
import { walkPath, popReact } from "../core/acting";
import { loadToonGlb } from "../core/glb-loader";

const FPS = 30;
const TOTAL_FRAMES = 1859; // 61.96 s

// ---- Cast ----
const JANETTE: Outfit = createOutfit({
  jacket: "#d94f3d",
  pants: "#233044",
  boots: "#1d1a20",
  hair: "#5a3826",
  skin: "#fff0de",
  buttons: "#f7e188",
});

const HUSBAND: Outfit = createOutfit({
  jacket: "#2f78b8",
  pants: "#232a36",
  boots: "#1c1a20",
  hat: "hair",
  hair: "#3c3c46",
  skin: "#ffe9d6",
  buttons: "#e8c45a",
});

const THIEF: Outfit = createOutfit({
  jacket: "#2c3240",
  pants: "#1d222d",
  boots: "#17161c",
  hat: "hair",
  hair: "#242228",
  skin: "#f0cdb4",
  buttons: "#6b768a",
  build: "stout",
});

const OFFICER: Outfit = createOutfit({
  jacket: "#244775",
  pants: "#1e2e47",
  boots: "#1a1920",
  hat: "hair",
  hair: "#4a3328",
  skin: "#f5d7bf",
  buttons: "#ffd452",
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

function roadTex(rx = 6, ry = 2): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 256);
  g.fillStyle = "#3a4352"; g.fillRect(0, 0, 512, 256);
  let s = 42;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 450; i++) {
    g.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
    g.fillRect(r() * 512, r() * 256, 4, 2);
  }
  g.fillStyle = "#f2c138";
  for (let x = 20; x < 512; x += 96) g.fillRect(x, 120, 52, 16);
  g.fillStyle = "#cfd6e0"; g.fillRect(0, 0, 512, 16); g.fillRect(0, 240, 512, 16);
  return texFrom(c, rx, ry);
}

function sidewalkTex(rx = 6, ry = 2): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#cfd7e3"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#9aa7ba"; g.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  return texFrom(c, rx, ry);
}

function carpetTex(base = "#3d4963", rx = 3, ry = 3): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  let s = 77;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 800; i++) {
    g.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.12)";
    g.fillRect(r() * 256, r() * 256, 3, 3);
  }
  g.strokeStyle = "rgba(255,255,255,0.08)";
  g.lineWidth = 2;
  g.setLineDash([8, 8]);
  g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  return texFrom(c, rx, ry);
}

function wallPanelTex(base = "#dde4ee", line = "#b6c2d3"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 512);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  // Subtle plaster grain
  g.fillStyle = "rgba(0,0,0,0.02)";
  for (let y = 0; y < 512; y += 8) g.fillRect(0, y, 512, 2);
  // Upper paneling
  g.strokeStyle = line; g.lineWidth = 5;
  for (let x = 0; x <= 512; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 330); g.stroke(); }
  // Classic wooden wainscoting along lower third
  g.fillStyle = "#6e4b34"; g.fillRect(0, 330, 512, 182);
  g.fillStyle = "#8a6044"; g.fillRect(0, 326, 512, 12);
  g.strokeStyle = "#4d3322"; g.lineWidth = 4;
  for (let x = 18; x < 512; x += 128) g.strokeRect(x, 355, 92, 120);
  return texFrom(c, 3, 1);
}

function windowTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 320);
  const grad = g.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, "#7ec4f2");
  grad.addColorStop(1, "#d9f0ff");
  g.fillStyle = grad; g.fillRect(0, 0, 256, 320);
  // Soft diagonal glare
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.beginPath(); g.moveTo(20, 0); g.lineTo(95, 0); g.lineTo(0, 140); g.lineTo(0, 60); g.fill();
  // Frame & mullions
  g.strokeStyle = "#f4f6fa"; g.lineWidth = 18;
  g.strokeRect(9, 9, 238, 302);
  g.lineWidth = 12;
  g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 320); g.moveTo(0, 160); g.lineTo(256, 160); g.stroke();
  return texFrom(c, 1, 1);
}

function plateTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 128);
  g.fillStyle = "#f7f9fc"; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#2b4d82"; g.lineWidth = 10; g.strokeRect(8, 8, 240, 112);
  g.fillStyle = "#1d3963";
  g.font = "bold 46px Arial, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("CA 95", 128, 68);
  return texFrom(c, 1, 1);
}

function sealTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#3c547a"; g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#f0c954"; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = "#d4a633"; g.lineWidth = 4; g.beginPath(); g.arc(128, 128, 90, 0, Math.PI * 2); g.stroke();
  // Clean geometric scales emblem
  g.strokeStyle = "#f7df86"; g.lineWidth = 8;
  g.beginPath();
  g.moveTo(128, 62); g.lineTo(128, 186);
  g.moveTo(96, 186); g.lineTo(160, 186);
  g.moveTo(76, 94); g.lineTo(180, 94);
  g.stroke();
  g.fillStyle = "#f7df86";
  g.beginPath(); g.arc(76, 134, 20, 0, Math.PI); g.fill();
  g.beginPath(); g.arc(180, 134, 20, 0, Math.PI); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Realistic T-shaped fluorescent trunk release handle + short cord + mounting plate. */
function buildGlowHandle(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.08, 0.04),
    new THREE.MeshLambertMaterial({ color: "#222938" }),
  );
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10),
    new THREE.MeshBasicMaterial({ color: "#b6ffbd" }),
  );
  cord.position.set(0, -0.07, 0.01);
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.24, 14).rotateZ(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "#6bff78" }),
  );
  grip.position.set(0, -0.13, 0.01);
  const capL = new THREE.Mesh(
    new THREE.SphereGeometry(0.034, 12, 12),
    new THREE.MeshBasicMaterial({ color: "#8dff97" }),
  );
  capL.position.set(-0.12, -0.13, 0.01);
  const capR = capL.clone(); capR.position.x = 0.12;
  g.add(plate, cord, grip, capL, capR);
  g.scale.setScalar(scale);
  return g;
}

/** Sculpted cartoon sedan with articulated trunk lid, wheel rims, recessed arches, bumper & plate. */
function buildSedan(color = "#3b6fa8"): { group: THREE.Group; lid: THREE.Group } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color });
  const trimMat = new THREE.MeshLambertMaterial({ color: "#263142" });
  const chromeMat = new THREE.MeshLambertMaterial({ color: "#dde5f0" });
  const tireMat = new THREE.MeshLambertMaterial({ color: "#1c212b" });
  const glassMat = new THREE.MeshLambertMaterial({ color: "#8bd0f5" });
  const tailMat = new THREE.MeshBasicMaterial({ color: "#ff4438" });
  const blinkerMat = new THREE.MeshBasicMaterial({ color: "#ffb838" });

  // Lower sculpted body (slightly narrower top via ExtrudeGeometry profile)
  const profile = new THREE.Shape();
  profile.moveTo(-1.32, 0.28);
  profile.lineTo(1.36, 0.28);
  profile.lineTo(1.38, 0.62);
  profile.lineTo(1.28, 0.74);
  profile.lineTo(0.76, 0.80);
  profile.lineTo(0.42, 1.24);
  profile.lineTo(-0.36, 1.24);
  profile.lineTo(-0.62, 0.80);
  profile.lineTo(-1.26, 0.78);
  profile.lineTo(-1.32, 0.68);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.28,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -0.64);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  group.add(body);

  // Dark inner trunk cavity visible when lid is open
  const cavity = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.22, 1.14),
    new THREE.MeshLambertMaterial({ color: "#252e40" }),
  );
  cavity.position.set(-0.92, 0.72, 0);
  group.add(cavity);

  // Front & rear bumpers
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.38), trimMat);
  rBump.position.set(-1.34, 0.34, 0);
  const fBump = rBump.clone(); fBump.position.x = 1.38;
  group.add(rBump, fBump);

  // Rear & side windows
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 1.39), glassMat);
  sideWin.position.set(0.03, 1.01, 0);
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 1.12), glassMat);
  rearWin.position.set(-0.50, 1.02, 0);
  rearWin.rotation.z = 0.52;
  group.add(sideWin, rearWin);

  // Side mirrors + door handle seams
  for (const s of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.14), bodyMat);
    mirror.position.set(0.55, 0.86, s * 0.74);
    const doorLine = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.02), trimMat);
    doorLine.position.set(0.02, 0.56, s * 0.69);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), chromeMat);
    handle.position.set(-0.18, 0.68, s * 0.70);
    group.add(mirror, doorLine, handle);
  }

  // Wheels with bright alloy rims + dark hub centers + recessed arches
  const tireGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.16, 20).rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.175, 16).rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.19, 10).rotateX(Math.PI / 2);
  for (const [wx, wz] of [[-0.84, 0.66], [0.84, 0.66], [-0.84, -0.66], [0.84, -0.66]]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.27, wz);
    wg.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, chromeMat), new THREE.Mesh(hubGeo, trimMat));
    group.add(wg);
  }

  // Rear taillights + amber turn signal + CA 95 license plate
  for (const s of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.17, 0.30), trimMat);
    bezel.position.set(-1.35, 0.59, s * 0.44);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.20), tailMat);
    lens.position.set(-1.36, 0.59, s * 0.41);
    const amb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.06), blinkerMat);
    amb.position.set(-1.36, 0.59, s * 0.53);
    group.add(bezel, lens, amb);
  }
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.16),
    new THREE.MeshLambertMaterial({ map: plateTex() }),
  );
  plate.position.set(-1.38, 0.56, 0);
  plate.rotation.y = -Math.PI / 2;
  group.add(plate);

  // Articulated trunk lid hinged near rear window (-0.60, 0.80)
  const lid = new THREE.Group();
  lid.position.set(-0.60, 0.80, 0);
  const lidPanel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 1.24), bodyMat);
  lidPanel.position.set(-0.36, 0.02, 0);
  const lidLiner = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.025, 1.12), trimMat);
  lidLiner.position.set(-0.36, -0.02, 0);
  // Real fluorescent T-handle mounted under the lid
  const handle = buildGlowHandle(0.85);
  handle.position.set(-0.56, -0.04, 0);
  handle.rotation.y = -Math.PI / 2;
  lid.add(lidPanel, lidLiner, handle);

  group.add(lid);
  return { group, lid };
}

/** Upgraded San Francisco house with bay windows, shutters, porch steps, roof trim & bush. */
function buildHouse(): THREE.Group {
  const house = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 3.6, 2.8),
    new THREE.MeshLambertMaterial({ color: "#edd8bc" }),
  );
  body.position.set(0, 1.8, -5.2);
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(5.9, 0.18, 3.1),
    new THREE.MeshLambertMaterial({ color: "#f6f1ea" }),
  );
  fascia.position.set(0, 3.6, -5.2);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(4.45, 1.45, 4).rotateY(Math.PI / 4),
    new THREE.MeshLambertMaterial({ color: "#9c4738" }),
  );
  roof.position.set(0, 4.35, -5.2);

  // Front door with white frame & gold doorknob + step
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.04, 0.12), new THREE.MeshLambertMaterial({ color: "#f6f3ee" }));
  frame.position.set(0, 1.02, -3.76);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.88, 0.15), new THREE.MeshLambertMaterial({ color: "#69412b" }));
  door.position.set(0, 0.96, -3.75);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), new THREE.MeshLambertMaterial({ color: "#f2ca52" }));
  knob.position.set(0.32, 0.94, -3.66);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.55), new THREE.MeshLambertMaterial({ color: "#c2c9d4" }));
  step.position.set(0, 0.07, -3.55);

  // Two symmetric windows with shutters & sills
  const wMat = new THREE.MeshLambertMaterial({ map: windowTex() });
  const shMat = new THREE.MeshLambertMaterial({ color: "#3d5e7a" });
  for (const sx of [-1.75, 1.75]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.18), wMat);
    win.position.set(sx, 2.05, -3.78);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.10, 0.16), new THREE.MeshLambertMaterial({ color: "#f6f3ee" }));
    sill.position.set(sx, 1.44, -3.74);
    const shL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.22, 0.06), shMat);
    shL.position.set(sx - 0.62, 2.05, -3.76);
    const shR = shL.clone(); shR.position.x = sx + 0.62;
    house.add(win, sill, shL, shR);
  }

  // Shrub bushes flanking the porch
  const bushMat = new THREE.MeshLambertMaterial({ color: "#4f8c54" });
  for (const bx of [-1.18, 1.18]) {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bushMat);
    bush.scale.set(1.15, 0.85, 0.95);
    bush.position.set(bx, 0.34, -3.55);
    house.add(bush);
  }
  house.add(body, fascia, roof, frame, door, knob, step);
  return house;
}

/** Enclosed, well-lit trunk interior with NO black void ceiling, curved wires & flush torn carpet mat. */
function buildTrunkInterior(): { group: THREE.Group; glowHandle: THREE.Group; cable: THREE.Mesh } {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshLambertMaterial({ map: carpetTex("#44516b", 3, 2) });
  const floorMat = new THREE.MeshLambertMaterial({ map: carpetTex("#344057", 3, 3) });

  // Deeper enclosure so camera never peeks past the top edge into black void!
  const floor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 6.4), floorMat);
  floor.position.set(0, -0.1, 1.0);
  const back = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 0.2), wallMat);
  back.position.set(0, 1.8, -1.6);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.8, 6.4), wallMat);
  left.position.set(-2.5, 1.8, 1.0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.8, 6.4), wallMat);
  right.position.set(2.5, 1.8, 1.0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 6.4), new THREE.MeshLambertMaterial({ map: carpetTex("#44516b", 3, 2) }));
  top.position.set(0, 2.95, 1.0);

  // Trunk lid structural ribs & hinges for realism
  const ribMat = new THREE.MeshLambertMaterial({ color: "#52607d" });
  for (const hx of [-1.45, 1.45]) {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.14), ribMat);
    hinge.position.set(hx, 2.35, -1.42);
    hinge.rotation.z = hx < 0 ? -0.12 : 0.12;
    group.add(hinge);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 0.14), ribMat);
  beam.position.set(0, 2.55, -1.44);
  group.add(beam);

  // Curved exposed wiring mounted cleanly on the right-back wall (won't clip behind character heads!)
  const wireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.55, 1.85, -1.45),
    new THREE.Vector3(1.75, 1.35, -1.40),
    new THREE.Vector3(1.48, 0.92, -1.36),
    new THREE.Vector3(1.22, 0.65, -1.44),
  ]);
  const wire1 = new THREE.Mesh(
    new THREE.TubeGeometry(wireCurve, 20, 0.032, 8, false),
    new THREE.MeshBasicMaterial({ color: "#ff5447" }),
  );
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.42, 1.92, -1.44),
    new THREE.Vector3(1.30, 1.42, -1.32),
    new THREE.Vector3(1.12, 1.04, -1.28),
    new THREE.Vector3(0.95, 0.78, -1.40),
  ]);
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(cableCurve, 20, 0.036, 8, false),
    new THREE.MeshBasicMaterial({ color: "#ffd452" }),
  );
  group.add(wire1, cable);

  // Flat torn carpet flap lying flush on the floor (NOT a thick floating box under the feet!)
  const flap = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.68),
    new THREE.MeshLambertMaterial({ color: "#61708f" }),
  );
  flap.rotation.x = -Math.PI / 2;
  flap.rotation.z = 0.25;
  flap.position.set(1.25, 0.012, -0.78);
  group.add(flap);

  // Realistic glowing fluorescent T-handle mounted under the top beam
  const glowHandle = buildGlowHandle(1.65);
  glowHandle.position.set(0.0, 2.28, -1.22);
  group.add(glowHandle);

  group.add(floor, back, left, right, top);
  return { group, glowHandle, cable };
}

// ---- 21 Camera Keyframes synced to words.json (61.96 s) ----
const CAM_KEYS: CameraKeyframe[] = [
  // 01: 0.00s Modern trunk daylight — hook! ("Cette petite poignée fluo...")
  { t: 0.0, pos: [-2.45, 1.35, 2.85], look: [-0.65, 0.92, 0.0], fov: 44, halflife: 0.25 },
  // 02: 2.30s Punch-in on glowing green handle ("parce qu'une femme a dû s'évader")
  { t: 2.3, pos: [-1.58, 1.18, 1.55], look: [-0.88, 0.98, 0.0], fov: 36, halflife: 0.26 },
  // 03: 5.30s San Francisco street 1995 WS ("En 1995, à San Francisco")
  { t: 5.3, pos: [-0.15, 1.65, 6.2], look: [-0.15, 1.12, 0.0], fov: 46, halflife: 0.26 },
  // 04: 8.20s MS Janette & husband walking near car — pulled back so Janette is cleanly framed!
  { t: 8.2, pos: [-0.95, 1.48, 5.1], look: [-0.85, 1.08, 0.0], fov: 44, halflife: 0.28 },
  // 05: 11.20s MS thief slams trunk ("enfermés dans le coffre")
  { t: 11.2, pos: [-1.95, 1.48, 4.45], look: [-0.85, 0.98, 0.0], fov: 44, halflife: 0.25 },
  // 06: 14.10s Tight CU locked trunk latch ("aucun levier d'ouverture")
  { t: 14.1, pos: [-2.45, 1.02, 2.05], look: [-1.05, 0.72, 0.0], fov: 38, halflife: 0.26 },
  // 07: 17.55s Inside trunk WS ("vous voyez dans le noir complet")
  { t: 17.55, pos: [0.0, 1.25, 3.85], look: [0.0, 1.22, -1.0], fov: 46, halflife: 0.25 },
  // 08: 20.40s MS tearing carpet & wiring ("arraché la moquette")
  { t: 20.4, pos: [0.55, 1.18, 2.85], look: [0.45, 1.0, -1.1], fov: 44, halflife: 0.26 },
  // 09: 23.10s CU tail light wiring ("perturber les feux arrière")
  { t: 23.1, pos: [1.05, 1.28, 2.15], look: [1.22, 1.18, -1.35], fov: 38, halflife: 0.26 },
  // 10: 25.15s Deserted road sunset WS ("Ce plan a raté / abandonné")
  { t: 25.15, pos: [0.2, 1.72, 5.8], look: [-0.15, 1.0, 0.0], fov: 46, halflife: 0.26 },
  // 11: 28.55s Inside trunk glowing cable ("repéré une minuscule lueur")
  { t: 28.55, pos: [0.15, 1.48, 2.65], look: [0.1, 1.78, -1.2], fov: 40, halflife: 0.26 },
  // 12: 33.75s CU pulling cable ("Son mari a tiré sur le fil")
  { t: 33.75, pos: [0.65, 1.32, 2.35], look: [0.75, 1.25, -1.25], fov: 38, halflife: 0.25 },
  // 13: 35.40s Sunset trunk pops open! ("le coffre a sauté, enfuis")
  { t: 35.4, pos: [-2.35, 1.48, 4.65], look: [-0.85, 1.02, 0.0], fov: 46, halflife: 0.22 },
  // 14: 38.25s SF home with officer ("De retour chez eux, la police")
  { t: 38.25, pos: [0.1, 1.58, 5.4], look: [0.0, 1.18, 0.0], fov: 45, halflife: 0.26 },
  // 15: 40.90s MS relieved couple ("bébé était sain et sauf")
  { t: 40.9, pos: [0.2, 1.42, 3.85], look: [0.1, 1.2, 0.0], fov: 42, halflife: 0.28 },
  // 16: 43.25s Hearing/campaign room WS ("campagne acharnée")
  { t: 43.25, pos: [0.0, 1.58, 5.25], look: [0.0, 1.28, -0.5], fov: 46, halflife: 0.25 },
  // 17: 46.20s MS Janette presenting ("plus de 900 cas")
  { t: 46.2, pos: [-0.35, 1.45, 3.85], look: [-0.2, 1.25, 0.0], fov: 42, halflife: 0.26 },
  // 18: 49.00s Campaign room reverse ("été tragique en 1998")
  { t: 49.0, pos: [0.45, 1.52, 4.2], look: [0.15, 1.25, 0.0], fov: 44, halflife: 0.26 },
  // 19: 53.15s Hearing wide ("la règle fédérale a tout changé")
  { t: 53.15, pos: [0.0, 1.58, 4.85], look: [0.0, 1.28, -0.4], fov: 44, halflife: 0.26 },
  // 20: 55.20s Daylight modern car WS ("1er septembre 2001")
  { t: 55.2, pos: [-2.45, 1.45, 3.95], look: [-0.55, 1.0, 0.0], fov: 44, halflife: 0.26 },
  // 21: 58.30s MS open trunk + glowing handle ("poignée d'ouverture intérieure")
  { t: 58.3, pos: [-1.85, 1.24, 1.95], look: [-0.95, 1.0, 0.0], fov: 38, halflife: 0.28 },
];

class TrunkReleaseScene implements L8novaScene {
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

  private streetSet!: THREE.Group;
  private trunkSet!: THREE.Group;
  private hearingSet!: THREE.Group;
  private carLid!: THREE.Group;
  private glowHandle!: THREE.Group;
  private cable!: THREE.Mesh;
  private house!: THREE.Group;

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.sun = new THREE.DirectionalLight("#fff6e8", 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight("#eaf4ff", "#6e7e99", 1.15);
    scene.add(this.hemi);
    this.roomFill = new THREE.PointLight("#dcebff", 2.3, 18, 1.2);
    this.roomFill.position.set(0, 2.75, 2.2);
    scene.add(this.roomFill);

    this.cast = new CastRenderer(scene);

    // ==================== SET 1/2/4: STREET + SCULPTED CAR ====================
    this.streetSet = new THREE.Group();
    const road = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), new THREE.MeshLambertMaterial({ map: roadTex(8, 2) }));
    road.rotation.x = -Math.PI / 2;
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(26, 8), new THREE.MeshLambertMaterial({ map: sidewalkTex(8, 2) }));
    walk.rotation.x = -Math.PI / 2; walk.position.set(0, 0.02, -5.5);

    this.house = buildHouse();
    const { group: carGroup, lid } = buildSedan("#3b6fa8");
    this.carLid = lid;
    // Car center shifted slightly right so rear trunk faces left-center cleanly
    carGroup.position.set(0.35, 0, 0);
    this.streetSet.add(road, walk, this.house, carGroup);
    scene.add(this.streetSet);

    // Optional background GLB car (won't interfere with hero car's articulated trunk)
    loadToonGlb("/kits/cars/sedan.glb", { height: 1.45, pos: [5.4, 0, -2.5], rot: [0, Math.PI * 0.5, 0] })
      .then((glb) => this.streetSet.add(glb))
      .catch(() => { /* fallback hero sedan already visible */ });

    // ==================== SET 3: INSIDE TRUNK (NO BLACK VOID) ====================
    const tr = buildTrunkInterior();
    this.trunkSet = tr.group;
    this.glowHandle = tr.glowHandle;
    this.cable = tr.cable;
    scene.add(this.trunkSet);

    // ==================== SET 5: HEARING / CAMPAIGN ROOM ====================
    this.hearingSet = new THREE.Group();
    const hFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshLambertMaterial({ map: sidewalkTex(6, 6) }));
    hFloor.rotation.x = -Math.PI / 2;
    const hWall = new THREE.Mesh(new THREE.BoxGeometry(12, 5.8, 0.3), new THREE.MeshLambertMaterial({ map: wallPanelTex() }));
    hWall.position.set(0, 2.9, -3.2);

    // Brass official seal centered high on the wall
    const seal = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 32),
      new THREE.MeshLambertMaterial({ map: sealTex() }),
    );
    seal.position.set(0.0, 2.88, -3.02);

    // Flanking warm wall sconces
    for (const sx of [-1.85, 1.85]) {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.12), new THREE.MeshLambertMaterial({ color: "#b58b3a" }));
      mount.position.set(sx, 2.48, -3.02);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({ color: "#ffe7a8" }));
      bulb.position.set(sx, 2.62, -2.96);
      this.hearingSet.add(mount, bulb);
    }

    // Wooden desk with low paper stacks pushed to the EDGES so officer's face is 100% clear
    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 0.88), new THREE.MeshLambertMaterial({ color: "#785339" }));
    desk.position.set(0, 0.45, -1.5);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.08, 0.98), new THREE.MeshLambertMaterial({ color: "#8f6547" }));
    deskTop.position.set(0, 0.92, -1.5);
    const paperStackL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.28), new THREE.MeshLambertMaterial({ color: "#f7f9fc" }));
    paperStackL.position.set(-1.35, 1.03, -1.5);
    const paperStackR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.28), new THREE.MeshLambertMaterial({ color: "#f7f9fc" }));
    paperStackR.position.set(1.42, 1.04, -1.5);
    // Small brass gavel in front of the officer
    const gavelHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#4d2f1e" }));
    gavelHandle.position.set(0.18, 0.99, -1.25);
    const gavelHead = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.11, 10), new THREE.MeshLambertMaterial({ color: "#d4a633" }));
    gavelHead.position.set(0.08, 0.99, -1.25);

    this.hearingSet.add(hFloor, hWall, seal, desk, deskTop, paperStackL, paperStackR, gavelHandle, gavelHead);
    scene.add(this.hearingSet);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const inTrunk = (t >= 17.55 && t < 25.15) || (t >= 28.55 && t < 35.4);
    const inHearing = t >= 43.25 && t < 55.2;
    const isStreet = !inTrunk && !inHearing;
    const isDayModern = t < 5.3 || t >= 55.2;
    const isSunset = (t >= 25.15 && t < 28.55) || (t >= 35.4 && t < 38.25);

    this.streetSet.visible = isStreet;
    this.house.visible = !isSunset;
    this.trunkSet.visible = inTrunk;
    this.hearingSet.visible = inHearing;

    const light: LightKey = inTrunk ? "indoor" : inHearing ? "indoor" : isSunset ? "sunset" : isDayModern ? "day" : "golden";
    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    if (inTrunk) {
      scene.background = new THREE.Color("#2b364d");
      this.hemi.intensity = 1.15;
      this.roomFill.intensity = 2.0;
      const pulse = t >= 28.55 ? 0.92 + 0.22 * Math.sin(t * 7.5) : 0.85;
      this.glowHandle.scale.setScalar(1.65 * pulse);
      this.cable.rotation.z = t >= 33.75 ? -0.18 : 0.0;
    } else if (inHearing) {
      scene.background = new THREE.Color("#c8d6e8");
      this.hemi.intensity = 1.25;
      this.roomFill.intensity = 2.4;
    } else if (isSunset) {
      scene.background = new THREE.Color("#d97848");
      this.hemi.intensity = 1.15;
      this.roomFill.intensity = 1.2;
    } else {
      scene.background = new THREE.Color(isDayModern ? "#bfe4fa" : "#f2cf9e");
      this.hemi.intensity = 1.25;
      this.roomFill.intensity = 1.6;
    }

    // Animate trunk lid
    if (t < 5.3 || t >= 55.2) {
      this.carLid.rotation.z = -1.15;
    } else if (t >= 35.4 && t < 38.25) {
      const pop = Math.min(1, (t - 35.4) / 0.35);
      this.carLid.rotation.z = -1.25 * pop;
    } else {
      this.carLid.rotation.z = 0;
    }

    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);
    const h3 = movingHold(t, 3);

    // Note: Car world bbox is roughly x=[-1.03..+1.73], z=[-0.72..+0.72]
    if (isStreet) {
      if (isDayModern) {
        const w = walkPath(t, t < 5.3 ? 0.2 : 55.5, t < 5.3 ? 2.4 : 58.2, -2.15, 0.95, -1.35, 0.95);
        placeCharacter(stage, {
          id: "jan_mod", seed: 1, outfit: JANETTE, x: w.x, y: 0, z: w.z, scale: h1.sy,
          dirX: w.dirX || 0.3, dirZ: w.dirZ || 1, expr: "smile",
          front: { mode: w.moving ? "stroll" : "stand", phase: w.phase, headTilt: h1.headTiltDeg, wave: 0.5 },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      } else if (t >= 5.3 && t < 17.55) {
        // Strictly clear of car bumper (z = 1.05, x stops at -1.18) and centered in still 280!
        const w = walkPath(t, 5.5, 9.0, -2.15, 1.05, -1.18, 1.05);
        const React = popReact(t, 11.4, 0.35, 1.15);
        placeCharacter(stage, {
          id: "jan_sf", seed: 1, outfit: JANETTE, x: w.x, y: 0, z: w.z, scale: h1.sy * React.sy,
          dirX: 0.3, dirZ: 1, expr: t >= 11.2 ? "shock" : "smile",
          front: { mode: w.moving ? "stroll" : "stand", phase: w.phase, headTilt: h1.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
        if (t >= 9.5) {
          placeCharacter(stage, {
            id: "thief_sf", seed: 3, outfit: THIEF, x: -0.35 + h3.driftX, y: 0, z: 1.12, scale: h3.sy,
            dirX: -0.3, dirZ: 1, expr: "stern",
            front: { mode: "stand", tilt: 5 * Math.sin(t * 2), wave: 0.8 },
          }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
        }
      } else if (t >= 35.4 && t < 38.25) {
        // Starts cleanly behind bumper (x = -1.42, z = 0.92), runs outward away from car — ZERO clipping!
        const run = walkPath(t, 35.6, 38.0, -1.42, 0.92, -2.45, 1.45);
        const pop = popReact(t, 35.45, 0.4, 1.2);
        placeCharacter(stage, {
          id: "jan_esc", seed: 1, outfit: JANETTE, x: run.x, y: 0, z: run.z, scale: pop.sy,
          dirX: run.dirX, dirZ: run.dirZ, expr: "relief_open",
          front: { mode: "march", phase: run.phase, wave: 0.9 },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
        stage.fx.push({ key: "popBurst", cw: 240, ch: 240, draw: (p) => fxBurst(p, (t - 35.4) % 0.8, "#ffe36e", 9, 20, 85), x: -1.15, y: 1.25, z: 0.45, w: 0.9, h: 0.9 });
      } else if (t >= 38.25 && t < 43.25) {
        placeCharacter(stage, {
          id: "off_sf", seed: 4, outfit: OFFICER, x: 0.72 + h3.driftX, y: 0, z: 1.12, scale: h3.sy,
          dirX: -0.2, dirZ: 1, expr: "smile", front: { mode: "stand", wave: 0.6 },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
        placeCharacter(stage, {
          id: "jan_rel", seed: 1, outfit: JANETTE, x: -0.68 + h1.driftX, y: 0, z: 1.15, scale: h1.sy,
          dirX: 0.3, dirZ: 1, expr: "relief", front: { mode: "stand", headTilt: h1.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
        placeCharacter(stage, {
          id: "hus_rel", seed: 2, outfit: HUSBAND, x: -0.02 + h2.driftX, y: 0, z: 1.10, scale: h2.sy,
          dirX: 0.2, dirZ: 1, expr: "grin", front: { mode: "stand", headTilt: h2.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      }
    } else if (inTrunk) {
      const expr: Expr = t >= 28.55 ? "shock" : "nervous";
      placeCharacter(stage, {
        id: "jan_tr", seed: 1, outfit: JANETTE, x: -0.62 + h1.driftX, y: 0, z: -0.25, scale: h1.sy,
        dirX: 0.35, dirZ: 1, expr,
        front: { mode: "stand", headTilt: h1.headTiltDeg + 5 * Math.sin(t * 2.2), wave: 0.85, look: 0.5 },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      placeCharacter(stage, {
        id: "hus_tr", seed: 2, outfit: HUSBAND, x: 0.48 + h2.driftX, y: 0, z: -0.35, scale: h2.sy,
        dirX: -0.25, dirZ: 1, expr: t >= 33.75 ? "stern" : "nervous",
        front: { mode: "stand", headTilt: h2.headTiltDeg, wave: t >= 33.75 ? 1.0 : 0.3 },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      if (t >= 28.55) {
        stage.fx.push({ key: "glowRing", cw: 200, ch: 200, draw: (p) => fxRing(p, (t - 28.55) % 1.0), x: 0.0, y: 2.1, z: -1.1, w: 0.65, h: 0.65 });
      }
    } else if (inHearing) {
      placeCharacter(stage, {
        id: "jan_hear", seed: 1, outfit: JANETTE, x: -0.60 + h1.driftX, y: 0, z: 0.25, scale: h1.sy,
        dirX: 0.3, dirZ: 1, expr: "stern",
        front: { mode: "stand", wave: 0.65 + 0.3 * Math.sin(t * 4), headTilt: h1.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      placeCharacter(stage, {
        id: "off_hear", seed: 4, outfit: OFFICER, x: 0.58 + h3.driftX, y: 0, z: -2.15, scale: h3.sy * 0.96,
        dirX: -0.2, dirZ: 1, expr: "shock",
        front: { mode: "stand", headTilt: h3.headTiltDeg + 4 * Math.sin(t * 3) },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      if (t >= 46.2 && t < 49.0) {
        stage.fx.push({ key: "hearStars", cw: 200, ch: 200, draw: (p) => fxStars(p, (t - 46.2) % 1.0), x: 0.58, y: 1.98, z: -2.05, w: 0.55, h: 0.55 });
      }
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: inTrunk ? 3.5 : 3.0, focus: inTrunk ? [0.0, 1.4, -0.8] : [-0.2, 1.1, 0.0] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new TrunkReleaseScene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);