// "Pourquoi les cosmonautes emportaient un fusil" — TP-82 (1986–2006)
// 58.0 s (1740 frames @ 30 FPS), 1080x1920 vertical, L8NOVA v2 (2D characters in 6 lit 3D worlds).
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import {
  SpringCameraRig,
  CameraKeyframe,
  movingHold,
  squashStretch,
  clamp01,
  smootherstep,
  lerp,
} from "../core/camera-rig";
import {
  createSkyDome,
  setSkyLight,
  createCloudLayer,
  createSunDisc,
  applyLighting,
  signBoard,
  V,
} from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, fxPuff, fxBurst, fxRing, fxStars } from "../core/toon";

const FPS = 30;
const DURATION_SEC = 58.0;
const TOTAL_FRAMES = Math.round(DURATION_SEC * FPS);

// ---- Story Cast (3 distinct 2D cartoon characters) ----
const LEONOV: Outfit = createOutfit({
  jacket: "#d95b2b",
  pants: "#323c4e",
  boots: "#262328",
  hair: "#4d3c32",
  skin: "#f6cfb0",
  belt: "#242228",
  buttons: "#f0d27a",
});

const BELYAEV: Outfit = createOutfit({
  jacket: "#2f649e",
  pants: "#27374e",
  boots: "#231e22",
  hat: "hair",
  hair: "#3c3532",
  skin: "#f0c39e",
  moustache: "#3c3028",
  buttons: "#e8c45a",
});

const ENGINEER: Outfit = createOutfit({
  jacket: "#dfe3e8",
  pants: "#384050",
  boots: "#2d2626",
  hat: "hair",
  hair: "#5a5662",
  skin: "#efd0b6",
  buttons: "#8b98a8",
  build: "stout",
});

type SceneKey = "capsule" | "control" | "orbit" | "drop" | "taiga" | "rescue";

type Beat = {
  t0: number;
  t1: number;
  scene: SceneKey;
  light: LightKey;
  focus: [number, number, number];
  cInf: number;
};

