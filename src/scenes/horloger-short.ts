// "L'horloger qui a mis toute une ville en retard" — 64.5 s (1935 frames @ 30 FPS), 1080x1920 vertical.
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
  setSkyLight,
  createCloudLayer,
  createSunDisc,
  applyLighting,
  boxGeo,
  signBoard,
  buildClockTower,
  buildWorkshopRoom,
  buildTrainStation,
  buildPadlockDoor,
  ClockController,
} from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, Expr, fxNote, fxPuff, fxBurst, fxRing, fxBulb, fxStars } from "../core/toon";

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

// ---- Story Cast (distinct 2D characters per role) ----
const HENRI: Outfit = createOutfit({
  jacket: "#7a3b36",
  pants: "#2d333f",
  boots: "#3d261c",
  hair: "#504a54",
  skin: "#f6cfb0",
  apron: "#e7dcc2",
  moustache: "#4a3228",
  buttons: "#e4bf5a",
});

const BAKER: Outfit = createOutfit({
  jacket: "#efe9da",
  pants: "#3a4150",
  boots: "#4a3022",
  hat: "chef",
  skin: "#f5c6a0",
  apron: "#faf7f0",
  moustache: "#5c3b28",
  build: "stout",
});

const POSTMAN: Outfit = createOutfit({
  jacket: "#2e5794",
  pants: "#23334b",
  boots: "#241d20",
  hat: "kepi",
  cap: "#28497c",
  skin: "#ecd0b6",
  buttons: "#e8c45a",
});

const MAYOR: Outfit = createOutfit({
  jacket: "#2d2a3a",
  pants: "#262530",
  boots: "#1d1b22",
  hat: "tophat",
  sash: "#c8383d",
  skin: "#f2c9a6",
  moustache: "#c8c4c0",
  buttons: "#e8c45a",
  build: "stout",
});

const TOWNS: Outfit[] = [
  createOutfit({ jacket: "#4574b5", pants: "#393e4f", boots: "#4a3022", hair: "#4d3224", skin: "#f5c9a0" }),
  createOutfit({ jacket: "#8c3b4a", pants: "#3b3f52", boots: "#4a3426", hat: "bonnet", dress: "#d9a441", skin: "#ffe2c2" }),
  createOutfit({ jacket: "#5d7a3a", pants: "#353944", boots: "#3a271c", hair: "#2b2428", skin: "#ecd0b6" }),
  createOutfit({ jacket: "#b5653f", pants: "#2f3848", boots: "#4d3326", hat: "cap", cap: "#3a6ea5", skin: "#c99067", build: "kid" }),
  createOutfit({ jacket: "#7b5ac9", pants: "#383c4c", boots: "#3b2820", hat: "bonnet", dress: "#c25a7a", skin: "#f5c9a0" }),
  createOutfit({ jacket: "#2f5f6a", pants: "#323745", boots: "#2a201c", hair: "#6b4730", skin: "#ffe2c2" }),
];

const ROOM_ORIGIN = new THREE.Vector3(160, 0, 0);
const STATION_ORIGIN = new THREE.Vector3(-160, 0, 0);
const LOCK_ORIGIN = new THREE.Vector3(0, 0, 160);

