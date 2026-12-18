// Reusable 2D-character-in-3D-world sprite pool (generalized from Core Engine cast.ts).
import * as THREE from "three";
import { Pen, bodyFront, bodySide, fxContact, fxShadow, Outfit, Expr, FrontOpts, SideOpts } from "./toon";
import { LIGHTS, LightKey } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };

const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { cv, tex, w, h };
};

export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) {
      const l = want.get(r.key);
      if (l) l.push(r);
      else want.set(r.key, [r]);
    }
    for (const [key, e] of this.live) {
      if (!want.has(key)) {
        this.live.delete(key);
        this.free.push(e);
      }
    }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0];
        const i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, e.w, e.h);
        g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

const blank = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  return new THREE.CanvasTexture(c);
})();

export const SU = 0.00216;
const BODY = (() => {
  const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU);
  g.translate(0, (975 - 500) * SU, 0);
  return g;
})();
const CARD = new THREE.PlaneGeometry(1, 1);

export class Actor {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  dmat: THREE.MeshDepthMaterial;
  r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920;
    };
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ";
    this.mesh.renderOrder = 1;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind() {
    const t = this.r?.tex;
    if (t) {
      this.mat.map = t;
      this.dmat.map = t;
    }
  }
}

export class Fx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  soft: THREE.MeshBasicMaterial;
  blob: THREE.MeshBasicMaterial;
  r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) {
    this.mesh.material = soft ? this.soft : this.mat;
  }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) {
        t.generateMipmaps = false;
        t.minFilter = THREE.LinearFilter;
        t.needsUpdate = true;
      }
      this.blob.map = t;
      this.mesh.material = this.blob;
      this.mesh.renderOrder = 0.5;
    } else {
      this.mat.map = t;
      this.soft.map = t;
      this.mesh.renderOrder = 0;
    }
  }
}

export type Place = {
  key: string;
  draw: (p: Pen) => void;
  x: number;
  y: number;
  z: number;
  scale?: number;
  mirror?: boolean;
  yaw?: number;
  roll?: number;
  size: [number, number, number];
};

export type FxPlace = {
  key: string;
  cw: number;
  ch: number;
  draw: (p: Pen) => void;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  flat?: boolean;
  rot?: number;
  soft?: boolean;
};

export type Stage = { places: Place[]; fx: FxPlace[] };

const hh = (i: number, s = 0) => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const q = (v: number, n = 120) => Math.round(v * n) / n;
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

const LID = [0.5, 1, 1, 0.5];
export const lidAt = (t: number, fps: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * fps);
  for (const ts of swaps) {
    const k = f - Math.round((ts - 2 / fps) * fps) + 1;
    if (k >= 0 && k < 4) return LID[k];
  }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13));
  }
  return 0;
};

export const viewOf = (camPos: THREE.Vector3, camRight: THREE.Vector3, x: number, z: number, dx: number, dz: number) => {
  const tx = camPos.x - x;
  const tz = camPos.z - z;
  const tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * camRight.x + dz * camRight.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

const light2D = (sunDir: THREE.Vector3, camRight: THREE.Vector3, mirror: boolean) => {
  const sx = sunDir.dot(camRight) * (mirror ? -1 : 1);
  const sy = -sunDir.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const toSrgb = (v: number) => {
  const c = clamp01(v);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
};
const hexOf = (c: [number, number, number], k = 1) =>
  "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");

export const addGroundShadow = (out: Stage, x: number, y: number, z: number, sunDir: THREE.Vector3, lightKey: LightKey, sc = 1) => {
  const hl = Math.hypot(sunDir.x, sunDir.z) || 1;
  const ox = -sunDir.x / hl;
  const oz = -sunDir.z / hl;
  const rot = Math.atan2(-ox, -oz);
  if (lightKey === "day" || lightKey === "golden") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, sunDir.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.5 / Math.tan(el))) * sc;
    const h = len + 0.55 * sc;
    const c = 0.3 * h;
    const tc = hexOf([0.42, 0.44, 0.62], 1);
    out.fx.push({
      key: `blob|shadow|${tc}`,
      cw: 128,
      ch: 256,
      draw: (p) => fxShadow(p, tc),
      x: x + ox * c,
      y: y + 0.018,
      z: z + oz * c,
      w: 0.72 * sc,
      h,
      flat: true,
      rot,
    });
  }
  const cc = hexOf(LIGHTS[lightKey].blob, 1);
  out.fx.push({
    key: `blob|contact|${cc}`,
    cw: 128,
    ch: 128,
    draw: (p) => fxContact(p, cc),
    x: x + ox * 0.03 * sc,
    y: y + 0.022,
    z: z + oz * 0.03 * sc,
    w: 0.52 * sc,
    h: 0.4 * sc,
    flat: true,
    rot,
  });
};

