// Pourquoi les rails de train parfaits se tordent — L8NOVA v1 (41.24 s = 1237 frames @ 30 FPS)
// FIRST showcase scene using ALL new v6 + v7 upgrades:
//  - worldInk: false (clean semi-realistic 3D canyon railway with ZERO black outlines on the 3D world!)
//  - MovimentoCameraRig v3 (Trilha + pico / picoSuave / freioLongo + exponential logZoom, zero stop-go!)
//  - Ricks Clips character style: headRatio 0.79 (1.27:1 oval), glasses, deadpan / skeptical / worried / smug, bounceReact!
// Synced verbatim to words.json (150 words, 41.24 s).
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { movingHold } from "../core/camera-rig";
import { MovimentoCameraRig, Trilha, pico, picoSuave, freioLongo } from "../core/smooth-camera";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, fxBurst, fxBulb, fxRing, fxStars } from "../core/toon";
import { bounceReact } from "../core/acting";

const FPS = 30;
const TOTAL_FRAMES = 1237; // 41.24 s

// ---- Cast (Ricks Clips wide oval headRatio: 0.79 + glasses!) ----
const ENGINEER: Outfit = createOutfit({
  jacket: "#2c5f7d",
  pants: "#262833",
  boots: "#19171e",
  hair: "#4f3a2e",
  skin: "#fff2e4",
  buttons: "#d9e6f0",
  glasses: true,
  headRatio: 0.79,
});

const WORKER: Outfit = createOutfit({
  jacket: "#c97b24",
  pants: "#2e3545",
  boots: "#18171c",
  hat: "cap",
  cap: "#e6b82e",
  skin: "#f6d8bf",
  buttons: "#ffe394",
  headRatio: 0.79,
  build: "stout",
});

// ---- Procedural PBR-feel CanvasTextures (no thick outlines!) ----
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

function gravelTex(rx = 10, ry = 3): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#8d847c";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const r = 2 + (i % 5);
    g.fillStyle = i % 3 === 0 ? "#a9a097" : i % 3 === 1 ? "#6f6761" : "#c0b8af";
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return texFrom(c, rx, ry);
}

function canyonTex(rx = 3, ry = 1): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#d99266");
  grad.addColorStop(0.45, "#c47147");
  grad.addColorStop(1.0, "#9b5132");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    g.fillStyle = i % 2 === 0 ? "rgba(255,210,175,0.14)" : "rgba(110,50,25,0.16)";
    g.fillRect((i * 47) % 256, (i * 83) % 256, 42, 8);
  }
  return texFrom(c, rx, ry);
}

function desertGroundTex(rx = 12, ry = 8): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#c99f72";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    g.fillStyle = i % 2 === 0 ? "rgba(180,130,85,0.4)" : "rgba(220,185,140,0.4)";
    g.fillRect((i * 59) % 256, (i * 97) % 256, 18, 6);
  }
  return texFrom(c, rx, ry);
}

function heatGlowTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, "rgba(255, 195, 70, 0.85)");
  grad.addColorStop(0.5, "rgba(255, 90, 25, 0.42)");
  grad.addColorStop(1, "rgba(255, 40, 0, 0.0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return texFrom(c, 1, 1);
}

