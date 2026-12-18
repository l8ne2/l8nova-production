// Demo scene for L8nova Engine: 1 dressed 2D cartoon character walking & waving in a detailed 3D cobblestone square.
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import {
  Batch,
  V,
  addVeg,
  house,
  streetLamp,
  parkBench,
  cobbleMat,
  grassMat,
  stoneWallMat,
  createSkyDome,
  createCloudLayer,
  createSunDisc,
  applyLighting,
  boxGeo,
} from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { Outfit, Expr, fxNote } from "../core/toon";

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

const TRAVELER: Outfit = {
  jacket: "#c96838",
  pants: "#2f3747",
  boots: "#4a2f22",
  hat: "hair",
  hair: "#2d2224",
  skin: "#f6c9a5",
  buttons: "#e8c45a",
  build: "adult",
};

export class DemoScene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = 30;
  readonly totalFrames = 150; // 5 seconds @ 30 FPS

  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private sunDisc: THREE.Mesh | null = null;
  private clouds: THREE.Mesh[] = [];
  private cast!: CastRenderer;
  private camRight = new THREE.Vector3();

  init(scene: THREE.Scene): void {
    const light = "golden";

    // Sky, sun & clouds
    const sky = createSkyDome(light);
    scene.add(sky.mesh);
    this.sunDisc = createSunDisc(scene, light);
    this.clouds = createCloudLayer(scene, light, 8, 250);

    // Lights
    this.hemi = new THREE.HemisphereLight("#d8b0b8", "#8a6a60", 0.5);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight("#ffab5e", 4.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 140;
    this.sun.shadow.camera.left = -28;
    this.sun.shadow.camera.right = 28;
    this.sun.shadow.camera.top = 28;
    this.sun.shadow.camera.bottom = -28;
    scene.add(this.sun);
    scene.add(this.sun.target);

    // 3D Courtyard & Village Street
    const b = new Batch();

    // Central cobblestone plaza & side grass lawns
    b.add(boxGeo(V(-14, -0.5, -45), V(14, 0, 20), 4), cobbleMat(7, 16));
    b.add(boxGeo(V(-60, -0.52, -65), V(-14, -0.02, 30), 6), grassMat(8, 16));
    b.add(boxGeo(V(14, -0.52, -65), V(60, -0.02, 30), 6), grassMat(8, 16));
    b.add(boxGeo(V(-60, -0.52, -95), V(60, -0.02, -45), 6), grassMat(20, 8));

    // Low stone border curbs
    b.add(boxGeo(V(-14.4, 0, -44), V(-13.8, 0.35, 16), 2), stoneWallMat(8, 1));
    b.add(boxGeo(V(13.8, 0, -44), V(14.4, 0.35, 16), 2), stoneWallMat(8, 1));

    // Houses framing the square in depth
    house(b, -11.5, -14, Math.PI / 2, 9, 7.5, 8.4, 3);
    house(b, -12.0, -26, Math.PI / 2, 10, 8, 9.8, 0);
    house(b, 11.5, -12, -Math.PI / 2, 8.5, 7.5, 7.2, 1);
    house(b, 12.0, -24, -Math.PI / 2, 9.5, 8, 8.8, 5);
    house(b, -4.5, -36, 0, 10, 8, 9.2, 2);
    house(b, 6.5, -37, 0, 9, 8, 8.4, 6);

    // Procedural cartoon trees, bushes & hedges
    addVeg(b, "round", -5.2, 0, -5.0, 6.0, 11, 0);
    addVeg(b, "fat", 5.2, 0, -6.5, 5.8, 23, 0);
    addVeg(b, "tall", -6.5, 0, -18.5, 7.2, 37, 0);
    addVeg(b, "cone", 6.5, 0, -19.0, 6.8, 41, 0);
    addVeg(b, "round", 1.2, 0, -27.5, 6.5, 53, 1);
    addVeg(b, "bush", -3.8, 0, -3.5, 1.15, 61, 0);
    addVeg(b, "bush", 4.1, 0, -4.4, 1.05, 67, 0);
    addVeg(b, "hedge", -5.0, 0, -9.5, 1.2, 71, 0, Math.PI / 2);
    addVeg(b, "hedge", 5.0, 0, -10.0, 1.2, 73, 0, Math.PI / 2);

    // Street furniture
    streetLamp(b, -3.2, 0, -2.4, 3.6, true);
    streetLamp(b, 3.6, 0, -11.5, 3.6, true);
    parkBench(b, -3.0, 0, -5.8, Math.PI * 0.38);

    b.build(scene, true);

    this.cast = new CastRenderer(scene);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const u = frame / Math.max(1, this.totalFrames - 1);
    const e = smooth(u);

    // Subtle cloud drift
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += 0.012 * (i % 2 ? 1 : -0.6);
    }

    // Character choreography: walks forward-right for 0..3.1s, then pauses and waves cheerfully 3.1..5.0s
    const walkEnd = 3.1;
    const walkU = smooth(Math.min(1, t / walkEnd));
    const charX = -1.3 + 1.35 * walkU;
    const charZ = -3.2 + 3.1 * walkU;

    const walking = t < walkEnd;
    const walkPhase = (t * 1.45) % 1;
    const waveWeight = t >= walkEnd ? Math.sin((t - walkEnd) * 7.5) * Math.min(1, (t - walkEnd) * 3) : undefined;
    const expr: Expr = t < 2.2 ? "smile" : t < walkEnd ? "smile_closed" : "grin";

    // Smooth cinematic camera: slow push-in + gentle lateral arc, keeping character framed in vertical 9:16
    const camX = -1.6 + 1.15 * e;
    const camY = 1.62 - 0.16 * e;
    const camZ = 6.9 - 2.15 * e;
    const lookX = charX * 0.72;
    const lookY = 1.18 + 0.08 * e;
    const lookZ = charZ - 1.2;

    const camPos = new THREE.Vector3(camX, camY, camZ);
    const camLook = new THREE.Vector3(lookX, lookY, lookZ);
    const sunDir = applyLighting(scene, this.sun, this.hemi, "golden", camPos, camLook, this.sunDisc);

    // Compute camera right vector for billboard orientation & 2D shading
    const fwd = camLook.clone().sub(camPos).normalize();
    this.camRight.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

    const stage: Stage = { places: [], fx: [] };
    placeCharacter(
      stage,
      {
        id: "hero",
        seed: 4,
        outfit: TRAVELER,
        x: charX,
        y: 0,
        z: charZ,
        dirX: walking ? 0.38 : 0.08,
        dirZ: walking ? 0.92 : 0.99,
        expr,
        front: {
          mode: walking ? "stroll" : "stand",
          phase: walking ? walkPhase : 0,
          facing: walking ? 1 : 0,
          look: walking ? 0 : 0,
          wave: waveWeight,
          headTilt: walking ? 0 : 4 * Math.sin((t - walkEnd) * 2.5),
        },
        side: {
          mode: walking ? "march" : "stand",
          phase: walking ? walkPhase : 0,
          stomp: 0.75,
        },
      },
      camPos,
      this.camRight,
      sunDir,
      "golden",
      t,
      this.fps
    );

    // Subtle floating music note when waving to reinforce life inside the frame
    if (t > walkEnd + 0.35) {
      const age = ((t - (walkEnd + 0.35)) % 1.4) / 1.4;
      const pop = Math.min(1, age * 6) * (age > 0.8 ? (1 - age) / 0.2 : 1);
      stage.fx.push({
        key: "note0",
        cw: 220,
        ch: 260,
        draw: (p) => fxNote(p, 0, "#312338"),
        x: charX + 0.42 + 0.14 * age,
        y: 1.9 + 0.45 * age,
        z: charZ + 0.05,
        w: 0.18 * pop,
        h: 0.21 * pop,
        rot: 0.2 * Math.sin(age * 6),
      });
    }

    this.cast.renderStage(stage, camPos, true);

    return {
      light: "golden",
      cam: {
        pos: [camX, camY, camZ],
        look: [lookX, lookY, lookZ],
        fov: 40,
        roll: -1.1 * (1 - e),
      },
      dof: {
        cInf: 9,
        focus: [charX, 1.35, charZ],
      },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new DemoScene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: false });
attachBrowserBridge(engine, story);
engine.renderFrame(0);
