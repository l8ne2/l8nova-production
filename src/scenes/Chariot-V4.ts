// L'arnaque de génie du chariot de supermarché (Sylvan Goldman, 1937) — L8NOVA v4
// 63.64 s = 1910 frames @ 30 FPS — synced verbatim to words.json (speech 0.00 -> 62.94 s + 0.70 s hold).
// V4 UPGRADES:
// 1) Dense real .glb props from public/kits/ (city, urban, cars, furniture, food) loaded via loadToonGlb().
// 2) ZERO giant floating text banners (only authentic awning sign on Humpty Dumpty facade).
// 3) 3 custom hero interactions:
//    - Beat 1 (19.68-26.02 s): Folding-chairs prototype assembling (wheels spin + basket drops cleanly onto chairs).
//    - Beat 2 (30.34-37.40 s): Total flop — woman & man recoil & walk away from the gleaming cart at the entrance.
//    - Beat 3 (40.78-49.28 s): Hired models push rolling carts LOADED with real .glb food while real shoppers copy them.
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { SpringCameraRig, CameraKeyframe, movingHold } from "../core/camera-rig";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, Expr, fxStars, fxBurst, fxRing, fxBulb } from "../core/toon";
import { walkPath, popReact } from "../core/acting";
import { loadToonGlb } from "../core/glb-loader";

const FPS = 30;
const TOTAL_FRAMES = 1910; // 63.64 s

// ---- Cast ----
const GOLDMAN: Outfit = createOutfit({
  jacket: "#3c587a",
  pants: "#273342",
  boots: "#1d1a20",
  hair: "#4d3528",
  skin: "#ffe9d6",
  buttons: "#f5d76e",
});

const WOMAN_SHOPPER: Outfit = createOutfit({
  jacket: "#d94f3d",
  pants: "#2d3b52",
  boots: "#1e1a20",
  hair: "#5e3626",
  skin: "#fff0de",
  buttons: "#f7e188",
});

const MAN_SHOPPER: Outfit = createOutfit({
  jacket: "#488f5c",
  pants: "#252c36",
  boots: "#1c1a20",
  hat: "hair",
  hair: "#322e36",
  skin: "#f2d2ba",
  buttons: "#e8c45a",
  build: "stout",
});

const MODEL_A: Outfit = createOutfit({
  jacket: "#e6a325",
  pants: "#243044",
  boots: "#1b1920",
  hair: "#6e4228",
  skin: "#ffefd9",
  buttons: "#fff6cc",
});

const MODEL_B: Outfit = createOutfit({
  jacket: "#2f78b8",
  pants: "#212834",
  boots: "#1c1a20",
  hat: "hair",
  hair: "#2d2830",
  skin: "#f5d6be",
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

function tileFloorTex(c1 = "#f4efe6", c2 = "#e0d8cc", rx = 8, ry = 8): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
  g.fillStyle = c2; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  g.strokeStyle = "rgba(0,0,0,0.06)"; g.lineWidth = 4;
  g.strokeRect(0, 0, 256, 256);
  return texFrom(c, rx, ry);
}

function roadTex(rx = 8, ry = 2): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 256);
  g.fillStyle = "#3c4554"; g.fillRect(0, 0, 512, 256);
  g.fillStyle = "#f2c138";
  for (let x = 20; x < 512; x += 96) g.fillRect(x, 120, 52, 16);
  g.fillStyle = "#cfd6e0"; g.fillRect(0, 0, 512, 16); g.fillRect(0, 240, 512, 16);
  return texFrom(c, rx, ry);
}

function sidewalkTex(rx = 8, ry = 2): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#d3dae6"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#9da9bd"; g.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  return texFrom(c, rx, ry);
}

function brickTex(base = "#b85c42"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#dfd5c7"; g.fillRect(0, 0, 256, 256);
  g.fillStyle = base;
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      g.fillRect(col * 64 + off + 3, row * 32 + 3, 58, 26);
    }
  }
  return texFrom(c, 3, 2);
}

function woodFloorTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#b58457"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#8a5f39"; g.lineWidth = 4;
  for (let y = 0; y < 256; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
  }
  return texFrom(c, 5, 5);
}