// 26 framings synced to the French voiceover (~2.2 s median, max 3.2 s)
const BEATS: Beat[] = [
  { t0: 0.0, t1: 2.2, scene: "capsule", light: "indoor", focus: [0, 1.35, 0], cInf: 6 },
  { t0: 2.2, t1: 4.5, scene: "capsule", light: "indoor", focus: [0.35, 1.2, 0.2], cInf: 10 },
  { t0: 4.5, t1: 6.8, scene: "control", light: "day", focus: [0, 1.4, -0.5], cInf: 5 },
  { t0: 6.8, t1: 8.8, scene: "control", light: "day", focus: [0.4, 1.45, -0.4], cInf: 9 },
  { t0: 8.8, t1: 11.2, scene: "orbit", light: "night", focus: [0, 2.0, 0], cInf: 2 },
  { t0: 11.2, t1: 13.6, scene: "capsule", light: "indoor", focus: [0.05, 1.15, 0.45], cInf: 12 },
  { t0: 13.6, t1: 16.0, scene: "capsule", light: "indoor", focus: [-0.2, 1.18, 0.4], cInf: 11 },
  { t0: 16.0, t1: 18.2, scene: "capsule", light: "indoor", focus: [0.22, 1.15, 0.42], cInf: 12 },
  { t0: 18.2, t1: 20.4, scene: "control", light: "day", focus: [0, 1.65, -2.5], cInf: 4 },
  { t0: 20.4, t1: 22.8, scene: "capsule", light: "indoor", focus: [0.05, 1.15, 0.45], cInf: 10 },
  { t0: 22.8, t1: 25.0, scene: "capsule", light: "indoor", focus: [0.1, 1.15, 0.45], cInf: 11 },
  { t0: 25.0, t1: 27.2, scene: "orbit", light: "night", focus: [0, 2.0, 0], cInf: 3 },
  { t0: 27.2, t1: 29.5, scene: "drop", light: "sunset", focus: [0, 4.2, 0], cInf: 2 },
  { t0: 29.5, t1: 31.8, scene: "drop", light: "sunset", focus: [0, 2.6, 0], cInf: 4 },
  { t0: 31.8, t1: 34.0, scene: "taiga", light: "storm", focus: [0, 1.3, 0], cInf: 4 },
  { t0: 34.0, t1: 36.2, scene: "taiga", light: "storm", focus: [-0.4, 1.25, 0.3], cInf: 7 },
  { t0: 36.2, t1: 38.6, scene: "taiga", light: "storm", focus: [0.5, 1.3, -1.2], cInf: 6 },
  { t0: 38.6, t1: 41.0, scene: "taiga", light: "night", focus: [0.0, 1.25, 0.4], cInf: 8 },
  { t0: 41.0, t1: 43.2, scene: "control", light: "day", focus: [-0.2, 1.4, -0.4], cInf: 6 },
  { t0: 43.2, t1: 45.4, scene: "capsule", light: "indoor", focus: [0.05, 1.15, 0.45], cInf: 10 },
  { t0: 45.4, t1: 47.6, scene: "orbit", light: "night", focus: [0, 2.0, 0], cInf: 2 },
  { t0: 47.6, t1: 49.8, scene: "taiga", light: "storm", focus: [-0.3, 1.25, 0.4], cInf: 7 },
  { t0: 49.8, t1: 52.2, scene: "taiga", light: "storm", focus: [0.0, 2.8, -0.5], cInf: 4 },
  { t0: 52.2, t1: 54.6, scene: "rescue", light: "golden", focus: [0.0, 2.2, -1.2], cInf: 4 },
  { t0: 54.6, t1: 56.6, scene: "rescue", light: "golden", focus: [0.0, 1.6, 0.2], cInf: 6 },
  { t0: 56.6, t1: 58.0, scene: "rescue", light: "golden", focus: [0.0, 1.5, 0.0], cInf: 5 },
];