// ---- Continuous Overlapping Camera (MovimentoCameraRig v3 — Trilha + logZoom!) ----
const camRig = new MovimentoCameraRig(
  {
    baseFov: 48,
    posX: new Trilha(-1.4, 0.02)
      .add(0.0, 3.2, 1.4, picoSuave)
      .add(2.6, 3.4, 0.2, pico)
      .add(6.6, 3.6, -0.7, picoSuave)
      .add(13.8, 3.0, 0.7, pico)
      .add(18.6, 3.2, -0.3, pico)
      .add(23.6, 3.6, 0.8, picoSuave)
      .add(27.9, 3.5, -0.9, pico)
      .add(33.6, 3.8, 0.6, picoSuave),
    posY: new Trilha(2.15, 0.0)
      .add(2.6, 2.8, -0.45, picoSuave)
      .add(7.0, 3.0, 0.65, picoSuave)
      .add(18.8, 2.8, 0.85, pico)
      .add(23.8, 2.8, -0.65, picoSuave)
      .add(28.0, 2.8, 0.45, picoSuave)
      .add(34.0, 3.2, 0.25, picoSuave),
    posZ: new Trilha(10.6, -0.02)
      .add(2.4, 2.8, -1.6, pico)
      .add(6.6, 3.2, 2.0, picoSuave)
      .add(13.8, 2.6, -1.5, pico)
      .add(18.8, 2.8, 2.2, picoSuave)
      .add(23.8, 2.6, -1.0, picoSuave)
      .add(28.0, 3.0, 1.2, picoSuave)
      .add(34.0, 3.4, -0.5, picoSuave),
    lookX: new Trilha(0.0, 0.0)
      .addArrive(3.5, 2.0, 0.0, freioLongo)
      .add(18.8, 2.4, 0.1, picoSuave)
      .add(28.0, 2.4, -0.15, picoSuave)
      .add(34.0, 2.6, 0.05, picoSuave),
    lookY: new Trilha(1.05, 0.0)
      .add(2.6, 2.4, -0.25, picoSuave)
      .add(7.0, 2.6, 0.25, picoSuave)
      .add(19.0, 2.4, 0.1, picoSuave),
    lookZ: new Trilha(0.0, 0.0),
    logZoom: new Trilha(0.0, 0.006)
      .addArrive(5.2, 2.2, 0.12, picoSuave)
      .add(7.0, 2.6, -0.12, picoSuave)
      .addArrive(15.3, 2.0, 0.14, pico)
      .add(19.0, 2.4, -0.14, picoSuave)
      .addArrive(22.2, 1.8, 0.10, pico)
      .add(28.0, 2.4, -0.08, picoSuave)
      .addArrive(33.4, 2.0, 0.12, pico)
      .add(35.0, 3.0, -0.10, picoSuave),
    bankDeg: new Trilha(-0.5, 0.0)
      .add(2.5, 2.4, 1.2, picoSuave)
      .add(14.0, 2.2, -1.4, picoSuave)
      .add(19.2, 2.0, 1.8, pico)
      .add(24.0, 2.4, -1.4, picoSuave)
      .add(33.8, 2.8, 0.5, picoSuave),
  },
  FPS,
);