function signTex(text: string, bg = "#254469", fg = "#f9dc7a"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(512, 128);
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, 492, 108);
  g.fillStyle = fg;
  g.font = "bold 44px Arial, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- Reusable Cartoon Wire Shopping Cart (chrome + casters + optional food mount) ----
function buildShoppingCart(doubleBasket = false, accentColor = "#d94f3d"): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  foodMount: THREE.Group;
} {
  const group = new THREE.Group();
  const chrome = new THREE.MeshLambertMaterial({ color: "#e4eaf2" });
  const dark = new THREE.MeshLambertMaterial({ color: "#262c38" });
  const wire = new THREE.MeshBasicMaterial({ color: "#93a3ba", wireframe: true });
  const accent = new THREE.MeshLambertMaterial({ color: accentColor });

  // Lower base frame
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.50), chrome);
  base.position.set(0, 0.16, 0);
  group.add(base);

  // Four caster wheels
  const wheelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14).rotateX(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  for (const [wx, wz] of [[-0.30, 0.22], [0.30, 0.22], [-0.30, -0.22], [0.30, -0.22]]) {
    const w = new THREE.Mesh(wheelGeo, dark);
    w.position.set(wx, 0.08, wz);
    group.add(w);
    wheels.push(w);
  }

  // Uprights + rear push handle
  for (const sz of [-0.23, 0.23]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.86, 8), chrome);
    post.position.set(-0.36, 0.56, sz);
    post.rotation.z = 0.08;
    const front = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), chrome);
    front.position.set(0.32, 0.45, sz);
    group.add(post, front);
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.54, 12).rotateX(Math.PI / 2), accent);
  handle.position.set(-0.40, 0.96, 0);
  group.add(handle);

  // Wire basket(s)
  const addBasket = (y: number, h: number) => {
    const bCore = new THREE.Mesh(new THREE.BoxGeometry(0.72, h, 0.46), new THREE.MeshLambertMaterial({ color: "#dbe5f2", transparent: true, opacity: 0.42 }));
    bCore.position.set(0.02, y, 0);
    const bGrid = new THREE.Mesh(new THREE.BoxGeometry(0.73, h + 0.01, 0.47), wire);
    bGrid.position.set(0.02, y, 0);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.50), accent);
    rim.position.set(0.02, y + h / 2, 0);
    group.add(bCore, bGrid, rim);
  };
  if (doubleBasket) {
    addBasket(0.38, 0.26);
    addBasket(0.74, 0.26);
  } else {
    addBasket(0.66, 0.36);
  }

  const foodMount = new THREE.Group();
  foodMount.position.set(0.02, doubleBasket ? 0.62 : 0.54, 0);
  group.add(foodMount);

  return { group, wheels, foodMount };
}

/** Beat 1 hero prop: 1936 folding-chair prototype with animated basket drop & spinning wheels. */
function buildFoldingChairProto(): {
  group: THREE.Group;
  basket: THREE.Group;
  wheels: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: "#b87a42" });
  const metal = new THREE.MeshLambertMaterial({ color: "#3d495c" });
  const wire = new THREE.MeshBasicMaterial({ color: "#a5b5cc", wireframe: true });

  // Two folding chairs placed face-to-face
  for (const sx of [-0.32, 0.32]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.44), wood);
    seat.position.set(sx, 0.48, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.44), wood);
    back.position.set(sx + (sx < 0 ? -0.19 : 0.19), 0.72, 0);
    // Crossed metal legs
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.50, 0.04), metal);
    legA.position.set(sx, 0.28, 0.18); legA.rotation.z = sx < 0 ? 0.32 : -0.32;
    const legB = legA.clone(); legB.position.z = -0.18;
    group.add(seat, back, legA, legB);
  }

  // Four rough caster wheels underneath
  const wheels: THREE.Mesh[] = [];
  const wGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14).rotateX(Math.PI / 2);
  for (const [wx, wz] of [[-0.44, 0.20], [0.44, 0.20], [-0.44, -0.20], [0.44, -0.20]]) {
    const w = new THREE.Mesh(wGeo, new THREE.MeshLambertMaterial({ color: "#1c2029" }));
    w.position.set(wx, 0.09, wz);
    group.add(w);
    wheels.push(w);
  }

  // Detachable wire basket that drops cleanly onto the seats in Beat 1!
  const basket = new THREE.Group();
  const bShell = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.30, 0.44),
    new THREE.MeshLambertMaterial({ color: "#d5e0ed", transparent: true, opacity: 0.48 }),
  );
  const bWire = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.32, 0.46), wire);
  const bRim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.48), new THREE.MeshLambertMaterial({ color: "#d94f3d" }));
  bRim.position.y = 0.16;
  basket.add(bShell, bWire, bRim);
  basket.position.set(0, 0.68, 0);
  group.add(basket);

  return { group, basket, wheels };
}