// Camera keyframes land 6–12 frames (~0.25 s) BEFORE each beat word for crisp sync
const CAM_KEYS: CameraKeyframe[] = [
  // Frame 0 = thumbnail: Leonov mid-act holding the triple-barrel TP-82 in the Soyuz capsule
  { t: 0.0, pos: [0.3, 1.55, 5.1], look: [-0.2, 1.25, 0.0], fov: 46, halflife: 0.25 },
  { t: 2.0, pos: [0.25, 1.38, 2.35], look: [0.22, 1.15, 0.35], fov: 36, halflife: 0.32 },
  // Control room: engineers reacting
  { t: 4.3, pos: [-1.8, 1.7, 5.2], look: [0.0, 1.35, -0.8], fov: 44, halflife: 0.24 },
  { t: 6.5, pos: [0.85, 1.52, 2.9], look: [0.35, 1.35, -0.4], fov: 38, halflife: 0.32 },
  // Orbit: Soyuz floating over blue Earth
  { t: 8.6, pos: [-3.4, 3.4, 8.2], look: [0.0, 1.9, 0.0], fov: 45, halflife: 0.35 },
  // Back to capsule: TP-82 close-ups (3 barrels + machete stock)
  { t: 11.0, pos: [0.55, 1.32, 1.95], look: [0.05, 1.15, 0.45], fov: 34, halflife: 0.28 },
  { t: 13.4, pos: [-0.65, 1.28, 1.85], look: [-0.08, 1.15, 0.45], fov: 34, halflife: 0.35 },
  { t: 15.8, pos: [0.15, 1.5, 2.15], look: [0.1, 1.15, 0.45], fov: 35, halflife: 0.32 },
  // Control room board ("1986 - 2006")
  { t: 18.0, pos: [0.0, 1.85, 4.9], look: [0.0, 1.65, -2.5], fov: 42, halflife: 0.28 },
  // Gun detail beats
  { t: 20.2, pos: [-0.45, 1.36, 1.9], look: [0.05, 1.16, 0.45], fov: 33, halflife: 0.3 },
  { t: 22.6, pos: [0.48, 1.28, 1.85], look: [0.08, 1.16, 0.45], fov: 33, halflife: 0.3 },
  // Orbit mystery question
  { t: 24.8, pos: [3.2, 2.9, 7.6], look: [0.0, 2.0, 0.0], fov: 44, halflife: 0.35 },
  // Voskhod 2 off-course parachute descent (sunset)
  { t: 27.0, pos: [-4.8, 5.2, 11.5], look: [0.0, 4.2, 0.0], fov: 46, halflife: 0.36 },
  { t: 29.3, pos: [2.8, 3.3, 8.2], look: [0.0, 2.5, 0.0], fov: 44, halflife: 0.36 },
  // Siberian taiga crash & cold night
  { t: 31.6, pos: [-3.2, 1.9, 6.8], look: [0.0, 1.2, 0.0], fov: 44, halflife: 0.28 },
  { t: 33.8, pos: [-1.1, 1.48, 3.3], look: [-0.35, 1.22, 0.25], fov: 38, halflife: 0.32 },
  { t: 36.0, pos: [1.6, 1.52, 4.8], look: [0.65, 1.25, -1.6], fov: 40, halflife: 0.32 },
  { t: 38.4, pos: [0.0, 1.38, 3.1], look: [0.0, 1.18, 0.25], fov: 38, halflife: 0.35 },
  // Leonov demands a real survival gun
  { t: 40.8, pos: [-1.2, 1.55, 3.8], look: [-0.15, 1.32, -0.4], fov: 40, halflife: 0.26 },
  { t: 43.0, pos: [0.35, 1.35, 2.25], look: [0.05, 1.15, 0.45], fov: 35, halflife: 0.28 },
  // Not for aliens in orbit
  { t: 45.2, pos: [-2.6, 2.7, 7.2], look: [0.0, 2.0, 0.0], fov: 43, halflife: 0.32 },
  // Real purpose: wood, flare, bears/wolves, rescue
  { t: 47.4, pos: [-1.4, 1.5, 4.1], look: [-0.3, 1.22, 0.3], fov: 40, halflife: 0.28 },
  { t: 49.6, pos: [0.6, 1.85, 6.4], look: [0.0, 3.1, -0.4], fov: 46, halflife: 0.32 },
  { t: 52.0, pos: [3.2, 2.6, 7.8], look: [0.0, 2.1, -1.0], fov: 45, halflife: 0.3 },
  { t: 54.4, pos: [-1.2, 1.65, 4.8], look: [0.0, 1.55, 0.1], fov: 42, halflife: 0.35 },
  { t: 56.4, pos: [0.0, 1.55, 4.2], look: [0.0, 1.45, 0.0], fov: 40, halflife: 0.5 },
];

function makeMat(color: string, emissive?: string, emissiveIntensity = 0.25) {
  return new THREE.MeshLambertMaterial({
    color,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity: emissive ? emissiveIntensity : 0,
  });
}

function buildTP82Prop(): THREE.Group {
  const g = new THREE.Group();
  const steel = makeMat("#4a515d");
  const wood = makeMat("#8a5430");
  const blade = makeMat("#b8c2cf");
  // Two upper smoothbore barrels + one lower rifled barrel
  const bGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.68, 12);
  bGeo.rotateZ(Math.PI / 2);
  const b1 = new THREE.Mesh(bGeo, steel);
  b1.position.set(0.18, 0.055, 0.032);
  const b2 = new THREE.Mesh(bGeo, steel);
  b2.position.set(0.18, 0.055, -0.032);
  const b3 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.66, 12).rotateZ(Math.PI / 2), steel);
  b3.position.set(0.17, -0.002, 0);
  // Receiver & grip
  const rec = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.11), steel);
  rec.position.set(-0.14, 0.02, 0);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.08), wood);
  grip.position.set(-0.26, -0.1, 0);
  grip.rotation.z = -0.35;
  // Detachable stock/machete
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.05), blade);
  stock.position.set(-0.48, -0.02, 0);
  const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.07), wood);
  sheath.position.set(-0.42, -0.02, 0);
  g.add(b1, b2, b3, rec, grip, stock, sheath);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