export type CharacterSpec = {
  id: string;
  seed: number;
  outfit: Outfit;
  x: number;
  y: number;
  z: number;
  dirX?: number;
  dirZ?: number;
  scale?: number;
  forceSide?: boolean;
  expr?: Expr;
  front?: Omit<FrontOpts, "expr" | "light" | "seed">;
  side?: Omit<SideOpts, "expr" | "light" | "seed">;
  shadow?: boolean;
};

export function placeCharacter(
  out: Stage,
  spec: CharacterSpec,
  camPos: THREE.Vector3,
  camRight: THREE.Vector3,
  sunDir: THREE.Vector3,
  lightKey: LightKey,
  t: number,
  fps: number
) {
  const sc = spec.scale ?? 1;
  const d = camPos.distanceTo(new THREE.Vector3(spec.x, spec.y + 1.2, spec.z)) / sc;
  const [w, h, k] = tier(d);
  const dx = spec.dirX ?? 0;
  const dz = spec.dirZ ?? 1;
  const v = viewOf(camPos, camRight, spec.x, spec.z, dx, dz);
  const side = spec.forceSide ?? v.side;
  const mirror = side && v.mirror;
  const light = light2D(sunDir, camRight, mirror);
  const blink = lidAt(t, fps, spec.seed);
  const expr = spec.expr ?? "neutral";
  const fo: FrontOpts = { expr, blink, light, seed: spec.seed, ...(spec.front ?? {}) };
  const so: SideOpts = { expr, blink, light, seed: spec.seed, stride: v.fs, ...(spec.side ?? {}) };
  const fkey = (o: object) => JSON.stringify(o, (_k, val) => (typeof val === "number" ? q(val) : val));
  const key = side ? `S|${spec.id}|${fkey(so)}` : `F|${spec.id}|${fkey(fo)}`;

  out.places.push({
    key,
    x: spec.x,
    y: spec.y,
    z: spec.z,
    scale: sc,
    mirror,
    draw: (p) => (side ? bodySide(p, spec.outfit, so) : bodyFront(p, spec.outfit, fo)),
    size: [w, h, k],
  });
  if (spec.shadow !== false) {
    addGroundShadow(out, spec.x, spec.y, spec.z, sunDir, lightKey, sc);
  }
}

export class CastRenderer {
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxList: Fx[] = [];
  private root: THREE.Object3D;

  constructor(root: THREE.Object3D) {
    this.root = root;
  }

  renderStage(stage: Stage, camPos: THREE.Vector3, actorShadow: boolean) {
    while (this.actors.length < stage.places.length) this.actors.push(new Actor(this.root));
    while (this.fxList.length < stage.fx.length) this.fxList.push(new Fx(this.root));

    for (let i = 0; i < stage.places.length; i++) {
      const p = stage.places[i];
      const a = this.actors[i];
      a.r = this.pool.req(p.key, p.size[0], p.size[1], p.size[2], p.draw);
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(camPos.x - p.x, camPos.z - p.z), p.roll ?? 0);
      const sc = p.scale ?? 1;
      a.mesh.scale.set(p.mirror ? -sc : sc, sc, sc);
      a.mesh.castShadow = actorShadow;
      a.mesh.visible = true;
    }
    for (let i = stage.places.length; i < this.actors.length; i++) this.actors[i].mesh.visible = false;

    for (let i = 0; i < stage.fx.length; i++) {
      const f = stage.fx[i];
      const x = this.fxList[i];
      x.r = this.pool.req(f.key, f.cw, f.ch, 1, f.draw);
      x.use(!!f.soft);
      x.mesh.position.set(f.x, f.y, f.z);
      if (f.flat) x.mesh.rotation.set(-Math.PI / 2, 0, f.rot ?? 0, "YXZ");
      else x.mesh.rotation.set(0, Math.atan2(camPos.x - f.x, camPos.z - f.z), f.rot ?? 0, "YXZ");
      x.mesh.scale.set(f.w, f.h, 1);
      x.mesh.visible = true;
    }
    for (let i = stage.fx.length; i < this.fxList.length; i++) this.fxList[i].mesh.visible = false;

    this.pool.flush();
    for (let i = 0; i < stage.places.length; i++) this.actors[i].bind();
    for (let i = 0; i < stage.fx.length; i++) this.fxList[i].bind();
  }
}