/** Safe async helper that populates a parent Group with a real .glb model (never crashes). */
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
        if (largest > maxDim) {
          m.scale.multiplyScalar(maxDim / largest);
        }
      }
      parent.add(m);
    })
    .catch(() => { /* silent fallback */ });
}

// ---- 22 Camera Keyframes synced verbatim to words.json (63.64 s) ----
const CAM_KEYS: CameraKeyframe[] = [
  // 01: 0.00s Hook! Bright supermarket aisle — model pushing full cart ("Pourquoi un épicier a-t-il payé des acteurs")
  { t: 0.0, pos: [-0.45, 1.55, 4.45], look: [0.05, 1.10, 0.0], fov: 44, halflife: 0.25 },
  // 02: 3.90s Push-in on shoppers carrying heavy hand baskets ("sans eux, tu porterais encore tes courses")
  { t: 3.9, pos: [0.55, 1.48, 3.65], look: [0.15, 1.05, 0.0], fov: 40, halflife: 0.26 },
  // 03: 6.94s Storefront WS 1936 Humpty Dumpty ("En 1936, Sylvan Goldman...")
  { t: 6.94, pos: [0.0, 1.85, 6.6], look: [0.0, 1.35, -1.5], fov: 46, halflife: 0.26 },
  // 04: 9.64s MS Goldman outside store ("magasins Humpty Dumpty à Oklahoma City")
  { t: 9.64, pos: [-0.55, 1.52, 4.4], look: [-0.25, 1.18, -0.5], fov: 42, halflife: 0.28 },
  // 05: 12.22s Inside aisle WS ("Son pire ennemi... c'est la gravité")
  { t: 12.22, pos: [0.0, 1.62, 5.1], look: [0.0, 1.15, -0.8], fov: 45, halflife: 0.25 },
  // 06: 15.52s MS heavy basket struggle ("Dès qu'un panier pèse trop lourd...")
  { t: 15.52, pos: [-0.35, 1.38, 3.55], look: [-0.15, 0.98, 0.0], fov: 40, halflife: 0.26 },
  // 07: 19.68s Workshop 1936 WS — BEAT 1 ("Alors Goldman bricole une drôle de machine")
  { t: 19.68, pos: [0.25, 1.62, 4.85], look: [0.0, 0.95, 0.0], fov: 44, halflife: 0.25 },
  // 08: 22.00s CU folding chairs + wheels + dropping basket ("deux chaises pliantes... et un panier")
  { t: 22.0, pos: [0.95, 1.25, 2.75], look: [0.0, 0.68, 0.0], fov: 38, halflife: 0.26 },
  // 09: 26.02s Storefront 1937 WS ("Le 4 juin 1937, il les sort fièrement")
  { t: 26.02, pos: [0.1, 1.72, 5.95], look: [0.0, 1.15, -0.8], fov: 46, halflife: 0.26 },
  // 10: 30.34s Entrance MS — BEAT 2 FLOP ("et c'est le bide total. Personne n'y touche")
  { t: 30.34, pos: [-0.25, 1.52, 4.65], look: [0.0, 1.05, 0.0], fov: 44, halflife: 0.25 },
  // 11: 33.12s MS woman recoils ("Les femmes trouvent que ça ressemble à une poussette")
  { t: 33.12, pos: [-0.85, 1.48, 3.65], look: [-0.65, 1.08, 0.15], fov: 40, halflife: 0.26 },
  // 12: 35.40s MS man refuses ("Les hommes, ils ont peur de passer pour des faibles")
  { t: 35.4, pos: [0.85, 1.48, 3.65], look: [0.65, 1.08, 0.15], fov: 40, halflife: 0.26 },
  // 13: 37.86s MS Goldman lightbulb moment ("La plupart auraient tout rangé. Pas Goldman.")
  { t: 37.86, pos: [0.0, 1.48, 3.85], look: [0.0, 1.18, 0.0], fov: 40, halflife: 0.24 },
  // 14: 40.78s Aisle WS — BEAT 3 ACTORS ("Il embauche des mannequins...")
  { t: 40.78, pos: [0.0, 1.62, 5.35], look: [0.0, 1.12, 0.0], fov: 46, halflife: 0.25 },
  // 15: 43.38s Tracking MS models pushing filled .glb food carts ("défiler dans les allées")
  { t: 43.38, pos: [-0.55, 1.42, 3.75], look: [-0.15, 0.96, 0.0], fov: 42, halflife: 0.26 },
  // 16: 46.38s MS real shoppers watching & copying ("Les vrais clients observent... puis copient")
  { t: 46.38, pos: [0.65, 1.52, 4.15], look: [0.15, 1.08, 0.0], fov: 43, halflife: 0.26 },
  // 17: 49.82s Wide aisle snowball effect ("L'effet boule de neige est instantané")
  { t: 49.82, pos: [-0.25, 1.85, 5.85], look: [0.0, 1.05, -0.5], fov: 48, halflife: 0.25 },
  // 18: 51.90s Storefront crowded exterior ("Certains magasins attendront 7 ans")
  { t: 51.9, pos: [0.45, 1.75, 6.2], look: [0.0, 1.25, -1.0], fov: 46, halflife: 0.26 },
  // 19: 54.62s Modern hypermarket wide ("Aujourd'hui, rien qu'aux États-Unis")
  { t: 54.62, pos: [0.0, 2.05, 6.6], look: [0.0, 0.95, -0.8], fov: 48, halflife: 0.25 },
  // 20: 56.84s Low dynamic tracking fleet of carts ("20 à 25 millions de chariots")
  { t: 56.84, pos: [-1.45, 1.15, 4.15], look: [0.25, 0.72, -0.3], fov: 44, halflife: 0.26 },
  // 21: 59.88s Closing hero Goldman + cart ("Tout ça grâce à un mensonge marketing")
  { t: 59.88, pos: [0.0, 1.48, 3.85], look: [0.0, 1.05, 0.0], fov: 41, halflife: 0.28 },
];