class RailsV1Scene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = FPS;
  readonly totalFrames = TOTAL_FRAMES;

  private sky!: ReturnType<typeof createSkyDome>;
  private sunDisc!: THREE.Mesh;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private cast!: CastRenderer;
  private camRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private sleepers: THREE.Mesh[] = [];
  private sleeperMatWood!: THREE.MeshStandardMaterial;
  private sleeperMatConcrete!: THREE.MeshStandardMaterial;

  // Segmented steel rails (left rail = negative Z, right rail = positive Z) so they can expand & buckle!
  private readonly SEGS = 28;
  private railsFront: THREE.Mesh[] = [];
  private railsBack: THREE.Mesh[] = [];
  private railMat!: THREE.MeshStandardMaterial;

  private arrowsGroup!: THREE.Group;
  private arrowLeft!: THREE.Mesh;
  private arrowRight!: THREE.Mesh;
  private clampGroup!: THREE.Group;
  private heatSprites: Array<{ sp: THREE.Sprite; seed: number }> = [];
  private wheelset!: THREE.Group;
  private tgvNose!: THREE.Group;

  init(scene: THREE.Scene) {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");

    this.sun = new THREE.DirectionalLight("#fff5e0", 3.1);
    this.sun.position.set(10, 15, 9);
    this.sun.castShadow = true;
    scene.add(this.sun);

    this.hemi = new THREE.HemisphereLight("#b8dbff", "#946f53", 1.25);
    scene.add(this.hemi);

    this.cast = new CastRenderer(scene);

    // ---- Semi-Realistic Desert / Canyon Ground (NO black outlines!) ----
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 60),
      new THREE.MeshStandardMaterial({ map: desertGroundTex(16, 12), roughness: 0.92 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    // Gravel ballast bed
    const ballast = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.24, 3.2),
      new THREE.MeshStandardMaterial({ map: gravelTex(28, 3), roughness: 0.96 }),
    );
    ballast.position.set(0, 0.08, 0);
    ballast.receiveShadow = true;
    scene.add(ballast);

    // Distant sculpted terracotta desert hills (leave plenty of bright open sky!)
    const cMat = new THREE.MeshStandardMaterial({ map: canyonTex(2, 1), roughness: 0.94 });
    const hills: Array<[number, number, number, number, number]> = [
      [-12.5, -0.4, -18.5, 7.5, 3.2],
      [-3.5, -0.6, -21.0, 8.8, 3.8],
      [7.2, -0.5, -19.5, 8.2, 3.5],
      [15.0, -0.3, -17.5, 6.8, 2.8],
      [-7.8, -0.2, -13.5, 4.2, 1.9],
      [9.4, -0.2, -14.0, 4.8, 2.1],
    ];
    for (const [hx, hy, hz, rx, ry] of hills) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), cMat);
      m.scale.set(rx, ry, rx * 0.65);
      m.position.set(hx, hy + ry * 0.32, hz);
      scene.add(m);
    }

    // ---- Sleepers (wood -> concrete for modern TGV beat!) ----
    this.sleeperMatWood = new THREE.MeshStandardMaterial({ color: "#6b4b31", roughness: 0.9 });
    this.sleeperMatConcrete = new THREE.MeshStandardMaterial({ color: "#c5c8cc", roughness: 0.85 });
    for (let i = -14; i <= 14; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 2.15), this.sleeperMatWood);
      s.position.set(i * 0.88, 0.22, 0);
      s.castShadow = true;
      s.receiveShadow = true;
      scene.add(s);
      this.sleepers.push(s);
    }

    // ---- Segmented Brushed Steel Rails ----
    this.railMat = new THREE.MeshStandardMaterial({
      color: "#c8d0d8",
      metalness: 0.72,
      roughness: 0.28,
      emissive: new THREE.Color("#000000"),
    });
    const segLen = 22.0 / this.SEGS;
    for (let i = 0; i < this.SEGS; i++) {
      const rf = new THREE.Mesh(new THREE.BoxGeometry(segLen * 1.03, 0.16, 0.13), this.railMat);
      const rb = new THREE.Mesh(new THREE.BoxGeometry(segLen * 1.03, 0.16, 0.13), this.railMat);
      rf.castShadow = true;
      rb.castShadow = true;
      scene.add(rf, rb);
      this.railsFront.push(rf);
      this.railsBack.push(rb);
    }

    // ---- Red Compression Force Arrows (beat 4) ----
    this.arrowsGroup = new THREE.Group();
    const arrowMat = new THREE.MeshBasicMaterial({ color: "#ff3528" });
    this.arrowLeft = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 8), arrowMat);
    this.arrowLeft.rotation.z = -Math.PI / 2;
    this.arrowRight = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 8), arrowMat);
    this.arrowRight.rotation.z = Math.PI / 2;
    this.arrowsGroup.add(this.arrowLeft, this.arrowRight);
    this.arrowsGroup.visible = false;
    scene.add(this.arrowsGroup);

    // ---- Hydraulic Tension Clamps (beat 8 payoff) ----
    this.clampGroup = new THREE.Group();
    const clampMat = new THREE.MeshStandardMaterial({ color: "#2d9cdb", metalness: 0.45, roughness: 0.35 });
    const boltMat = new THREE.MeshStandardMaterial({ color: "#f2c94c", metalness: 0.8, roughness: 0.2 });
    for (const cx of [-2.8, 2.8]) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 1.95), clampMat);
      body.position.set(cx, 0.38, 0);
      this.clampGroup.add(body);
      for (const bz of [-0.62, 0.62]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 6), boltMat);
        bolt.position.set(cx, 0.62, bz);
        this.clampGroup.add(bolt);
      }
    }
    this.clampGroup.visible = false;
    scene.add(this.clampGroup);

    // ---- Heat Shimmer Sprites ----
    const hTex = heatGlowTex();
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: hTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0,
        }),
      );
      sp.position.set(-4.5 + i * 1.0, 0.65, 0);
      sp.scale.set(1.3, 1.3, 1);
      scene.add(sp);
      this.heatSprites.push({ sp, seed: i * 0.21 });
    }

    // ---- Rolling Old Wheelset (beat 6: clic-clac) ----
    this.wheelset = new THREE.Group();
    const wheelMat = new THREE.MeshStandardMaterial({ color: "#3d424a", metalness: 0.6, roughness: 0.4 });
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.55, 10), wheelMat);
    axle.rotation.x = Math.PI / 2;
    this.wheelset.add(axle);
    for (const wz of [-0.66, 0.66]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 18), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.z = wz;
      this.wheelset.add(w);
    }
    this.wheelset.position.set(-6, 0.72, 0);
    this.wheelset.visible = false;
    scene.add(this.wheelset);

    // ---- Sleek Modern TGV Nose (beat 7: continuous welded rail) ----
    this.tgvNose = new THREE.Group();
    const tgvBodyMat = new THREE.MeshStandardMaterial({ color: "#eef2f6", metalness: 0.35, roughness: 0.22 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: "#2d6cdf", roughness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#1c2b3a", metalness: 0.85, roughness: 0.1 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.55, 1.65), tgvBodyMat);
    body.position.set(-2.2, 1.25, 0);
    this.tgvNose.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.2, 12), tgvBodyMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.set(1.6, 1.05, 0);
    this.tgvNose.add(nose);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.69), stripeMat);
    stripe.position.set(-2.2, 1.05, 0);
    this.tgvNose.add(stripe);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 1.2), glassMat);
    win.position.set(0.2, 1.58, 0);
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

    // Lighting shifts warm amber during heatwave (7–23.6s), crisp bright day otherwise
    const heat =
      t >= 7.0 && t < 24.0
        ? Math.min(1.0, (t - 7.0) / 3.0) * (1.0 - Math.max(0, (t - 23.0) / 1.0))
        : 0.0;
    const light: LightKey = heat > 0.45 ? "sunset" : "day";
    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    const daySky = new THREE.Color("#9fd2f5");
    const hotSky = new THREE.Color("#f7be86");
    scene.background = daySky.clone().lerp(hotSky, heat * 0.72);
    this.hemi.intensity = 1.28;

    // Concrete sleepers appear for modern TGV welded rail (28.0s+)
    const isModern = t >= 28.0;
    for (const s of this.sleepers) {
      s.material = isModern ? this.sleeperMatConcrete : this.sleeperMatWood;
    }

    // Rail glow & expansion gap math
    const glowAmt = heat * 0.65;
    this.railMat.color.set("#c8d0d8").lerp(new THREE.Color("#ff6e2a"), glowAmt * 0.85);
    this.railMat.emissive.set("#ff3b08").multiplyScalar(glowAmt * 0.55);

    // Gap open early (0–9.5s), closes as heat builds (9.5–15.2s), reopened for old clickety-clack (24–28s), welded shut (28s+)
    let gap = 0.0;
    if (t < 9.5) gap = 0.46;
    else if (t < 15.2) gap = 0.46 * (1 - (t - 9.5) / 5.7);
    else if (t >= 24.2 && t < 28.0) gap = 0.34;
    else gap = 0.0;

    // Violent S-curve sun kink buckling at t = 22.12s ("se tord")!
    let kink = 0.0;
    if (t >= 19.5 && t < 24.1) {
      if (t < 22.0) kink = 0.25 * ((t - 19.5) / 2.5);
      else kink = 0.25 + 1.15 * Math.min(1.0, (t - 22.0) / 0.55);
    }

    const segLen = 22.0 / this.SEGS;
    const mid = this.SEGS / 2;
    for (let i = 0; i < this.SEGS; i++) {
      let x = (i - mid + 0.5) * segLen;
      if (i < mid) x -= gap * 0.5;
      else x += gap * 0.5;

      // S-curve lateral buckling concentrated in the center
      const env = Math.exp(-Math.pow(x / 3.8, 2));
      const zOff = kink * Math.sin(x * 0.72) * env;
      const slope = kink * 0.72 * Math.cos(x * 0.72) * env;
      const rotY = -Math.atan(slope);

      this.railsFront[i].position.set(x, 0.36, 0.65 + zOff);
      this.railsFront[i].rotation.y = rotY;
      this.railsBack[i].position.set(x, 0.36, -0.65 + zOff);
      this.railsBack[i].rotation.y = rotY;
    }

    // Heat shimmer sprites above steel during heatwave
    for (const { sp, seed } of this.heatSprites) {
      sp.material.opacity = heat * (0.28 + Math.sin(t * 6.0 + seed * 12.0) * 0.14);
      sp.position.y = 0.7 + ((t * 0.8 + seed) % 1.0) * 0.85;
    }

    // Red compression arrows slamming inward (14.4–22.0s)
    const showArrows = t >= 14.4 && t < 22.0;
    this.arrowsGroup.visible = showArrows;
    if (showArrows) {
      const pulse = Math.sin(t * 10.0) * 0.16;
      this.arrowLeft.position.set(-0.98 + pulse, 0.92, 0);
      this.arrowRight.position.set(0.98 - pulse, 0.92, 0);
    }

    // Old wheelset rolling & hopping on joint gaps (24.2–28.0s)
    const showWheel = t >= 24.2 && t < 28.0;
    this.wheelset.visible = showWheel;
    if (showWheel) {
      const u = (t - 24.2) / 3.8;
      const wx = -5.5 + u * 11.0;
      const nearJoint = Math.exp(-Math.pow(wx / 0.35, 2));
      this.wheelset.position.set(wx, 0.72 + nearJoint * 0.14, 0);
      this.wheelset.rotation.z = -wx * 2.4;
    }

    // Sleek TGV gliding cleanly over continuous welded rails (28.6–33.8s)
    const showTgv = t >= 28.6 && t < 33.8;
    this.tgvNose.visible = showTgv;
    if (showTgv) {
      const u = (t - 28.6) / 3.4;
      this.tgvNose.position.set(-9.5 + u * 22.0, 0, 0);
    }

    // Hydraulic tension clamps (payoff 34.4s+)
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

    placeCharacter(
      stage,
      {
        id: "engineer",
        seed: 1,
        outfit: ENGINEER,
        x: -0.95 + h1.driftX,
        y: 0.24,
        z: 1.95,
        scale: h1.sy * bEng.sy,
        dirX: 0.25,
        dirZ: 1,
        expr: engExpr,
        front: { mode: "stand", wave: t >= 33.0 ? 0.68 : t >= 19.3 && t < 24.0 ? 0.85 : 0.28, headTilt: h1.headTiltDeg },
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
        z: 1.88,
        scale: h2.sy * bWrk.sy,
        dirX: -0.25,
        dirZ: 1,
        expr: workExpr,
        front: { mode: "stand", wave: t >= 34.4 ? 0.72 : 0.22, headTilt: h2.headTiltDeg },
      },
      this.tmpPos,
      this.camRight,
      sunDir,
      light,
      t,
      this.fps,
    );

    // Accent FX synced to words.json
    if (t >= 15.22 && t < 16.4) {
      stage.fx.push({
        key: "hitBurst",
        cw: 220,
        ch: 220,
        draw: (p) => fxBurst(p, (t - 15.22) % 0.8, "#ff6b3d", 9, 20, 88),
        x: 0.0,
        y: 0.78,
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
        y: 0.92,
        z: 0.3,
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
        z: 1.95,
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
        x: 0.0,
        y: 1.65,
        z: 1.15,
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
        z: 1.95,
        w: 0.88,
        h: 0.88,
      });
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: 2.2, focus: [0.0, 0.75, 0.5] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new RailsV1Scene();
// worldInk: false -> true Ricks Clips look (NO black outlines on the 3D world!)
const engine = new L8novaEngine(canvas, story, {
  multisampling: 4,
  grain: true,
  grainAmount: 0.008,
  worldInk: false,
});
attachBrowserBridge(engine, story);
engine.renderFrame(0);