export class HorlogerScene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = 30;
  readonly totalFrames = 1935; // 64.50 s

  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private sky!: { mesh: THREE.Mesh; uniforms: { uCols: { value: THREE.Color[] }; uElevs: { value: number[] } } };
  private sunDisc: THREE.Mesh | null = null;
  private clouds: THREE.Mesh[] = [];
  private cast!: CastRenderer;
  private camRight = new THREE.Vector3();

  private towerClock!: ClockController;
  private trainGroup!: THREE.Group;
  private lockGroup!: THREE.Group;

  init(scene: THREE.Scene): void {
    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.clouds = createCloudLayer(scene, "day", 8, 280);

    this.hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 140;
    this.sun.shadow.camera.left = -26;
    this.sun.shadow.camera.right = 26;
    this.sun.shadow.camera.top = 26;
    this.sun.shadow.camera.bottom = -26;
    scene.add(this.sun);
    scene.add(this.sun.target);

    // ---- SET 1: Village Square & Clocktower (origin 0,0,0) ----
    const b = new Batch();
    // Main cobblestone avenue + plaza
    b.add(boxGeo(V(-14, -0.5, -36), V(14, 0, 26), 4), cobbleMat(7, 16));
    b.add(boxGeo(V(-58, -0.52, -55), V(-14, -0.02, 34), 6), grassMat(8, 16));
    b.add(boxGeo(V(14, -0.52, -55), V(58, -0.02, 34), 6), grassMat(8, 16));
    b.add(boxGeo(V(-58, -0.52, -95), V(58, -0.02, -36), 6), grassMat(20, 10));
    b.add(boxGeo(V(-14.4, 0, -35), V(-13.8, 0.35, 22), 2), stoneWallMat(8, 1));
    b.add(boxGeo(V(13.8, 0, -35), V(14.4, 0.35, 22), 2), stoneWallMat(8, 1));

    // Houses lining the square
    house(b, -11.5, 4.0, Math.PI / 2, 8.5, 7.5, 7.6, 3); // Henri's Horlogerie side
    house(b, -11.5, -7.5, Math.PI / 2, 9.0, 7.5, 8.4, 0); // Boulangerie
    house(b, -12.0, -20.0, Math.PI / 2, 10.0, 8.0, 9.2, 4);
    house(b, 11.5, 2.5, -Math.PI / 2, 8.5, 7.5, 8.0, 1);
    house(b, 11.5, -9.5, -Math.PI / 2, 9.5, 8.0, 8.8, 5);
    house(b, 12.0, -22.0, -Math.PI / 2, 9.0, 8.0, 8.4, 2);
    house(b, -10.5, -32.0, 0, 9.5, 8.0, 9.0, 6);
    house(b, 10.5, -32.0, 0, 9.5, 8.0, 8.8, 7);

    // Vegetation & street furniture
    addVeg(b, "round", -6.2, 0, 10.0, 5.8, 11, 0);
    addVeg(b, "fat", 6.2, 0, 9.5, 5.5, 19, 0);
    addVeg(b, "tall", -6.0, 0, -14.5, 7.0, 29, 0);
    addVeg(b, "cone", 6.2, 0, -14.0, 6.8, 37, 0);
    addVeg(b, "round", -5.8, 0, -25.5, 6.4, 43, 1);
    addVeg(b, "fat", 5.8, 0, -25.0, 6.2, 51, 1);
    addVeg(b, "bush", -5.0, 0, -2.0, 1.1, 61, 0);
    addVeg(b, "bush", 5.0, 0, -2.5, 1.05, 67, 0);
    addVeg(b, "hedge", -5.6, 0, -19.5, 1.2, 71, 0, Math.PI / 2);
    addVeg(b, "hedge", 5.6, 0, -19.5, 1.2, 73, 0, Math.PI / 2);

    streetLamp(b, -5.8, 0, 8.2, 3.6, true);
    streetLamp(b, 4.4, 0, -4.5, 3.6, true);
    streetLamp(b, -4.4, 0, -12.5, 3.6, true);
    parkBench(b, 4.5, 0, -0.5, -Math.PI * 0.5);
    parkBench(b, -4.5, 0, -11.0, Math.PI * 0.5);
    b.build(scene, true);

    // Shop signs on Horlogerie & Boulangerie
    const signHorl = signBoard("HORLOGERIE", 3.1, 0.65, "#f5ead0", "#3a221d", "#6d452c");
    signHorl.position.set(-7.65, 3.35, 4.0);
    signHorl.rotation.y = Math.PI / 2;
    scene.add(signHorl);

    const signBoul = signBoard("BOULANGERIE", 3.3, 0.68, "#fff2d6", "#7a3022", "#b5653f");
    signBoul.position.set(-7.65, 3.35, -7.5);
    signBoul.rotation.y = Math.PI / 2;
    scene.add(signBoul);

    // Clocktower at center back of square
    this.towerClock = buildClockTower(scene, 0, -19.0);

    // ---- SET 2: Henri's Workshop Interior (160, 0, 0) ----
    buildWorkshopRoom(scene, ROOM_ORIGIN);

    // ---- SET 3: Train Station (-160, 0, 0) ----
    const st = buildTrainStation(scene, STATION_ORIGIN);
    this.trainGroup = st.train;

    // ---- SET 4: Locked Tower Door (0, 0, 160) ----
    const ld = buildPadlockDoor(scene, LOCK_ORIGIN);
    this.lockGroup = ld.lock;

    this.cast = new CastRenderer(scene);
  }

  update(frame: number, t: number, _cam: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    // Gentle cloud drift
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += 0.008 * (i % 2 ? 1 : -0.6);
    }

    let light: LightKey = "day";
    let camPos: [number, number, number] = [0, 1.6, 10];
    let camLook: [number, number, number] = [0, 1.2, 0];
    let fov = 40;
    let roll = 0;
    let cInf = 6;
    let focus: [number, number, number] = [0, 1.3, 0];
    let flash = 0;

    // 3-frame white impact flash right after hook (f = 156..158)
    if (frame >= 156 && frame < 159) flash = [0.85, 0.45, 0.15][frame - 156];

    const stage: Stage = { places: [], fx: [] };
    const tmpPos = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const fwd = new THREE.Vector3();

    const setCam = (p: [number, number, number], l: [number, number, number]) => {
      camPos = p;
      camLook = l;
      tmpPos.set(...p);
      tmpLook.set(...l);
      fwd.copy(tmpLook).sub(tmpPos).normalize();
      this.camRight.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    };

    // ================================================================
    // SHOT 1 (0.00 -> 5.20 s) HOOK: Henri in front of his Horlogerie
    // ================================================================
    if (t < 5.2) {
      light = "day";
      const u = smooth(t / 5.2);
      setCam([lerp(-1.5, -2.0, u), lerp(1.6, 1.5, u), lerp(8.5, 7.2, u)], [-4.2, 1.38, 3.6]);
      focus = [-4.4, 1.4, 4.0];
      cInf = 9;
      this.towerClock.setTime(7, 0);

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      const expr: Expr = t < 3.6 ? "smile" : "grin";
      placeCharacter(
        stage,
        {
          id: "henri_hook",
          seed: 1,
          outfit: HENRI,
          x: -4.4,
          y: 0,
          z: 4.0,
          dirX: 0.35,
          dirZ: 0.94,
          expr,
          front: { mode: "stand", prop: "watch", headTilt: t > 3.5 ? 4 : 0 },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );
      this.cast.renderStage(stage, tmpPos, false);
      return { light, cam: { pos: camPos, look: camLook, fov, roll: lerp(-1.2, 0.5, u) }, dof: { cInf, focus }, flash };
    }

    // ================================================================
    // SHOT 2 (5.20 -> 14.10 s) SETTING: Clocktower strikes 7:00, town syncs
    // ================================================================
    if (t < 14.1) {
      light = "day";
      const u = smooth((t - 5.2) / 8.9);
      fov = 48;
      if (t < 9.5) {
        const k = smooth((t - 5.2) / 4.3);
        setCam(lerp3([1.8, 12.5, -4.5], [1.6, 5.2, 6.2], k), lerp3([0, 13.8, -19.0], [0, 6.8, -17.0], k));
        cInf = 3;
        focus = [0, 11, -18];
      } else {
        const k = smooth((t - 9.5) / 4.6);
        setCam(lerp3([1.6, 5.2, 6.2], [0.6, 4.2, 5.2], k), lerp3([0, 6.8, -17.0], [0.0, 6.0, -16.5], k));
        cInf = 4;
        focus = [0.2, 2.0, -7.0];
      }
      // Clock ticks to 7:00 sharp at t = 10.0s ("7h pile")
      const mins = t < 10.0 ? -2 * (1 - clamp01((t - 6.0) / 4.0)) : 0;
      this.towerClock.setTime(7, mins);

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      // Ringing shockwaves on clocktower at 10.0..12.2s
      if (t >= 10.0 && t < 12.6) {
        const ru = ((t - 10.0) % 0.85) / 0.85;
        stage.fx.push({ key: `bellRing${Math.round(ru * 20)}`, cw: 600, ch: 600, draw: (p) => fxRing(p, ru), x: 0, y: 14.3, z: -16.8, w: 4.5, h: 4.5, soft: true });
      }

      // 5 townspeople on the square checking watches at 7h pile
      const spots: [number, number, Outfit, boolean][] = [
        [-2.2, -5.5, BAKER, false],
        [2.0, -7.2, POSTMAN, true],
        [-0.3, -9.8, MAYOR, false],
        [2.8, -4.8, TOWNS[0], true],
        [-3.2, -10.5, TOWNS[1], false],
      ];
      spots.forEach(([sx, sz, out, checkWatch], idx) => {
        const checking = t >= 10.0 && checkWatch;
        placeCharacter(
          stage,
          {
            id: `sq_${idx}`,
            seed: idx + 10,
            outfit: out,
            x: sx,
            y: 0,
            z: sz,
            dirX: 0,
            dirZ: 1,
            expr: t >= 10.0 ? "smile" : "neutral",
            front: { mode: "stand", prop: checking ? "watch" : null, wave: !checking && t > 10.8 && idx === 0 ? Math.sin((t - 10.8) * 5) : undefined },
          },
          tmpPos,
          this.camRight,
          sunDir,
          light,
          t,
          this.fps
        );
      });

      this.cast.renderStage(stage, tmpPos, false);
      return { light, cam: { pos: camPos, look: camLook, fov, roll: lerp(0.8, -0.4, u) }, dof: { cInf, focus } };
    }

    // ================================================================
    // SHOT 3 (14.10 -> 24.00 s) WORKSHOP: 20 mins late + warm croissants!
    // ================================================================
    if (t < 24.0) {
      light = "indoor";
      const rx = ROOM_ORIGIN.x;
      const u = smooth((t - 14.1) / 9.9);
      if (t < 18.0) {
        // Starts facing Henri + wall clock (7:20)
        const k = smooth((t - 14.1) / 3.9);
        setCam([rx - 0.8 + 0.3 * k, 1.7, 3.6 - 0.7 * k], [rx - 1.1, 1.65, -2.5]);
        focus = [rx - 0.8, 1.5, -1.6];
        cInf = 9;
      } else {
        // Slides to frame both Henri AND the plate of golden croissants on the table
        const k = smooth((t - 18.0) / 5.5);
        setCam([rx - 0.5 + 0.9 * k, 1.72 - 0.14 * k, 2.9 + 0.35 * k], [rx + lerp(-1.1, 0.45, k), lerp(1.65, 1.18, k), lerp(-2.5, -0.9, k)]);
        focus = [rx + 0.9, 1.15, -0.8];
        cInf = 8;
      }

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      const expr: Expr = t < 15.8 ? "nervous" : t < 18.3 ? "shock" : t < 20.5 ? "smile" : "lick";
      placeCharacter(
        stage,
        {
          id: "henri_room",
          seed: 1,
          outfit: HENRI,
          x: rx - 0.6,
          y: 0,
          z: -1.6,
          dirX: t > 18.5 ? 0.6 : 0.0,
          dirZ: 0.9,
          expr,
          front: {
            mode: "stand",
            facing: t > 18.5 ? 1 : 0,
            look: t > 18.5 ? 1 : -1,
            prop: t > 20.2 ? "croissant" : null,
            headTilt: t > 18.5 ? 5 : -4,
          },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );

      // Soft steam rising from the table croissants & coffee
      for (let s = 0; s < 3; s++) {
        const su = ((t * 0.55 + s * 0.33) % 1);
        stage.fx.push({
          key: `steam_${Math.round(su * 24)}`,
          cw: 300,
          ch: 300,
          draw: (p) => fxPuff(p, su),
          x: rx + 1.55 + 0.08 * Math.sin(t * 2 + s),
          y: 1.2 + 0.55 * su,
          z: -0.6,
          w: 0.38,
          h: 0.38,
          soft: true,
        });
      }

      this.cast.renderStage(stage, tmpPos, true);
      return { light, cam: { pos: camPos, look: camLook, fov, roll: lerp(0, 1.0, u) }, dof: { cInf, focus } };
    }

    // ================================================================
    // SHOT 4 (24.00 -> 29.90 s) IDEA: Henri by window -> lightbulb!
    // ================================================================
    if (t < 29.9) {
      light = "indoor";
      const rx = ROOM_ORIGIN.x;
      const u = smooth((t - 24.0) / 5.9);
      setCam([rx + lerp(0.55, 0.2, u), 1.62, lerp(2.1, 0.85, u)], [rx - 0.15, 1.58, -3.5]);
      focus = [rx - 0.1, 1.55, -2.1];
      cInf = 13;

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      const expr: Expr = t < 25.4 ? "nervous" : "grin";
      placeCharacter(
        stage,
        {
          id: "henri_idea",
          seed: 1,
          outfit: HENRI,
          x: rx - 0.1,
          y: 0,
          z: -2.1,
          dirX: 0.15,
          dirZ: 0.98,
          expr,
          front: { mode: "stand", headTilt: t > 25.5 ? -5 : 4, wave: t > 27.0 ? Math.sin((t - 27.0) * 6) * 0.4 : undefined },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );

      if (t >= 25.3) {
        const bu = clamp01((t - 25.3) / 0.5);
        stage.fx.push({
          key: `bulb_${Math.round((t * 10) % 10)}`,
          cw: 300,
          ch: 360,
          draw: (p) => fxBulb(p, t - 25.3),
          x: rx - 0.1,
          y: 2.38 + 0.1 * bu,
          z: -2.05,
          w: 0.48 * bu,
          h: 0.58 * bu,
        });
      }

      this.cast.renderStage(stage, tmpPos, true);
      return { light, cam: { pos: camPos, look: camLook, fov, roll: lerp(1.0, -1.5, u) }, dof: { cInf, focus } };
    }

    // ================================================================
    // SHOT 5 (29.90 -> 34.60 s) SABOTAGE: Henri rewinds the tower clock 7:22 -> 7:02
    // ================================================================
    if (t < 34.6) {
      light = "day";
      const u = smooth((t - 29.9) / 4.7);
      fov = 44;
      setCam([lerp(1.4, 0.2, u), lerp(12.8, 13.4, u), lerp(-9.8, -11.2, u)], [-0.4, 13.7, -16.8]);
      focus = [-0.4, 13.5, -16.6];
      cInf = 7;

      const rew = smooth(clamp01((t - 30.5) / 2.2));
      this.towerClock.setTime(7, lerp(22, 2, rew));

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      // Henri standing visibly on the open balcony ledge beside the giant dial
      placeCharacter(
        stage,
        {
          id: "henri_sabotage",
          seed: 1,
          outfit: HENRI,
          x: -1.45,
          y: 11.82,
          z: -16.62,
          dirX: 0.4,
          dirZ: 0.92,
          expr: t < 32.8 ? "grin" : "relief_open",
          front: { mode: "stand", prop: t < 32.8 ? ["hammer", 0.5 + 0.4 * Math.sin(t * 14)] : null, facing: 1 },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );

      if (t >= 30.6 && t <= 32.7) {
        const sp = ((t - 30.6) % 0.45) / 0.45;
        stage.fx.push({ key: `sp_${Math.round(sp * 12)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, sp, "#ffe896", 8, 30, 180), x: 0.1, y: 14.3, z: -16.7, w: 0.95, h: 0.95 });
      }

      this.cast.renderStage(stage, tmpPos, false);
      return { light, cam: { pos: camPos, look: camLook, fov, roll: lerp(-2.5, 0.8, u) }, dof: { cInf, focus } };
    }

    // ================================================================
    // SHOT 6 (34.60 -> 42.00 s) TOWN RELAXED: Baker -> Postman -> Mayor (Golden Hour)
    // ================================================================
    if (t < 42.0) {
      light = "golden";
      this.towerClock.setTime(7, 2);

      // 3 smooth gliding beats along the golden square:
      // 34.6..36.9: Baker outside Boulangerie (-4.5, -7.5)
      // 36.9..39.1: Postman on bench with coffee (3.8, -0.5)
      // 39.1..42.0: Mayor strolling happily (0.0, 2.5)
      if (t < 36.9) {
        const k = smooth((t - 34.6) / 2.3);
        setCam([lerp(-0.4, -1.2, k), 1.65, lerp(-2.2, -3.2, k)], [-4.5, 1.55, -7.5]);
        focus = [-4.2, 1.35, -7.5];
      } else if (t < 39.1) {
        const k = smooth((t - 36.9) / 2.2);
        setCam([lerp(-0.6, 0.5, k), 1.55, lerp(4.2, 3.2, k)], [3.9, 1.25, -0.5]);
        focus = [4.2, 1.2, -0.5];
      } else {
        const k = smooth((t - 39.1) / 2.9);
        setCam([lerp(-0.8, 0.6, k), 1.6, lerp(7.8, 6.2, k)], [lerp(-1.0, 0.4, k), 1.35, 2.5]);
        focus = [lerp(-1.0, 0.4, k), 1.35, 2.5];
      }
      cInf = 9;

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      // Baker
      placeCharacter(
        stage,
        {
          id: "baker_chill",
          seed: 21,
          outfit: BAKER,
          x: -4.2,
          y: 0,
          z: -7.5,
          dirX: 0.7,
          dirZ: 0.7,
          expr: "relief",
          front: { mode: "stand", prop: "croissant" },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );

      // Postman sitting cleanly on top of the bench seat
      placeCharacter(
        stage,
        {
          id: "postman_chill",
          seed: 22,
          outfit: POSTMAN,
          x: 4.1,
          y: 0.36,
          z: -0.35,
          dirX: -0.8,
          dirZ: 0.6,
          expr: "smile_closed",
          front: { mode: "sit", prop: "coffee" },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );

      // Mayor strolling peacefully
      const mk = smooth(clamp01((t - 38.8) / 3.2));
      const mx = lerp(-1.2, 0.5, mk);
      placeCharacter(
        stage,
        {
          id: "mayor_chill",
          seed: 23,
          outfit: MAYOR,
          x: mx,
          y: 0,
          z: 2.5,
          dirX: 0.9,
          dirZ: 0.35,
          expr: "smile",
          front: { mode: "stroll", phase: (t * 0.9) % 1 },
          side: { mode: "march", phase: (t * 0.9) % 1, stomp: 0.5 },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );
      if (t >= 39.3) {
        const nu = ((t - 39.3) % 1.4) / 1.4;
        stage.fx.push({ key: "noteMayor", cw: 220, ch: 260, draw: (p) => fxNote(p, 0, "#312338"), x: mx + 0.4, y: 1.95 + 0.4 * nu, z: 2.5, w: 0.2, h: 0.24 });
      }

      this.cast.renderStage(stage, tmpPos, true);
      return { light, cam: { pos: camPos, look: camLook, fov }, dof: { cInf, focus } };
    }

    // ================================================================
    // SHOT 7 (42.00 -> 47.60 s) STATION: The 8:00 train waits at the platform
    // ================================================================
    if (t < 47.6) {
      light = "day";
      const sx = STATION_ORIGIN.x;
      const u = smooth((t - 42.0) / 5.6);
      fov = 48;
      this.trainGroup.position.set(lerp(-6.0, 0.5, u), 0, 0);

      setCam([sx + lerp(5.0, 3.2, u), lerp(2.2, 2.5, u), lerp(-7.8, -6.5, u)], [sx - 0.5, 2.4, 2.0]);
      focus = [sx + 0.2, 2.0, 0.2];
      cInf = 5;

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      // Locomotive steam puffs
      for (let k = 0; k < 3; k++) {
        const pu = ((t * 0.9 + k * 0.33) % 1);
        stage.fx.push({
          key: `locoSteam_${Math.round(pu * 20)}`,
          cw: 300,
          ch: 300,
          draw: (p) => fxPuff(p, pu),
          x: sx + this.trainGroup.position.x + 1.8 - 1.2 * pu,
          y: 4.0 + 1.8 * pu,
          z: -0.55,
          w: 0.9 + 1.4 * pu,
          h: 0.9 + 1.4 * pu,
          soft: true,
        });
      }

      this.cast.renderStage(stage, tmpPos, false);
      return { light, cam: { pos: camPos, look: camLook, fov, roll: lerp(-1.2, 0.4, u) }, dof: { cInf, focus } };
    }

    // ================================================================
    // SHOT 8 (47.60 -> 54.40 s) PANIC RUN & MISSING THE TRAIN!
    // ================================================================
    if (t < 54.4) {
      light = "day";
      if (t < 51.3) {
        // 47.6..51.3: Townspeople sprinting frantically down the village street (camera stays ahead of the crowd!)
        const u = smooth((t - 47.6) / 3.7);
        const shake = 0.025 * Math.sin(t * 28);
        setCam([lerp(-0.3, 0.3, u) + shake, 1.65 + Math.abs(shake) * 0.4, lerp(4.8, 12.6, u)], [0, 1.35, lerp(-5.5, 2.5, u)]);
        focus = [0, 1.35, lerp(-3.5, 5.5, u)];
        cInf = 6;

        const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
        setSkyLight(this.sky, light);

        const runners = [BAKER, POSTMAN, MAYOR, ...TOWNS, ...TOWNS];
        for (let i = 0; i < 14; i++) {
          const rx = ((i % 4) - 1.5) * 1.35 + 0.25 * Math.sin(i * 3.1);
          const rz = -7.5 - Math.floor(i / 4) * 2.0 + ((t - 47.6) * 3.6);
          placeCharacter(
            stage,
            {
              id: `run_${i}`,
              seed: 40 + i,
              outfit: runners[i % runners.length],
              x: rx,
              y: 0,
              z: rz,
              dirX: 0,
              dirZ: 1,
              expr: i % 2 === 0 ? "shock" : "nervous",
              front: { mode: "march", phase: (t * 2.8 + i * 0.17) % 1, lift: 85, tilt: 6 },
              side: { mode: "march", phase: (t * 2.8 + i * 0.17) % 1, stomp: 1.3 },
            },
            tmpPos,
            this.camRight,
            sunDir,
            light,
            t,
            this.fps
          );
        }
        this.cast.renderStage(stage, tmpPos, false);
        return { light, cam: { pos: camPos, look: camLook, fov, roll: 1.5 * Math.sin(t * 4) }, dof: { cInf, focus } };
      } else {
        // 51.3..54.4: Crowd arrives on platform clear of posts as the train speeds away!
        const sx = STATION_ORIGIN.x;
        const u = smooth((t - 51.3) / 3.1);
        fov = 48;
        this.trainGroup.position.set(lerp(6.0, 42.0, u * u), 0, 0);

        setCam([sx - 6.8 + 0.9 * u, 2.75, 4.1 - 0.2 * u], [sx + lerp(3.5, 14.0, u), 1.85, -0.3]);
        focus = [sx - 1.2, 1.4, 2.2];
        cInf = 4;

        const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
        setSkyLight(this.sky, light);

        const crowd = [BAKER, POSTMAN, MAYOR, TOWNS[0], TOWNS[1], TOWNS[2], TOWNS[3], TOWNS[4]];
        crowd.forEach((out, i) => {
          const px = sx - 2.6 + (i % 4) * 1.4;
          const pz = 1.65 + Math.floor(i / 4) * 1.15;
          placeCharacter(
            stage,
            {
              id: `miss_${i}`,
              seed: 70 + i,
              outfit: out,
              x: px,
              y: 0.65,
              z: pz,
              dirX: 0.9,
              dirZ: -0.4,
              expr: i % 3 === 0 ? "pained" : "shock",
              front: { mode: "stand" },
              side: { mode: "stand" },
            },
            tmpPos,
            this.camRight,
            sunDir,
            light,
            t,
            this.fps
          );
          if (i < 3) {
            const su = (t * 0.9 + i * 0.25) % 1;
            stage.fx.push({ key: `daze_${Math.round(su * 16)}`, cw: 420, ch: 210, draw: (p) => fxStars(p, su), x: px, y: 2.35, z: pz, w: 0.68, h: 0.34 });
          }
        });

        for (let k = 0; k < 3; k++) {
          const pu = ((t * 1.2 + k * 0.33) % 1);
          stage.fx.push({
            key: `locoAway_${Math.round(pu * 20)}`,
            cw: 300,
            ch: 300,
            draw: (p) => fxPuff(p, pu),
            x: sx + this.trainGroup.position.x + 1.8 - 2.0 * pu,
            y: 4.1 + 1.8 * pu,
            z: -0.55,
            w: 1.0 + 1.5 * pu,
            h: 1.0 + 1.5 * pu,
            soft: true,
          });
        }

        this.cast.renderStage(stage, tmpPos, false);
        return { light, cam: { pos: camPos, look: camLook, fov }, dof: { cInf, focus } };
      }
    }

    // ================================================================
    // SHOT 9 (54.40 -> 58.10 s) PADLOCK: Mayor locks the clocktower door
    // ================================================================
    if (t < 58.1) {
      light = "golden";
      const lz = LOCK_ORIGIN.z;
      const u = smooth((t - 54.4) / 3.7);
      const drop = smooth(clamp01((t - 55.8) / 0.55));
      this.lockGroup.position.y = lerp(1.65, 1.32, drop);

      // Impact shake right when padlock snaps at t = 56.3s
      const kick = t >= 56.3 && t < 56.55 ? Math.sin((t - 56.3) * 80) * (1 - (t - 56.3) / 0.25) * 0.05 : 0;
      fov = 46;
      setCam([lerp(0.2, -0.25, u) + kick, 1.55 + kick * 0.5, lz + lerp(6.0, 4.9, u)], [-0.15, 1.4, lz + 0.3]);
      focus = [0.0, 1.35, lz + 0.4];
      cInf = 9;

      const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
      setSkyLight(this.sky, light);

      placeCharacter(
        stage,
        {
          id: "mayor_lock",
          seed: 23,
          outfit: MAYOR,
          x: -0.95,
          y: 0,
          z: lz + 0.75,
          dirX: 0.45,
          dirZ: 0.89,
          expr: "stern",
          front: { mode: "stand", prop: t > 55.7 ? ["hammer", clamp01((t - 55.7) / 0.6)] : null, facing: 1 },
        },
        tmpPos,
        this.camRight,
        sunDir,
        light,
        t,
        this.fps
      );

      if (t >= 56.3 && t <= 56.85) {
        const bu = (t - 56.3) / 0.55;
        stage.fx.push({ key: `lockPop_${Math.round(bu * 14)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, bu, "#fff299", 10, 35, 210), x: 0.7, y: 1.55, z: lz + 0.5, w: 0.65, h: 0.65 });
      }

      this.cast.renderStage(stage, tmpPos, true);
      return { light, cam: { pos: camPos, look: camLook, fov }, dof: { cInf, focus } };
    }

    // ================================================================
    // SHOT 10 (58.10 -> 64.50 s) PAYOFF: Pedestal up tower to Henri enjoying croissants!
    // ================================================================
    light = "golden";
    const u = smooth((t - 58.1) / 6.4);
    fov = 46;
    this.towerClock.setTime(8, 0);

    // Smooth cinematic pedestal up along the tower from the square up to Henri sitting happy on the balcony
    setCam(
      [lerp(-1.5, -0.4, u), lerp(4.5, 13.6, u), lerp(-9.5, -11.0, u)],
      [lerp(0.0, 0.25, u), lerp(9.0, 13.4, u), -16.8]
    );
    focus = [0.4, 13.1, -16.6];
    cInf = lerp(3, 8, u);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, tmpPos, tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    placeCharacter(
      stage,
      {
        id: "henri_victory",
        seed: 1,
        outfit: HENRI,
        x: 0.55,
        y: 11.95,
        z: -16.58,
        dirX: 0,
        dirZ: 1,
        expr: t > 62.0 ? "lick" : "smile_closed",
        front: { mode: "sit", prop: "croissant", headTilt: 3 * Math.sin(t * 2) },
      },
      tmpPos,
      this.camRight,
      sunDir,
      light,
      t,
      this.fps
    );

    if (t >= 60.5) {
      const nu = ((t - 60.5) % 1.3) / 1.3;
      stage.fx.push({
        key: "noteWin",
        cw: 220,
        ch: 260,
        draw: (p) => fxNote(p, 1, "#312338"),
        x: 1.05,
        y: 13.35 + 0.55 * nu,
        z: -16.9,
        w: 0.24,
        h: 0.28,
      });
    }

    this.cast.renderStage(stage, tmpPos, false);
    return { light, cam: { pos: camPos, look: camLook, fov, roll: lerp(1.0, 0.0, u) }, dof: { cInf, focus } };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new HorlogerScene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: false });
attachBrowserBridge(engine, story);
engine.renderFrame(0);