class ShoppingCartV4Scene implements L8novaScene {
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
  private aisleSet!: THREE.Group;
  private workshopSet!: THREE.Group;
  private modernSet!: THREE.Group;

  private proto!: ReturnType<typeof buildFoldingChairProto>;
  private flopCart!: ReturnType<typeof buildShoppingCart>;
  private actorCartA!: ReturnType<typeof buildShoppingCart>;
  private actorCartB!: ReturnType<typeof buildShoppingCart>;
  private fleetCarts: ReturnType<typeof buildShoppingCart>[] = [];

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.sun = new THREE.DirectionalLight("#fff6e8", 3.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight("#eef6ff", "#78859b", 1.2);
    scene.add(this.hemi);
    this.roomFill = new THREE.PointLight("#fff3dc", 2.4, 22, 1.1);
    this.roomFill.position.set(0, 3.2, 2.5);
    scene.add(this.roomFill);

    this.cast = new CastRenderer(scene);

    // ==================== SET 1: 1937 STOREFRONT & CITY STREET (city + urban + cars .glb) ====================
    this.streetSet = new THREE.Group();
    const road = new THREE.Mesh(new THREE.PlaneGeometry(30, 8), new THREE.MeshLambertMaterial({ map: roadTex(8, 2) }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0, 2.8);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(30, 9), new THREE.MeshLambertMaterial({ map: sidewalkTex(8, 2) }));
    walk.rotation.x = -Math.PI / 2; walk.position.set(0, 0.02, -3.6);

    // Humpty Dumpty brick storefront facade
    const facade = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 2.2), new THREE.MeshLambertMaterial({ map: brickTex("#b85c42") }));
    facade.position.set(0, 2.2, -4.4);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.92, 0.22), new THREE.MeshLambertMaterial({ map: signTex("HUMPTY DUMPTY") }));
    signBoard.position.set(0, 3.92, -3.22);
    const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.2), new THREE.MeshLambertMaterial({ color: "#8bd0f5" }));
    doorGlass.position.set(0, 1.1, -3.28);
    const winL = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshLambertMaterial({ color: "#a5dcf7" }));
    winL.position.set(-2.2, 1.5, -3.28);
    const winR = winL.clone(); winR.position.x = 2.2;
    this.streetSet.add(road, walk, facade, signBoard, doorGlass, winL, winR);

    // Untouched hero cart outside entrance for Beat 2
    this.flopCart = buildShoppingCart(true, "#d94f3d");
    this.flopCart.group.position.set(0.0, 0, -0.35);
    this.streetSet.add(this.flopCart.group);

    // Dense real .glb city/urban/car props!
    addGlb(this.streetSet, "/kits/urban/detail-awning-wide.glb", 0.75, [0.0, 2.25, -2.95], 0, 3.8);
    addGlb(this.streetSet, "/kits/city/building-a.glb", 5.8, [-6.8, 0, -5.2]);
    addGlb(this.streetSet, "/kits/city/building-b.glb", 6.2, [6.8, 0, -5.2]);
    addGlb(this.streetSet, "/kits/city/building-c.glb", 5.2, [-10.5, 0, -7.5]);
    addGlb(this.streetSet, "/kits/city/light-curved.glb", 3.6, [-3.4, 0, -1.2], Math.PI * 0.5);
    addGlb(this.streetSet, "/kits/city/light-curved.glb", 3.6, [3.4, 0, -1.2], -Math.PI * 0.5);
    addGlb(this.streetSet, "/kits/city/tree_large.glb", 4.1, [-4.9, 0, -2.2]);
    addGlb(this.streetSet, "/kits/city/tree_small.glb", 2.9, [4.8, 0, -2.1]);
    addGlb(this.streetSet, "/kits/urban/detail-bench.glb", 0.65, [-2.55, 0, -2.1]);
    addGlb(this.streetSet, "/kits/urban/tree-shrub.glb", 0.75, [2.55, 0, -2.35]);
    addGlb(this.streetSet, "/kits/cars/sedan.glb", 1.48, [3.9, 0, 2.8], Math.PI * 0.5);
    scene.add(this.streetSet);

    // ==================== SET 2: SUPERMARKET AISLE (furniture + food .glb DENSE!) ====================
    this.aisleSet = new THREE.Group();
    const aFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshLambertMaterial({ map: tileFloorTex("#f5f0e6", "#e0d6c8", 10, 10) }));
    aFloor.rotation.x = -Math.PI / 2;
    const aBack = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 0.3), new THREE.MeshLambertMaterial({ color: "#e6edf5" }));
    aBack.position.set(0, 2.6, -4.6);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(16, 0.38, 0.34), new THREE.MeshLambertMaterial({ color: "#2c5482" }));
    stripe.position.set(0, 3.6, -4.58);
    this.aisleSet.add(aFloor, aBack, stripe);

    // Real .glb grocery shelving lined along back & sides
    for (const sx of [-3.4, -1.7, 0.0, 1.7, 3.4]) {
      addGlb(this.aisleSet, "/kits/furniture/bookcaseOpen.glb", 2.35, [sx, 0, -3.15], 0);
    }
    // Load shelves with a colorful burst of real .glb food items!
    const shelfFoods = [
      "/kits/food/apple.glb", "/kits/food/can.glb", "/kits/food/bottle-ketchup.glb",
      "/kits/food/bottle-oil.glb", "/kits/food/cabbage.glb", "/kits/food/cheese-cut.glb",
      "/kits/food/cake.glb", "/kits/food/can-small.glb", "/kits/food/banana.glb",
    ];
    for (let i = 0; i < 18; i++) {
      const fx = -3.6 + (i % 9) * 0.9;
      const fy = i < 9 ? 0.92 : 1.56;
      addGlb(this.aisleSet, shelfFoods[i % shelfFoods.length], 0.28, [fx, fy, -2.95], (i * 0.6) % Math.PI, 0.28);
    }

    // Two rolling hero carts stocked with real .glb food (strictly clamped to 0.24 m so zero overflow!)
    this.actorCartA = buildShoppingCart(true, "#e6a325");
    this.actorCartB = buildShoppingCart(true, "#2f78b8");
    const cartLoad = ["/kits/food/apple.glb", "/kits/food/can.glb", "/kits/food/bottle-ketchup.glb", "/kits/food/cabbage.glb", "/kits/food/cheese-cut.glb", "/kits/food/can-small.glb"];
    cartLoad.forEach((url, idx) => {
      addGlb(this.actorCartA.foodMount, url, 0.22, [-0.18 + (idx % 3) * 0.18, 0.0, -0.08 + Math.floor(idx / 3) * 0.16], 0, 0.24);
      addGlb(this.actorCartB.foodMount, url, 0.22, [-0.18 + (idx % 3) * 0.18, 0.0, -0.08 + Math.floor(idx / 3) * 0.16], 0, 0.24);
    });
    this.aisleSet.add(this.actorCartA.group, this.actorCartB.group);
    scene.add(this.aisleSet);

    // ==================== SET 3: 1936 WORKSHOP (folding chairs prototype — BEAT 1) ====================
    this.workshopSet = new THREE.Group();
    const wFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshLambertMaterial({ map: woodFloorTex() }));
    wFloor.rotation.x = -Math.PI / 2;
    const wBack = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 0.3), new THREE.MeshLambertMaterial({ color: "#ebd8ba" }));
    wBack.position.set(0, 2.6, -3.4);
    this.workshopSet.add(wFloor, wBack);

    addGlb(this.workshopSet, "/kits/furniture/desk.glb", 0.85, [-2.2, 0, -2.0], 0.25);
    addGlb(this.workshopSet, "/kits/furniture/chair.glb", 0.92, [2.1, 0, -1.9], -0.4);
    addGlb(this.workshopSet, "/kits/food/apple.glb", 0.28, [-2.1, 0.85, -2.0], 0, 0.28);

    this.proto = buildFoldingChairProto();
    this.workshopSet.add(this.proto.group);
    scene.add(this.workshopSet);

    // ==================== SET 4: MODERN HYPERMARKET FLEET (20-25M carts) ====================
    this.modernSet = new THREE.Group();
    const mFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshLambertMaterial({ map: tileFloorTex("#f2f6fb", "#dce5f0", 12, 12) }));
    mFloor.rotation.x = -Math.PI / 2;
    const mBack = new THREE.Mesh(new THREE.BoxGeometry(20, 5.5, 0.3), new THREE.MeshLambertMaterial({ color: "#dce7f5" }));
    mBack.position.set(0, 2.75, -5.2);
    this.modernSet.add(mFloor, mBack);
    for (const sx of [-4.2, -2.1, 0.0, 2.1, 4.2]) {
      addGlb(this.modernSet, "/kits/furniture/bookcaseOpenLow.glb", 1.55, [sx, 0, -4.1], 0);
    }
    const colors = ["#d94f3d", "#2f78b8", "#e6a325", "#488f5c", "#8c52b8", "#d94f3d"];
    for (let i = 0; i < 6; i++) {
      const c = buildShoppingCart(false, colors[i]);
      const row = Math.floor(i / 3);
      const col = i % 3;
      c.group.position.set(-2.0 + col * 1.9, 0, -1.2 + row * 1.65);
      addGlb(c.foodMount, shelfFoods[i % shelfFoods.length], 0.26, [0, 0, 0], 0, 0.28);
      this.modernSet.add(c.group);
      this.fleetCarts.push(c);
    }
    scene.add(this.modernSet);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const inStreet = (t >= 6.94 && t < 12.22) || (t >= 26.02 && t < 40.78) || (t >= 51.9 && t < 54.62);
    const inWorkshop = t >= 19.68 && t < 26.02;
    const inModern = t >= 54.62 && t < 59.88;
    const inAisle = !inStreet && !inWorkshop && !inModern;

    this.streetSet.visible = inStreet;
    this.workshopSet.visible = inWorkshop;
    this.modernSet.visible = inModern;
    this.aisleSet.visible = inAisle;

    const light: LightKey = inStreet ? (t >= 26.02 && t < 37.86 ? "golden" : "day") : "indoor";
    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    if (inStreet) {
      scene.background = new THREE.Color(light === "golden" ? "#f2cf9e" : "#bfe4fa");
      this.hemi.intensity = 1.25;
      this.roomFill.intensity = 1.4;
    } else {
      scene.background = new THREE.Color(inWorkshop ? "#e8d7be" : "#e9eff7");
      this.hemi.intensity = 1.28;
      this.roomFill.intensity = 2.4;
    }

    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);
    const h3 = movingHold(t, 3);

    // ---- BEAT 1: Workshop prototype assembly ----
    if (inWorkshop) {
      const dropProgress = Math.min(1, Math.max(0, (t - 22.8) / 0.8));
      const easeOut = 1 - Math.pow(1 - dropProgress, 3);
      this.proto.basket.position.y = 1.12 - easeOut * 0.44; // drops cleanly onto chairs at y=0.68
      this.proto.wheels.forEach((w) => { w.rotation.z = -t * 3.5; });

      const bounce = popReact(t, 23.6, 0.35, 1.16);
      placeCharacter(stage, {
        id: "gold_ws", seed: 1, outfit: GOLDMAN, x: -1.15 + h1.driftX, y: 0, z: 0.25,
        scale: h1.sy * bounce.sy, dirX: 0.35, dirZ: 1, expr: t >= 23.5 ? "grin" : "smile",
        front: { mode: "stand", wave: 0.75 + 0.25 * Math.sin(t * 4), headTilt: h1.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      if (t >= 23.55 && t < 24.4) {
        stage.fx.push({ key: "protoBurst", cw: 220, ch: 220, draw: (p) => fxBurst(p, (t - 23.55) % 0.8, "#ffe36e", 9, 18, 82), x: 0.0, y: 0.9, z: 0.1, w: 0.9, h: 0.9 });
      }
    }

    // ---- BEAT 2: Storefront + total flop refusal ----
    else if (inStreet) {
      if (t >= 26.02 && t < 37.86) {
        this.flopCart.group.position.set(0.0, 0, -0.35);
        // Woman walks up, recoils ("stroller!"), walks left
        const wWalk = walkPath(t, 30.2, 32.0, -1.55, 0.3, -0.78, 0.15);
        const wRecoil = popReact(t, 33.2, 0.35, 1.15);
        placeCharacter(stage, {
          id: "w_flop", seed: 2, outfit: WOMAN_SHOPPER, x: t >= 34.0 ? -0.95 - (t - 34.0) * 0.25 : wWalk.x,
          y: 0, z: wWalk.z, scale: wRecoil.sy, dirX: t >= 34.0 ? -0.6 : 0.3, dirZ: 1,
          expr: t >= 30.5 ? "shock" : "neutral",
          front: { mode: wWalk.moving || t >= 34.0 ? "stroll" : "stand", phase: wWalk.phase, wave: 0.85 },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);

        // Man refuses ("weak!") and turns away right
        const mRecoil = popReact(t, 35.5, 0.35, 1.15);
        placeCharacter(stage, {
          id: "m_flop", seed: 3, outfit: MAN_SHOPPER, x: t >= 36.2 ? 0.92 + (t - 36.2) * 0.25 : 0.88,
          y: 0, z: 0.15, scale: mRecoil.sy, dirX: t >= 36.2 ? 0.6 : -0.3, dirZ: 1,
          expr: t >= 30.8 ? "stern" : "neutral",
          front: { mode: t >= 36.2 ? "stroll" : "stand", phase: t * 3, wave: 0.6 },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      } else {
        // Goldman proudly outside Humpty Dumpty (1936 intro / 1937 lightbulb / 7-yr demand)
        placeCharacter(stage, {
          id: "gold_st", seed: 1, outfit: GOLDMAN, x: -0.75 + h1.driftX, y: 0, z: 0.25,
          scale: h1.sy, dirX: 0.25, dirZ: 1, expr: t >= 37.86 ? "grin" : "smile",
          front: { mode: "stand", wave: 0.7, headTilt: h1.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
        if (t >= 37.86 && t < 40.78) {
          stage.fx.push({ key: "ideaBulb", cw: 200, ch: 200, draw: (p) => fxBulb(p, (t - 37.86) % 1.0), x: -0.75, y: 1.98, z: 0.28, w: 0.6, h: 0.6 });
        }
      }
    }

    // ---- BEAT 3: Hired models pushing FULL .glb food carts + shoppers copying! ----
    else if (inAisle) {
      // Smooth continuous roll for hook (0..6.94) & Beat 3 (40.78..51.9)
      const pA = (((t * 0.34) + 1.95) % 3.4) - 1.55;
      const pB = (((t * 0.34) + 0.35) % 3.4) - 1.55;
      this.actorCartA.group.position.set(pA, 0, -0.35);
      this.actorCartB.group.position.set(pB, 0, 0.75);
      this.actorCartA.wheels.forEach((w) => { w.rotation.z = -t * 5.0; });
      this.actorCartB.wheels.forEach((w) => { w.rotation.z = -t * 5.0; });

      // Models positioned cleanly right behind their cart push-handles (offset x = -0.58)
      placeCharacter(stage, {
        id: "mod_a", seed: 4, outfit: MODEL_A, x: pA - 0.58, y: 0, z: -0.35,
        scale: h1.sy, dirX: 0.85, dirZ: 0.3, expr: "grin",
        front: { mode: "stroll", phase: t * 5.2, wave: 0.3 },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);

      if (t >= 40.78 || t < 3.9) {
        placeCharacter(stage, {
          id: "mod_b", seed: 5, outfit: MODEL_B, x: pB - 0.58, y: 0, z: 0.75,
          scale: h2.sy, dirX: 0.85, dirZ: 0.3, expr: "smile",
          front: { mode: "stroll", phase: t * 5.2 + 1.2, wave: 0.35 },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      }

      // Real shopper watching & copying from the back row
      if (t >= 46.38 || (t >= 3.9 && t < 6.94) || (t >= 12.22 && t < 19.68)) {
        placeCharacter(stage, {
          id: "shop_watch", seed: 2, outfit: WOMAN_SHOPPER, x: 0.78 + h3.driftX, y: 0, z: -1.45,
          scale: h3.sy, dirX: -0.35, dirZ: 1, expr: t >= 46.38 ? "relief_open" : "nervous",
          front: { mode: "stand", headTilt: h3.headTiltDeg, wave: t >= 46.38 ? 0.65 : 0.1 },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      }

      if (t >= 49.82 && t < 51.9) {
        stage.fx.push({ key: "snowStars", cw: 220, ch: 220, draw: (p) => fxStars(p, (t - 49.82) % 1.0), x: 0.0, y: 1.95, z: -0.5, w: 0.7, h: 0.7 });
      }
      if (t >= 59.88) {
        placeCharacter(stage, {
          id: "gold_end", seed: 1, outfit: GOLDMAN, x: -0.05 + h1.driftX, y: 0, z: 0.35,
          scale: h1.sy, dirX: 0.15, dirZ: 1, expr: "grin",
          front: { mode: "stand", wave: 0.85, headTilt: h1.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
        stage.fx.push({ key: "endRing", cw: 200, ch: 200, draw: (p) => fxRing(p, (t - 59.88) % 1.0), x: -0.05, y: 1.25, z: 0.35, w: 0.85, h: 0.85 });
      }
    }

    // ---- Modern Hypermarket Fleet (20-25M carts rolling smoothly) ----
    else if (inModern) {
      this.fleetCarts.forEach((c, idx) => {
        const speed = idx % 2 === 0 ? 0.35 : -0.35;
        const baseZ = idx < 3 ? -1.2 : 0.55;
        c.group.position.x = (((c.group.position.x + speed * 0.03 + 3.2) % 6.4) - 3.2);
        c.group.position.z = baseZ;
        c.wheels.forEach((w) => { w.rotation.z = -t * 4.5 * Math.sign(speed); });
      });
      placeCharacter(stage, {
        id: "mod_hero", seed: 1, outfit: MODEL_A, x: 0.0 + h1.driftX, y: 0, z: 1.55,
        scale: h1.sy, dirX: 0.25, dirZ: 1, expr: "grin",
        front: { mode: "stand", wave: 0.8, headTilt: h1.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: 3.0, focus: [0.0, 1.1, 0.0] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new ShoppingCartV4Scene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);