function buildSoyuzCapsule(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const hull = makeMat("#e8e4da");
  const dark = makeMat("#353c48");
  const accent = makeMat("#d95b2b");
  const panelMat = makeMat("#2c5ea8", "#1e3f73", 0.3);
  const desc = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.05, 1.5, 16), hull);
  desc.position.y = 0.75;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 14), hull);
  orb.position.y = 2.05;
  const heat = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 0.92, 0.22, 16), dark);
  heat.position.y = 0.06;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.14, 16), accent);
  band.position.y = 1.48;
  const pL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.75), panelMat);
  pL.position.set(-2.0, 0.95, 0);
  const pR = pL.clone();
  pR.position.x = 2.0;
  g.add(desc, orb, heat, band, pL, pR);
  g.scale.setScalar(scale);
  return g;
}

function buildPine(h = 4.2, snowy = true): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, h * 0.35, 8), makeMat("#5b3b29"));
  trunk.position.y = h * 0.175;
  const leafMat = makeMat(snowy ? "#2c4f4a" : "#2e5c3e");
  const snowMat = makeMat("#eaf2fa");
  for (let i = 0; i < 3; i++) {
    const r = (1.15 - i * 0.26) * (h / 4.2);
    const ch = h * 0.34;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, ch, 9), leafMat);
    cone.position.y = h * (0.36 + i * 0.22);
    g.add(cone);
    if (snowy) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, ch * 0.42, 9), snowMat);
      cap.position.y = cone.position.y + ch * 0.3;
      g.add(cap);
    }
  }
  g.add(trunk);
  return g;
}

function buildHelicopter(): { group: THREE.Group; rotor: THREE.Object3D } {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 3.2), makeMat("#e89a2c"));
  body.position.y = 0.85;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), makeMat("#9bc5e8"));
  nose.scale.set(1.0, 0.68, 0.85);
  nose.position.set(0, 0.82, 1.55);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 2.4), makeMat("#e89a2c"));
  tail.position.set(0, 0.95, -2.5);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.5), makeMat("#d94c2b"));
  fin.position.set(0, 1.35, -3.55);
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.52, 0.1);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.06, 0.2), makeMat("#22252e"));
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 4.8), makeMat("#22252e"));
  rotor.add(b1, b2);
  g.add(body, nose, tail, fin, rotor);
  return { group: g, rotor };
}

