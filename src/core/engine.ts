// Standalone deterministic Three.js + postprocessing video engine for L8nova (no Remotion/React).
// v2: wires GrainEffect into EffectPass, supports sunset/storm presets, clean helper API.
import * as THREE from "three";
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, noInkFallback, NOINK } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, gradeFor } from "./grade";
import { LIGHTS, LightKey } from "./lights";

export type CameraPose = {
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
  roll?: number;
};

export type FrameState = {
  light: LightKey;
  cam: CameraPose;
  dof?: { cInf: number; focus?: [number, number, number] };
  flash?: number;
};

export interface L8novaScene {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly totalFrames: number;
  init(scene: THREE.Scene): void;
  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState;
}

export class L8novaEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  readonly ink: InkPass;
  readonly lens: LensBlur;
  readonly bloom: BloomEffect;
  readonly tone: ToneMappingEffect;
  readonly grade: GradeEffect;
  readonly grain: GrainEffect;
  private story: L8novaScene;
  private fwd = new THREE.Vector3();
  private fpt = new THREE.Vector3();
  private lookV = new THREE.Vector3();
  private flashPlane: THREE.Mesh;
  private flashMat: THREE.MeshBasicMaterial;

  constructor(canvas: HTMLCanvasElement, story: L8novaScene, options: { multisampling?: number; grain?: boolean; grainAmount?: number; worldInk?: boolean } = {}) {
    this.story = story;
    const { width, height } = story;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 1500);

    this.flashMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
    this.flashPlane = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), this.flashMat);
    this.flashPlane.layers.set(NOINK);
    this.flashPlane.renderOrder = 999;
    this.flashPlane.visible = false;
    this.scene.add(this.flashPlane);

    this.story.init(this.scene);

    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: options.multisampling ?? 4,
    });
    this.composer.setSize(width, height);

    this.ink = new InkPass(this.scene, this.camera);
    this.lens = new LensBlur({ maxCoC: 24, nearScale: 1.2 });
    this.bloom = new BloomEffect({
      intensity: 0.5,
      luminanceThreshold: 1.0,
      luminanceSmoothing: 0.2,
      mipmapBlur: true,
      levels: 6,
      radius: 0.6,
    });
    const mip = (this.bloom as unknown as { mipmapBlurPass: { setSize: (w: number, h: number) => void } }).mipmapBlurPass;
    const origSetSize = mip.setSize.bind(mip);
    mip.setSize = (w: number, h: number) => origSetSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);

    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
    this.grade = new GradeEffect(GRADES.day, 1);
    const grainEnabled = options.grain ?? true;
    this.grain = new GrainEffect({ amount: grainEnabled ? (options.grainAmount ?? 0.022) : 0, cellPx: 1.5 });

    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (options.worldInk !== false) this.composer.addPass(this.ink);
    this.composer.addPass(new EffectPass(this.camera, this.lens.pre));
    this.composer.addPass(new EffectPass(this.camera, this.lens.main));
    // GrainEffect is now properly connected (after ToneMapping & Grade).
    this.composer.addPass(new EffectPass(this.camera, this.bloom, this.tone, this.grade, this.grain));
  }

  renderFrame(frame: number) {
    const t = frame / this.story.fps;
    const st = this.story.update(frame, t, this.camera, this.scene);

    this.camera.position.set(...st.cam.pos);
    this.lookV.set(...st.cam.look);
    this.camera.fov = st.cam.fov ?? 40;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.lookV);
    if (st.cam.roll) {
      this.camera.rotateZ((st.cam.roll * Math.PI) / 180);
    }
    this.camera.updateMatrixWorld();

    noInkFallback(this.scene);

    const dof = st.dof ?? { cInf: 0 };
    this.camera.getWorldDirection(this.fwd);
    if (dof.focus) this.fpt.set(...dof.focus);
    else this.fpt.copy(this.lookV);
    this.lens.focus = Math.max(0.3, this.fpt.sub(this.camera.position).dot(this.fwd));
    this.lens.cInf = dof.cInf;

    gradeFor(this.grade, st.light);
    // Deterministic per-frame seed (safe for partial re-renders).
    this.grain.seed = frame + 1;

    const bgCol = LIGHTS[st.light].hor;
    this.renderer.setClearColor(bgCol, 1);

    if (st.flash && st.flash > 0.01) {
      this.flashMat.opacity = st.flash;
      this.flashPlane.visible = true;
      this.camera.getWorldDirection(this.fwd);
      this.flashPlane.position.copy(this.camera.position).addScaledVector(this.fwd, 1.0);
      this.flashPlane.quaternion.copy(this.camera.quaternion);
    } else {
      this.flashPlane.visible = false;
    }

    this.composer.render();
  }
}

export function attachBrowserBridge(engine: L8novaEngine, story: L8novaScene) {
  (window as unknown as Record<string, unknown>).__L8NOVA__ = {
    width: story.width,
    height: story.height,
    fps: story.fps,
    totalFrames: story.totalFrames,
    ready: true,
    renderFrame: (f: number) => engine.renderFrame(f),
  };
}