class Tp82Scene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = FPS;
  readonly totalFrames = TOTAL_FRAMES;

  private sky!: ReturnType<typeof createSkyDome>;
  private sunDisc!: THREE.Mesh;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private cast!: CastRenderer;
  private camRig = new SpringCameraRig(CAM_KEYS, FPS, 0.025);
  private camRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private groups!: Record<SceneKey, THREE.Group>;
  private gun!: THREE.Group;
  private orbitCap!: THREE.Group;
  private dropCap!: THREE.Group;
  private flare!: THREE.Mesh;
  private heli!: { group: THREE.Group; rotor: THREE.Object3D };

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    // createCloudLayer removed so orbit stays cloud-free
    this.sunDisc = createSunDisc(scene, "day");

    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55);
    scene.add(this.hemi);

    this.cast = new CastRenderer(scene);

    // 1. CAPSULE INTERIOR (indoor)
    const capsule = new THREE.Group();
    const capFloor = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.2, 24), makeMat("#4a505d"));
    capFloor.position.y = -0.1;
    const capWall = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 4.4, 24, 1, true),
      new THREE.MeshLambertMaterial({ color: "#b6afa2", side: THREE.BackSide }),
    );
    capWall.position.y = 2.1;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.58, 0.72), makeMat("#c96b2c"));
    crate.position.set(0.05, 0.29, 0.45);
    const nazSign = signBoard("KIT TP-82", 1.75, 0.42, "#f3ebd4", "#221e28", "#6d4026");
    nazSign.position.set(-0.15, 2.2, -2.95);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.25), makeMat("#2c3442"));
    panel.position.set(0.0, 1.35, -2.85);
    this.gun = buildTP82Prop();
    this.gun.position.set(0.05, 1.15, 0.45);
    capsule.add(capFloor, capWall, crate, nazSign, panel, this.gun);

    // 2. MISSION CONTROL (day)
    const control = new THREE.Group();
    const ctrlFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), makeMat("#cfd3db"));
    ctrlFloor.rotation.x = -Math.PI / 2;
    const ctrlBack = new THREE.Mesh(new THREE.BoxGeometry(14, 5.5, 0.4), makeMat("#dfe4ec"));
    ctrlBack.position.set(0, 2.75, -3.2);
    const screen = signBoard("SOYOUZ 86-06", 2.9, 0.95, "#182b4a", "#dceeff", "#4e6f9e");
    screen.position.set(0, 2.35, -2.9); screen.scale.setScalar(0.65);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.85, 0.9), makeMat("#566070"));
    desk.position.set(0, 0.42, -0.8);
    control.add(ctrlFloor, ctrlBack, screen, desk);

    // 3. ORBIT (night)
    const orbit = new THREE.Group();
    const earth = new THREE.Mesh(new THREE.SphereGeometry(6.5, 32, 24), makeMat("#2a6eb5"));
    earth.position.set(0, -6.2, -5.0);
    const cloudBand = new THREE.Mesh(new THREE.SphereGeometry(6.62, 24, 18), new THREE.MeshLambertMaterial({ color: "#eaf2ff", transparent: true, opacity: 0.35 }));
    cloudBand.position.copy(earth.position);
    this.orbitCap = buildSoyuzCapsule(0.85);
    this.orbitCap.position.set(0, 2.0, 0);
    orbit.add(earth, cloudBand, this.orbitCap);

    // 4. VOSKHOD 2 DESCENT (sunset)
    const drop = new THREE.Group();
    const dropGround = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), makeMat("#e3ecf5"));
    dropGround.rotation.x = -Math.PI / 2;
    for (let i = -5; i <= 5; i++) {
      const p = buildPine(3.6 + (Math.abs(i) % 3) * 0.7, true);
      p.position.set(i * 3.2, 0, -6 - (Math.abs(i) % 2) * 3.5);
      drop.add(p);
    }
    this.dropCap = new THREE.Group();
    const dBall = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 14), makeMat("#e5e0d4"));
    const chute = new THREE.Mesh(
      new THREE.SphereGeometry(2.3, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshLambertMaterial({ color: "#e85c35", side: THREE.DoubleSide }),
    );
    chute.position.y = 2.35;
    this.dropCap.add(dBall, chute);
    drop.add(dropGround, this.dropCap);

    // 5. SIBERIAN TAIGA (storm / night)
    const taiga = new THREE.Group();
    const snow = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), makeMat("#dce8f5"));
    snow.rotation.x = -Math.PI / 2;
    const crashed = buildSoyuzCapsule(0.8);
    crashed.position.set(-1.35, 0.25, -1.6);
    crashed.rotation.z = 0.28;
    const treeCoords: Array<[number, number, number]> = [
      [-4.2, -3.5, 5.2], [-2.5, -5.2, 4.5], [1.8, -4.6, 5.5], [4.0, -3.2, 4.8],
      [-5.1, 0.5, 4.4], [4.8, 0.2, 4.9], [0.2, -6.2, 6.0],
    ];
    for (const [tx, tz, th] of treeCoords) {
      const p = buildPine(th, true);
      p.position.set(tx, 0, tz);
      taiga.add(p);
    }
    // Bear silhouette peeking between the trees
    const bear = new THREE.Group();
    const bBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.65), makeMat("#3d2d28"));
    bBody.position.y = 0.72;
    const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), makeMat("#3d2d28"));
    bHead.position.set(0, 1.5, 0.1);
    bear.add(bBody, bHead);
    bear.position.set(1.65, 0, -2.6);
    this.flare = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), makeMat("#ff4b38", "#ff6845", 1.8));
    this.flare.position.set(0, 2.0, 0);
    taiga.add(snow, crashed, bear, this.flare);

    // 6. RESCUE CLEARING (golden)
    const rescue = new THREE.Group();
    const rSnow = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), makeMat("#f0e6dc"));
    rSnow.rotation.x = -Math.PI / 2;
    for (const [tx, tz, th] of [[-4.8, -4.0, 5.0], [4.6, -4.2, 4.8], [-2.2, -6.0, 5.4], [2.8, -5.8, 5.2]]) {
      const p = buildPine(th, true);
      p.position.set(tx, 0, tz);
      rescue.add(p);
    }
    this.heli = buildHelicopter();
    this.heli.group.position.set(2.5, 3.8, -5.5);
    rescue.add(rSnow, this.heli.group);

    this.groups = { capsule, control, orbit, drop, taiga, rescue };
    for (const g of Object.values(this.groups)) scene.add(g);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const beat = BEATS.find((b) => t >= b.t0 && t < b.t1) ?? BEATS[BEATS.length - 1];
    for (const [k, g] of Object.entries(this.groups)) {
      g.visible = k === beat.scene;
    }

    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, beat.light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, beat.light);

    const stage: Stage = { places: [], fx: [] };
    const leoHold = movingHold(t, 1);
    const belHold = movingHold(t, 2);
    const engHold = movingHold(t, 3);

    // Animate props per active scene
    if (beat.scene === "capsule") {
      this.gun.rotation.y = Math.sin(t * 0.9) * 0.35 + (t > 11.0 && t < 25.0 ? (t - 11.0) * 0.25 : 0);
      this.gun.position.y = 1.15 + Math.sin(t * 2.1) * 0.03;
      const takeSy = t >= 1.8 && t <= 2.3 ? 1.0 + 0.08 * Math.sin(((t - 1.8) / 0.5) * Math.PI) : leoHold.sy;
      const [, sy] = squashStretch(takeSy);
      placeCharacter(
        stage,
        {
          id: "leonov_cap",
          seed: 1,
          outfit: LEONOV,
          x: -0.68 + leoHold.driftX,
          y: 0,
          z: 0.12,
          scale: sy,
          dirX: 0.35,
          dirZ: 1,
          expr: t < 4.5 ? "smile" : "smile_closed",
          front: { headTilt: leoHold.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        beat.light,
        t,
        this.fps,
      );
    } else if (beat.scene === "control") {
      placeCharacter(
        stage,
        {
          id: "eng_ctrl",
          seed: 3,
          outfit: ENGINEER,
          x: 0.45 + engHold.driftX,
          y: 0,
          z: -0.15,
          scale: engHold.sy,
          dirX: -0.25,
          dirZ: 1,
          expr: t < 8.8 ? "shock" : "neutral",
          front: { headTilt: engHold.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        beat.light,
        t,
        this.fps,
      );
      placeCharacter(
        stage,
        {
          id: "leo_ctrl",
          seed: 1,
          outfit: LEONOV,
          x: -0.62 + leoHold.driftX,
          y: 0,
          z: 0.05,
          scale: leoHold.sy,
          dirX: 0.3,
          dirZ: 1,
          expr: "stern",
          front: { headTilt: leoHold.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        beat.light,
        t,
        this.fps,
      );
    } else if (beat.scene === "orbit") {
      this.orbitCap.rotation.y = t * 0.28;
      this.orbitCap.rotation.z = Math.sin(t * 0.7) * 0.12;
      this.orbitCap.position.y = 2.0 + Math.sin(t * 0.9) * 0.18;
    } else if (beat.scene === "drop") {
      const u = clamp01((t - 27.2) / 4.6);
      this.dropCap.position.set(lerp(-1.2, 0.2, u), lerp(5.8, 1.4, u), 0);
      this.dropCap.rotation.z = Math.sin(t * 2.2) * 0.16;
    } else if (beat.scene === "taiga") {
      const flareActive = t >= 49.6;
      this.flare.visible = flareActive;
      if (flareActive) {
        const fu = clamp01((t - 49.6) / 2.4);
        this.flare.position.set(lerp(-0.2, 0.3, fu), lerp(1.6, 7.2, smootherstep(fu)), -0.3);
        stage.fx.push({
          key: "flareBurst",
          cw: 220,
          ch: 220,
          draw: (p) => fxBurst(p, fu, "#ff5b3e"),
          x: this.flare.position.x,
          y: this.flare.position.y,
          z: this.flare.position.z,
          w: 1.2,
          h: 1.2,
        });
      }
      placeCharacter(
        stage,
        {
          id: "leo_snow",
          seed: 1,
          outfit: LEONOV,
          x: -0.45 + leoHold.driftX,
          y: 0,
          z: 0.35,
          scale: leoHold.sy,
          dirX: 0.2,
          dirZ: 1,
          expr: flareActive ? "smile_closed" : "shock",
          front: { headTilt: leoHold.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        beat.light,
        t,
        this.fps,
      );
      placeCharacter(
        stage,
        {
          id: "bel_snow",
          seed: 2,
          outfit: BELYAEV,
          x: 0.48 + belHold.driftX,
          y: 0,
          z: 0.25,
          scale: belHold.sy,
          dirX: -0.2,
          dirZ: 1,
          expr: "nervous",
          front: { headTilt: belHold.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        beat.light,
        t,
        this.fps,
      );
      if (t >= 34.0 && t < 38.6) {
        stage.fx.push({
          key: "snowPuff",
          cw: 180,
          ch: 180,
          draw: (p) => fxPuff(p, ((t * 1.4) % 1)),
          x: 0.0,
          y: 1.4,
          z: 0.6,
          w: 0.8,
          h: 0.8,
        });
      }
    } else if (beat.scene === "rescue") {
      const ru = clamp01((t - 52.2) / 5.2);
      this.heli.group.position.set(lerp(5.8, 0.4, smootherstep(ru)), lerp(5.4, 3.25, smootherstep(ru)), lerp(-8.5, -5.2, smootherstep(ru)));
      this.heli.rotor.rotation.y = t * 28;
      placeCharacter(
        stage,
        {
          id: "leo_win",
          seed: 1,
          outfit: LEONOV,
          x: -0.52 + leoHold.driftX,
          y: 0,
          z: 0.25,
          scale: leoHold.sy,
          dirX: 0.15,
          dirZ: 1,
          expr: "smile_closed",
          front: { headTilt: leoHold.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        beat.light,
        t,
        this.fps,
      );
      placeCharacter(
        stage,
        {
          id: "bel_win",
          seed: 2,
          outfit: BELYAEV,
          x: 0.52 + belHold.driftX,
          y: 0,
          z: 0.2,
          scale: belHold.sy,
          dirX: -0.15,
          dirZ: 1,
          expr: "smile_closed",
          front: { headTilt: belHold.headTiltDeg },
        },
        this.tmpPos,
        this.camRight,
        sunDir,
        beat.light,
        t,
        this.fps,
      );
      if (t >= 55.2) { stage.fx.push({ key: "rescueStars",
          cw: 220,
          ch: 220,
          draw: (p) => fxStars(p, ((t - 55.2) % 1.0)),
          x: -0.5,
          y: 1.9,
          z: 0.3,
          w: 0.6,
          h: 0.6,
        });
      }
    }

    this.cast.renderStage(stage, this.tmpPos, false);

    return {
      light: beat.light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: beat.cInf, focus: beat.focus },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new Tp82Scene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.012 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);


