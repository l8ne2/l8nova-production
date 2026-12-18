// Procedural 3D world builder for L8nova (adapted from Core Engine build.ts & world.ts — zero external GLB dependencies).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { brick, rng, ctex, rep, facadeHD, roofHD, stoneHD, cobbleHD, grassHD, cloudHD, CLOUD_DAY, CLOUD_GOLD } from "./paint";
import { twoTone, untone, TONE, CHAR } from "./shade";
import { LIGHTS, LOOK, LightKey } from "./lights";
import { NOINK } from "./ink";
import { Pen, fxCloud } from "./toon";

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const mats = new Map<string, THREE.Material>();
export const lam = (key: string, make: () => THREE.MeshLambertMaterialParameters) => {
  let m = mats.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = twoTone(new THREE.MeshLambertMaterial(make()));
    mats.set(key, m);
  }
  return m;
};

const f32 = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return new THREE.Float32BufferAttribute(out, a.itemSize);
};

export const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u1 = 1, v1 = 1, u0 = 0, v0 = 0) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2));
  return g;
};

export const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  return g;
};

export const boxGeo = (min: THREE.Vector3, max: THREE.Vector3, tile = 0, bottom = false) => {
  const [x0, y0, z0] = [min.x, min.y, min.z];
  const [x1, y1, z1] = [max.x, max.y, max.z];
  const t = (a: number) => (tile ? a / tile : 1);
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  const faces = [
    quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), t(w), t(h)),
    quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), t(w), t(h)),
    quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), t(d), t(h)),
    quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), t(d), t(h)),
    quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), t(w), t(d)),
  ];
  if (bottom) faces.push(quad(V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), t(w), t(d)));
  return mergeGeometries(faces, false);
};

export class Batch {
  private g = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m?: THREE.Matrix4) {
    const src = geo.index ? geo.toNonIndexed() : geo;
    const x = new THREE.BufferGeometry();
    x.setAttribute("position", f32(src.attributes.position));
    if (src.attributes.normal) x.setAttribute("normal", f32(src.attributes.normal));
    else x.computeVertexNormals();
    x.setAttribute(
      "uv",
      src.attributes.uv
        ? f32(src.attributes.uv)
        : new THREE.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2)
    );
    if (m) x.applyMatrix4(m);
    const l = this.g.get(mat);
    if (l) l.push(x);
    else this.g.set(mat, [x]);
  }
  build(parent: THREE.Object3D, castShadow = true) {
    for (const [mat, list] of this.g) {
      const m = new THREE.Mesh(mergeGeometries(list, false), mat);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      parent.add(m);
    }
    this.g.clear();
  }
}

// ---------------- Procedural cartoon vegetation ----------------
export type VegKind = "round" | "fat" | "tall" | "cone" | "bush" | "hedge";
const LEAF = ["#5aa83c", "#4c9a37", "#69b545", "#55a243", "#3f8f3c"];
const leafTex = (i: number) =>
  ctex("leafHD" + i, 256, 128, (g, r) => {
    const base = new THREE.Color(LEAF[i]);
    const top = base.clone().offsetHSL(0.012, 0.03, 0.08);
    const bot = base.clone().offsetHSL(-0.015, 0.0, -0.08);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, "#" + top.getHexString());
    gr.addColorStop(0.42, "#" + base.getHexString());
    gr.addColorStop(1, "#" + bot.getHexString());
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 128);
    for (let k = 0; k < 46; k++) {
      const x = r() * 256;
      const y = 10 + r() * 108;
      const rad = 5 + r() * 9;
      const light = y < 64 ? r() < 0.7 : r() < 0.25;
      for (const ox of [-256, 0, 256]) {
        g.strokeStyle = light ? "rgba(225,255,170,0.22)" : "rgba(20,70,30,0.2)";
        g.lineWidth = 2.5;
        g.lineCap = "round";
        g.beginPath();
        g.arc(x + ox, y + rad * 0.6, rad, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
      }
    }
  });
const leafMat = (i: number) => lam("leafHD" + i, () => ({ map: leafTex(i) }));
const barkMat = () => lam("barkHD", () => ({ color: "#8f5d3b" }));
const vegGeo = new Map<string, THREE.BufferGeometry>();

const lobeGeo = (q: number) => {
  const k = "lobe" + q;
  let g = vegGeo.get(k);
  if (!g) {
    g = new THREE.SphereGeometry(1, [20, 14, 10][q], [14, 10, 7][q]);
    vegGeo.set(k, g);
  }
  return g;
};
const trunkGeo = () => {
  let g = vegGeo.get("trunk");
  if (!g) {
    g = new THREE.CylinderGeometry(0.6, 1, 1, 10, 1, true).translate(0, 0.5, 0);
    vegGeo.set("trunk", g);
  }
  return g;
};
const hedgeGeo = () => {
  let g = vegGeo.get("hedge");
  if (!g) {
    g = new THREE.BoxGeometry(1, 1, 1, 18, 10, 10);
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    const R = [0.106, 0.29, 0.385];
    const v = new THREE.Vector3();
    const e = new THREE.Vector3();
    const q = [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (let a = 0; a < 3; a++) {
        const c = v.getComponent(a);
        const lim = a === 1 && c < 0 ? 0.5 : 0.5 - R[a];
        q[a] = THREE.MathUtils.clamp(c, -lim, lim);
        e.setComponent(a, (c - q[a]) / R[a]);
      }
      const L = e.length();
      if (L < 1e-6) continue;
      e.divideScalar(L);
      p.setXYZ(i, q[0] + e.x * R[0], q[1] + e.y * R[1], q[2] + e.z * R[2]);
      const nn = new THREE.Vector3(e.x / R[0], e.y / R[1], e.z / R[2]).normalize();
      n.setXYZ(i, nn.x, nn.y, nn.z);
    }
    g.translate(0, 0.5, 0);
    vegGeo.set("hedge", g);
  }
  return g;
};
const yawQ = (a: number) => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a);

export const addVeg = (b: Batch, k: VegKind, x: number, y: number, z: number, h: number, seed: number, q = 0, yaw = 0) => {
  const r = rng((Math.abs(Math.floor(seed)) % 200000) + 7);
  const U = (a: number, c: number) => a + (c - a) * r();
  const leaf = leafMat(k === "cone" ? 4 : k === "hedge" ? 1 : Math.floor(r() * 4));
  const lobe = lobeGeo(q);
  const tyaw = yaw || r() * 6.28;
  const put = (px: number, py: number, pz: number, rad: number, sy = 0.9) =>
    b.add(lobe, leaf, new THREE.Matrix4().compose(V(x + px, y + py, z + pz), yawQ(r() * 6.28), V(rad, rad * sy, rad)));
  const trunk = (th: number, tr: number) =>
    b.add(trunkGeo(), barkMat(), new THREE.Matrix4().compose(V(x, y - 0.15, z), yawQ(tyaw), V(tr, th + 0.15, tr)));
  const ring = (n: number, dist: number, r0: number, r1: number, cy: number, dy: number) => {
    const a0 = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i * 6.28) / n + U(-0.35, 0.35);
      const dd = dist * U(0.85, 1.12);
      put(Math.cos(a) * dd, cy + U(-dy, dy), Math.sin(a) * dd, U(r0, r1));
    }
  };
  if (k === "round" || k === "fat") {
    const f = k === "fat";
    trunk((f ? 0.4 : 0.48) * h, 0.055 * h);
    const cy = (f ? 0.58 : 0.64) * h;
    put(0, cy, 0, (f ? 0.29 : 0.26) * h);
    ring(f ? 5 : 4, (f ? 0.22 : 0.18) * h, (f ? 0.19 : 0.17) * h, (f ? 0.23 : 0.21) * h, cy - 0.05 * h, 0.04 * h);
    put(U(-0.05, 0.05) * h, cy + (f ? 0.15 : 0.17) * h, U(-0.05, 0.05) * h, (f ? 0.19 : 0.17) * h);
  } else if (k === "tall") {
    trunk(0.34 * h, 0.045 * h);
    put(0, 0.47 * h, 0, 0.17 * h, 1.3);
    put(U(-0.03, 0.03) * h, 0.65 * h, U(-0.03, 0.03) * h, 0.15 * h, 1.3);
    put(0, 0.82 * h, 0, 0.11 * h, 1.25);
    ring(3, 0.1 * h, 0.1 * h, 0.12 * h, 0.55 * h, 0.06 * h);
  } else if (k === "cone") {
    trunk(0.2 * h, 0.05 * h);
    put(0, 0.3 * h, 0, 0.26 * h, 0.62);
    put(0, 0.5 * h, 0, 0.2 * h, 0.66);
    put(0, 0.68 * h, 0, 0.14 * h, 0.75);
    put(0, 0.84 * h, 0, 0.08 * h, 1.0);
  } else if (k === "bush") {
    put(0, 0.46 * h, 0, 0.5 * h);
    ring(3, 0.42 * h, 0.32 * h, 0.38 * h, 0.32 * h, 0.04 * h);
  } else {
    b.add(
      hedgeGeo(),
      leaf,
      new THREE.Matrix4().compose(V(x, y - 0.06, z), yawQ(yaw), V(3.3, h + 0.06, Math.max(0.9, h * 0.78)))
    );
  }
};

// ---------------- Procedural buildings & street props ----------------
export type HouseStyle = { wall: string; shutter: string; roof: string; timber?: boolean; brick?: boolean };
export const HOUSE_STYLES: HouseStyle[] = [
  { wall: "#ecdab2", shutter: "#3f6fb5", roof: "#d27a62" },
  { wall: "#d8a95f", shutter: "#2f6a43", roof: "#b8644f" },
  { wall: "#c47a5c", shutter: "#2f5f6a", roof: "#8f97a8" },
  { wall: "#efdcb8", shutter: "#2f5f6a", roof: "#c9775a", timber: true },
  { wall: "#ddbd78", shutter: "#5a3b2a", roof: "#d27a62" },
  { wall: "#cc9a6c", shutter: "#3f6fb5", roof: "#8e7aa0" },
  { wall: "#e2c49a", shutter: "#8c3b4a", roof: "#c9775a" },
  { wall: "#e3d2b8", shutter: "#2f6a43", roof: "#8f97a8", brick: true },
];

const UB = new THREE.BoxGeometry(1, 1, 1);
const ub = (b: Batch, mat: THREE.Material, m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  b.add(
    UB,
    mat,
    m.clone().multiply(new THREE.Matrix4().compose(V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), new THREE.Quaternion(), V(x1 - x0, y1 - y0, z1 - z0)))
  );

export const house = (b: Batch, x: number, z: number, yaw: number, w: number, d: number, h: number, si: number, y = 0) => {
  const st = HOUSE_STYLES[si % HOUSE_STYLES.length];
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  const front = lam(`hf${si}_${w}_${h}`, () => ({ map: facadeHD(`hf${si}_${w}_${h}`, w, h, { ...st, door: true }) }));
  const side = lam(`hs${si}_${h}`, () => ({ map: facadeHD(`hs${si}_${h}`, 8, h, st) }));
  const wall = lam("wall" + st.wall, () => ({ color: st.brick ? "#c8643f" : st.wall }));
  const roofMat = lam("roof" + st.roof, () => ({ map: roofHD(st.roof, st.roof === "#8f97a8"), side: THREE.DoubleSide }));
  const hw = w / 2;
  const hd = d / 2;
  const rh = d * 0.42;
  const o = 0.35;
  b.add(quad(V(-hw, 0, hd), V(hw, 0, hd), V(hw, h, hd), V(-hw, h, hd)), front, m);
  b.add(quad(V(hw, 0, -hd), V(-hw, 0, -hd), V(-hw, h, -hd), V(hw, h, -hd)), side, m);
  b.add(quad(V(-hw, 0, -hd), V(-hw, 0, hd), V(-hw, h, hd), V(-hw, h, -hd)), side, m);
  b.add(quad(V(hw, 0, hd), V(hw, 0, -hd), V(hw, h, -hd), V(hw, h, hd)), side, m);
  b.add(tri(V(-hw, h, -hd), V(-hw, h, hd), V(-hw, h + rh, 0)), wall, m);
  b.add(tri(V(hw, h, hd), V(hw, h, -hd), V(hw, h + rh, 0)), wall, m);
  const ru = (w + 2 * o) / 4;
  const rv = Math.hypot(hd + o, rh) / 4;
  b.add(quad(V(-hw - o, h - 0.25, hd + o), V(hw + o, h - 0.25, hd + o), V(hw + o, h + rh, 0), V(-hw - o, h + rh, 0), ru, rv), roofMat, m);
  b.add(quad(V(hw + o, h - 0.25, -hd - o), V(-hw - o, h - 0.25, -hd - o), V(-hw - o, h + rh, 0), V(hw + o, h + rh, 0), ru, rv), roofMat, m);
  const cx = hw * 0.45 * (si % 2 ? 1 : -1);
  b.add(boxGeo(V(cx - 0.4, h + rh * 0.3, -hd * 0.35 - 0.4), V(cx + 0.4, h + rh + 1.1, -hd * 0.35 + 0.4), 2), lam("chim", () => ({ map: rep(brick(), 1, 1) })), m);

  const tm = lam("trimStone", () => ({ color: "#efe3c8" }));
  const capM = lam("chimCap", () => ({ color: "#9a8778" }));
  const plinthM = lam("plinthHD", () => ({ map: stoneHD("copeHD") }));
  const floors = Math.max(1, Math.floor(h / 2.8));
  b.add(boxGeo(V(-hw - 0.07, -0.05, -hd - 0.07), V(hw + 0.07, 0.45, hd + 0.07), 2), plinthM, m);
  ub(b, tm, m, -hw - 0.12, hw + 0.12, h - 0.52, h - 0.25, hd, hd + 0.17);
  ub(b, tm, m, -hw - 0.12, hw + 0.12, h - 0.52, h - 0.25, -hd - 0.17, -hd);
  for (const s of [-1, 1]) ub(b, tm, m, s < 0 ? -hw - 0.17 : hw, s < 0 ? -hw : hw + 0.17, h - 0.52, h - 0.25, -hd - 0.12, hd + 0.12);

  const wins = (len: number, door: boolean, at: (u: number) => [number, number], out: [number, number]) => {
    const n = Math.max(1, Math.floor(len / 2.2));
    for (let fl = 0; fl < floors; fl++) {
      for (let i = 0; i < n; i++) {
        const [px, pz] = at((i + 0.5) / n);
        const yb = fl * 2.8 + 0.9;
        if (door && fl === 0 && i === Math.floor(n / 2)) {
          const along = (k: number) => [px + out[1] * k, pz - out[0] * k] as const;
          const [ax, az] = along(-0.82);
          const [bx, bz] = along(0.82);
          const [cx2, cz2] = along(-0.78);
          const [dx2, dz2] = along(0.78);
          ub(b, plinthM, m, Math.min(ax, bx, ax + out[0] * 0.5), Math.max(ax, bx, ax + out[0] * 0.5), 0, 0.2, Math.min(az, bz, az + out[1] * 0.5), Math.max(az, bz, az + out[1] * 0.5));
          ub(b, tm, m, Math.min(cx2, dx2, cx2 + out[0] * 0.34), Math.max(cx2, dx2, cx2 + out[0] * 0.34), 2.3, 2.44, Math.min(cz2, dz2, cz2 + out[1] * 0.34), Math.max(cz2, dz2, cz2 + out[1] * 0.34));
          continue;
        }
        for (const [y0, y1, dep, half] of [[yb - 0.2, yb - 0.08, 0.14, 0.6], [yb + 1.33, yb + 1.43, 0.08, 0.55]] as const) {
          const ax = px - out[1] * half;
          const az = pz + out[0] * half;
          const bx = px + out[1] * half;
          const bz = pz - out[0] * half;
          ub(b, tm, m, Math.min(ax, bx, ax + out[0] * dep), Math.max(ax, bx, ax + out[0] * dep), y0, y1, Math.min(az, bz, az + out[1] * dep), Math.max(az, bz, az + out[1] * dep));
        }
      }
    }
  };
  wins(w, true, (u) => [-hw + u * w, hd], [0, 1]);
  wins(8, false, (u) => [hw - u * w, -hd], [0, -1]);
  wins(8, false, (u) => [-hw, -hd + u * d], [-1, 0]);
  wins(8, false, (u) => [hw, hd - u * d], [1, 0]);

  const cz = -hd * 0.35;
  const top = h + rh + 1.1;
  ub(b, capM, m, cx - 0.52, cx + 0.52, top, top + 0.16, cz - 0.52, cz + 0.52);
  b.add(new THREE.CylinderGeometry(0.13, 0.16, 0.42, 10).translate(0, 0.21, 0), lam("chimPot", () => ({ color: "#b8684a" })), m.clone().multiply(new THREE.Matrix4().makeTranslation(cx, top + 0.16, cz)));
};

export const streetLamp = (b: Batch, x: number, y: number, z: number, h = 3.6, lit = true) => {
  const iron = lam("lampIron", () => ({ color: "#2d313b" }));
  const M = (px: number, py: number, pz: number) => new THREE.Matrix4().makeTranslation(x + px, y + py, z + pz);
  b.add(new THREE.CylinderGeometry(0.16, 0.24, 0.45, 10).translate(0, 0.225, 0), iron, M(0, 0, 0));
  b.add(new THREE.CylinderGeometry(0.055, 0.085, h - 0.8, 10).translate(0, (h - 0.8) / 2, 0), iron, M(0, 0.45, 0));
  b.add(new THREE.CylinderGeometry(0.22, 0.14, 0.42, 6).translate(0, 0.21, 0), lam("lampGlass", () => ({ color: lit ? "#ffe5a3" : "#b8cfe0", emissive: lit ? "#ffb84d" : "#000000", emissiveIntensity: lit ? 1.4 : 0 })), M(0, h - 0.35, 0));
  b.add(new THREE.ConeGeometry(0.28, 0.22, 6).translate(0, 0.11, 0), iron, M(0, h + 0.06, 0));
};

export const parkBench = (b: Batch, x: number, y: number, z: number, yaw = 0) => {
  const wood = lam("benchWood", () => ({ color: "#9c683d" }));
  const iron = lam("lampIron", () => ({ color: "#2d313b" }));
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  for (const sx of [-0.72, 0.72]) {
    ub(b, iron, m, sx - 0.05, sx + 0.05, 0, 0.44, -0.26, 0.26);
    ub(b, iron, m, sx - 0.05, sx + 0.05, 0.44, 0.92, -0.26, -0.18);
  }
  ub(b, wood, m, -0.88, 0.88, 0.42, 0.49, -0.22, 0.24);
  ub(b, wood, m, -0.88, 0.88, 0.62, 0.88, -0.24, -0.17);
};

export const cobbleMat = (rx = 6, ry = 6) => lam("cobbleGround_" + rx + "_" + ry, () => ({ map: rep(cobbleHD(), rx, ry) }));
export const grassMat = (rx = 10, ry = 10) => lam("grassGround_" + rx + "_" + ry, () => ({ map: rep(grassHD(), rx, ry) }));
export const stoneWallMat = (rx = 2, ry = 1) => lam("wallHD_" + rx + "_" + ry, () => ({ map: rep(stoneHD("wallHD"), rx, ry) }));

// ---------------- Sky, Sun, Clouds & Lighting ----------------
export function createSkyDome(light: LightKey): { mesh: THREE.Mesh; uniforms: { uCols: { value: THREE.Color[] }; uElevs: { value: number[] } } } {
  const look = LOOK[light];
  const uCols = look.sky.c.map((c) => untone(c));
  const uElevs = look.sky.e.map((d) => Math.sin((d * Math.PI) / 180));
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uCols: { value: uCols },
      uElevs: { value: uElevs },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCols[5];
      uniform float uElevs[5];
      varying vec3 vDir;
      void main() {
        float y = clamp(vDir.y, 0.0, 1.0);
        vec3 col = uCols[0];
        col = mix(col, uCols[1], smoothstep(uElevs[0], uElevs[1], y));
        col = mix(col, uCols[2], smoothstep(uElevs[1], uElevs[2], y));
        col = mix(col, uCols[3], smoothstep(uElevs[2], uElevs[3], y));
        col = mix(col, uCols[4], smoothstep(uElevs[3], uElevs[4], y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(650, 32, 20), mat);
  mesh.layers.set(NOINK);
  mesh.frustumCulled = false;
  return { mesh, uniforms: mat.uniforms as { uCols: { value: THREE.Color[] }; uElevs: { value: number[] } } };
}

export function createCloudLayer(root: THREE.Object3D, light: LightKey, count = 8, radius = 260) {
  const pal = light === "golden" ? CLOUD_GOLD : CLOUD_DAY;
  const clouds: THREE.Mesh[] = [];
  for (let i = 0; i < count; i++) {
    const tex = cloudHD(i + 1, pal);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(54, 27), mat);
    const a = (i / count) * Math.PI * 2 + 0.35;
    m.position.set(Math.cos(a) * radius, 42 + (i % 3) * 14, Math.sin(a) * radius);
    m.lookAt(0, m.position.y, 0);
    m.layers.set(NOINK);
    root.add(m);
    clouds.push(m);
  }
  return clouds;
}

export function createSunDisc(root: THREE.Object3D, light: LightKey) {
  const P = LIGHTS[light];
  if (P.sunDisc === "#000000") return null;
  const tex = ctex("sunHalo", 256, 256, (g) => {
    const im = g.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const u = Math.hypot(x - 127.5, y - 127.5) / 128;
        const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
        const idx = (y * 256 + x) * 4;
        im.data[idx] = im.data[idx + 1] = im.data[idx + 2] = 255;
        im.data[idx + 3] = Math.round(255 * Math.min(1, a));
      }
    }
    g.putImageData(im, 0, 0);
  });
  const col = untone(P.sunDisc);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: col.multiplyScalar(1.35), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(75, 75), mat);
  m.layers.set(NOINK);
  root.add(m);
  return m;
}

export function applyLighting(
  scene: THREE.Scene,
  sun: THREE.DirectionalLight,
  hemi: THREE.HemisphereLight,
  light: LightKey,
  camPos: THREE.Vector3,
  camLook: THREE.Vector3,
  sunDisc: THREE.Mesh | null = null
) {
  const P = LIGHTS[light];
  const L = LOOK[light];
  TONE.uLitCol.value.set(...P.lit);
  TONE.uShadeCol.value.set(...P.shade);
  TONE.uShadeLift.value.set(...P.lift);
  TONE.uLambert.value = P.lambert;
  TONE.uSideK.value = P.sideK;
  TONE.uTerm.value = P.term;
  TONE.uBounce.value.set(...L.bounce);
  TONE.uSat.value = L.sat;

  CHAR.uCharTint.value.set(...P.charTint);
  CHAR.uCharShade.value = P.charShade;
  CHAR.uGrad.value = P.charGrad;
  CHAR.uBodyGrad.value = P.bodyGrad;
  CHAR.uSideTint.value.set(...P.sideTint);

  const fwd = camLook.clone().sub(camPos).setY(0);
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();
  const baseYaw = Math.atan2(fwd.x, fwd.z);
  const az = baseYaw + (P.az * Math.PI) / 180;
  const el = (P.el * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();

  sun.target.position.copy(camLook);
  sun.target.updateMatrixWorld();
  sun.position.copy(sun.target.position).addScaledVector(dir, 60);
  sun.color.set(P.sunCol);
  sun.intensity = P.sunI;
  sun.shadow.bias = P.bias;
  sun.shadow.normalBias = P.normalBias;

  hemi.color.set(P.sky);
  hemi.groundColor.set(P.ground);
  hemi.intensity = P.hemiI;

  const fogCol = untone(P.fog);
  scene.fog = new THREE.Fog(fogCol, P.fogNear, P.fogFar);

  if (sunDisc) {
    sunDisc.visible = P.sunDisc !== "#000000";
    if (sunDisc.visible) {
      sunDisc.position.copy(camPos).addScaledVector(dir, 420);
      sunDisc.lookAt(camPos);
    }
  }
  return dir;
}

export function setSkyLight(sky: { uniforms: { uCols: { value: THREE.Color[] }; uElevs: { value: number[] } } }, light: LightKey) {
  const look = LOOK[light];
  sky.uniforms.uCols.value = look.sky.c.map((c) => untone(c));
  sky.uniforms.uElevs.value = look.sky.e.map((d) => Math.sin((d * Math.PI) / 180));
}

// ---------------- Readable Signs & Procedural Hero Sets ----------------
export function signBoard(text: string, w = 3.2, h = 0.72, bg = "#f6ecd2", fg = "#2a1c22", border = "#5a3a28"): THREE.Mesh {
  const pw = Math.round(w * 160);
  const ph = Math.round(h * 160);
  const tex = ctex(`sign_${text}_${bg}_${fg}`, pw, ph, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, pw, ph);
    g.strokeStyle = border;
    g.lineWidth = Math.max(8, ph * 0.1);
    g.strokeRect(4, 4, pw - 8, ph - 8);
    g.fillStyle = fg;
    g.font = `bold ${Math.round(ph * 0.52)}px Arial, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, pw / 2, ph / 2 + 2);
  });
  // Unlit display-referred sign face so side sunlight never makes text unreadable
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [
    lam("signSide", () => ({ color: border })),
    lam("signSide", () => ({ color: border })),
    lam("signSide", () => ({ color: border })),
    lam("signSide", () => ({ color: border })),
    mat,
    mat,
  ]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export type ClockController = {
  group: THREE.Group;
  setTime: (hours: number, minutes: number) => void;
};

export function createClockFace(radius = 1.45): { group: THREE.Group; setTime: (hours: number, minutes: number) => void } {
  const grp = new THREE.Group();
  const faceTex = ctex("clockDialHD", 512, 512, (g) => {
    g.fillStyle = "#faf3e3";
    g.beginPath();
    g.arc(256, 256, 244, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#261c24";
    g.lineWidth = 18;
    g.stroke();
    g.strokeStyle = "#c99b42";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(256, 256, 218, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const r0 = i % 3 === 0 ? 168 : 182;
      g.strokeStyle = "#261c24";
      g.lineWidth = i % 3 === 0 ? 14 : 8;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(256 + r0 * Math.cos(a), 256 + r0 * Math.sin(a));
      g.lineTo(256 + 206 * Math.cos(a), 256 + 206 * Math.sin(a));
      g.stroke();
    }
  });
  const dial = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), new THREE.MeshBasicMaterial({ map: faceTex }));
  grp.add(dial);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.1, 10, 36), lam("clockRim", () => ({ color: "#4d382c" })));
  grp.add(rim);

  const handMat = new THREE.MeshBasicMaterial({ color: "#1d151d" });
  const hPivot = new THREE.Group();
  const hMesh = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.085, radius * 0.52, 0.05), handMat);
  hMesh.position.y = radius * 0.22;
  hPivot.position.z = 0.04;
  hPivot.add(hMesh);
  grp.add(hPivot);

  const mPivot = new THREE.Group();
  const mMesh = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.06, radius * 0.76, 0.05), handMat);
  mMesh.position.y = radius * 0.34;
  mPivot.position.z = 0.06;
  mPivot.add(mMesh);
  grp.add(mPivot);

  const pin = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.08, radius * 0.08, 0.09, 12).rotateX(Math.PI / 2), lam("clockGold", () => ({ color: "#d4a644" })));
  pin.position.z = 0.07;
  grp.add(pin);

  const setTime = (hours: number, minutes: number) => {
    const mAngle = -((minutes / 60) * Math.PI * 2);
    const hAngle = -((((hours % 12) + minutes / 60) / 12) * Math.PI * 2);
    mPivot.rotation.z = mAngle;
    hPivot.rotation.z = hAngle;
  };
  setTime(7, 0);
  return { group: grp, setTime };
}

export function buildClockTower(root: THREE.Object3D, x: number, z: number): ClockController {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  const b = new Batch();
  const stoneM = lam("towerStone", () => ({ map: rep(stoneHD("towerHD"), 1.2, 2.2) }));
  const trimM = lam("trimStone", () => ({ color: "#efe3c8" }));
  const roofM = lam("towerRoof", () => ({ map: roofHD("#3f506e", true) }));
  const woodM = lam("towerDoorWood", () => ({ color: "#6e4226" }));

  // Base plinth, shaft, upper belfry, open balcony ledge
  b.add(boxGeo(V(-2.4, 0, -2.4), V(2.4, 1.2, 2.4), 2), lam("plinthHD", () => ({ map: stoneHD("copeHD") })));
  b.add(boxGeo(V(-2.0, 1.2, -2.0), V(2.0, 11.4, 2.0), 2), stoneM);
  b.add(boxGeo(V(-2.35, 11.4, -2.35), V(2.35, 11.8, 2.35), 2), trimM); // balcony floor
  b.add(boxGeo(V(-2.3, 11.8, 2.15), V(2.3, 12.05, 2.32), 2), trimM); // low balcony curb so seated/standing characters stay visible
  b.add(boxGeo(V(-1.95, 11.8, -1.95), V(1.95, 16.4, 1.95), 2), stoneM);
  b.add(boxGeo(V(-2.2, 16.3, -2.2), V(2.2, 16.7, 2.2), 2), trimM);
  // Spire roof
  b.add(new THREE.ConeGeometry(2.85, 4.8, 4).rotateY(Math.PI / 4).translate(0, 19.1, 0), roofM);
  // Front arched-style heavy wooden door
  b.add(boxGeo(V(-0.85, 0, 1.95), V(0.85, 2.55, 2.15), 1), woodM);
  b.build(grp, true);

  // Main clock dial on the front (+z) face at y = 14.3
  const dial = createClockFace(1.38);
  dial.group.position.set(0, 14.3, 2.02);
  grp.add(dial.group);

  root.add(grp);
  return { group: grp, setTime: dial.setTime };
}

export function buildWorkshopRoom(root: THREE.Object3D, origin: THREE.Vector3) {
  const grp = new THREE.Group();
  grp.position.copy(origin);
  const b = new Batch();
  const floorM = lam("roomFloor", () => ({ color: "#8c5c38" }));
  const wallM = lam("roomWall", () => ({ color: "#e8d5b2" }));
  const wainsM = lam("roomWains", () => ({ color: "#6e462b" }));
  const tableM = lam("roomTable", () => ({ color: "#9e663b" }));
  const croissM = lam("croissant3D", () => ({ color: "#df9438" }));
  const plateM = lam("plate3D", () => ({ color: "#f6f2e8" }));
  const cupM = lam("cup3D", () => ({ color: "#f2ece1" }));

  // Floor & walls (leaving front +z open for camera)
  b.add(boxGeo(V(-5, -0.2, -5), V(5, 0, 5), 2), floorM);
  b.add(boxGeo(V(-5, 0, -5), V(-4.7, 5, 5), 2), wallM); // left wall
  b.add(boxGeo(V(4.7, 0, -5), V(5, 5, 5), 2), wallM); // right wall
  // Back wall with a window opening in center (x: -1.3..1.3, y: 1.5..3.5)
  b.add(boxGeo(V(-5, 0, -5), V(5, 1.5, -4.7), 2), wainsM);
  b.add(boxGeo(V(-5, 1.5, -5), V(-1.3, 5, -4.7), 2), wallM);
  b.add(boxGeo(V(1.3, 1.5, -5), V(5, 5, -4.7), 2), wallM);
  b.add(boxGeo(V(-1.3, 3.5, -5), V(1.3, 5, -4.7), 2), wallM);
  // Window frame bars
  b.add(boxGeo(V(-1.35, 1.45, -4.75), V(1.35, 1.6, -4.6), 1), wainsM);
  b.add(boxGeo(V(-0.04, 1.5, -4.72), V(0.04, 3.5, -4.64), 1), wainsM);
  b.add(boxGeo(V(-1.3, 2.46, -4.72), V(1.3, 2.54, -4.64), 1), wainsM);

  // Wooden breakfast/work table on the right (x: 0.4..2.8, z: -1.4..0.2)
  b.add(boxGeo(V(0.4, 0.85, -1.5), V(2.8, 0.98, 0.2), 1), tableM);
  for (const lx of [0.55, 2.65]) for (const lz of [-1.35, 0.05]) b.add(boxGeo(V(lx - 0.07, 0, lz - 0.07), V(lx + 0.07, 0.85, lz + 0.07), 1), wainsM);

  // Plate & 3 golden 3D croissants on table
  b.add(new THREE.CylinderGeometry(0.42, 0.34, 0.06, 20).translate(1.45, 1.01, -0.55), plateM);
  for (const [cx, cz, ry] of [[1.32, -0.62, 0.4], [1.58, -0.52, -0.5], [1.44, -0.4, 1.1]]) {
    b.add(new THREE.TorusGeometry(0.11, 0.055, 8, 14, Math.PI * 1.15).rotateX(Math.PI / 2).rotateY(ry).translate(cx, 1.07, cz), croissM);
  }
  // Coffee mug
  b.add(new THREE.CylinderGeometry(0.11, 0.09, 0.2, 14).translate(2.15, 1.08, -0.7), cupM);

  // Hanging lamp above
  b.add(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8).translate(0.5, 4.25, -1.2), lam("lampIron", () => ({ color: "#2d313b" })));
  b.add(new THREE.ConeGeometry(0.45, 0.3, 14).translate(0.5, 3.45, -1.2), lam("lampShade", () => ({ color: "#d68d4a" })));
  b.add(new THREE.SphereGeometry(0.14, 10, 8).translate(0.5, 3.3, -1.2), lam("bulbGlow", () => ({ color: "#fff0b8", emissive: "#ffd066", emissiveIntensity: 1.8 })));

  b.build(grp, true);

  // Wall clock fixed at 7:20 on back-left wall
  const wallClock = createClockFace(0.55);
  wallClock.setTime(7, 20);
  wallClock.group.position.set(-2.6, 2.75, -4.62);
  grp.add(wallClock.group);

  // Distant miniature clocktower visible cleanly outside the back window
  const miniTower = buildClockTower(grp, 0.8, -28.0);
  miniTower.group.scale.setScalar(0.55);
  miniTower.setTime(7, 20);

  root.add(grp);
  return grp;
}

export function buildTrainStation(root: THREE.Object3D, origin: THREE.Vector3): { train: THREE.Group; clock: ClockController } {
  const grp = new THREE.Group();
  grp.position.copy(origin);
  const b = new Batch();
  const stoneM = lam("stPlat", () => ({ map: rep(stoneHD("wallHD"), 4, 1) }));
  const cobble = cobbleMat(8, 3);
  const railM = lam("railIron", () => ({ color: "#4e5563" }));
  const tieM = lam("railWood", () => ({ color: "#5e3e27" }));
  const brickM = lam("stBrick", () => ({ map: rep(brick(), 2, 2) }));
  const roofM = lam("stRoof", () => ({ map: roofHD("#3f506e", true) }));

  // Gravel bed & platform
  b.add(boxGeo(V(-30, -0.5, -20), V(50, -0.05, 20), 4), lam("gravel", () => ({ color: "#8c7d68" })));
  b.add(boxGeo(V(-18, -0.05, 1.4), V(18, 0.65, 12), 4), cobble);
  b.add(boxGeo(V(-18, -0.05, 1.15), V(18, 0.68, 1.42), 2), stoneM);
  // Shelter pavilion on platform (set slightly back at z=4.6..9.4 so front platform z=1.4..4.6 stays clear of posts)
  b.add(boxGeo(V(-6, 0.65, 5.4), V(6, 4.4, 9.4), 2), brickM);
  b.add(boxGeo(V(-6.6, 4.3, 4.0), V(6.6, 4.65, 9.8), 2), roofM);
  for (const px of [-5.2, 5.2]) b.add(boxGeo(V(px - 0.12, 0.65, 4.2), V(px + 0.12, 4.35, 4.44), 1), railM);

  // Steel rails along x axis at z = -1.2 and z = +0.2
  for (const rz of [-1.3, 0.2]) b.add(boxGeo(V(-35, 0.05, rz - 0.06), V(55, 0.16, rz + 0.06), 2), railM);
  for (let tx = -34; tx <= 54; tx += 0.9) b.add(boxGeo(V(tx - 0.14, -0.02, -1.75), V(tx + 0.14, 0.06, 0.65), 1), tieM);

  // Trees behind the track
  addVeg(b, "round", -8, 0, -7, 6.2, 91, 0);
  addVeg(b, "tall", 4, 0, -9, 7.5, 92, 0);
  addVeg(b, "fat", 16, 0, -8, 6.4, 93, 0);
  addVeg(b, "cone", -18, 0, -8, 6.8, 94, 0);
  streetLamp(b, -4.5, 0.65, 2.2, 3.4, false);
  streetLamp(b, 5.5, 0.65, 2.2, 3.4, false);
  b.build(grp, true);

  const sign = signBoard("GARE · 8h00", 3.4, 0.72, "#243b61", "#f8f1dc", "#d6b25c");
  sign.position.set(0, 4.15, 4.02);
  grp.add(sign);

  const platClock = createClockFace(0.62);
  platClock.setTime(7, 58);
  platClock.group.position.set(3.2, 3.0, 5.15);
  grp.add(platClock.group);

  // Animated steam locomotive + 2 passenger cars
  const train = new THREE.Group();
  const tb = new Batch();
  const locoRed = lam("locoRed", () => ({ color: "#b83c35" }));
  const locoDark = lam("locoDark", () => ({ color: "#282c36" }));
  const locoGold = lam("locoGold", () => ({ color: "#d6a43c" }));
  const carGreen = lam("carGreen", () => ({ color: "#3d6b4f" }));
  const carCream = lam("carCream", () => ({ color: "#efe3c6" }));

  // Locomotive facing +x
  tb.add(boxGeo(V(-3.4, 0.55, -1.45), V(2.8, 1.05, 0.35), 1), locoDark);
  tb.add(new THREE.CylinderGeometry(0.92, 0.92, 3.8, 18).rotateZ(Math.PI / 2).translate(0.5, 2.0, -0.55), locoDark);
  tb.add(boxGeo(V(-3.2, 1.05, -1.4), V(-1.4, 3.45, 0.3), 1), locoRed);
  tb.add(boxGeo(V(-3.35, 3.45, -1.55), V(-1.25, 3.68, 0.45), 1), locoDark);
  tb.add(new THREE.CylinderGeometry(0.28, 0.22, 1.15, 12).translate(1.8, 3.2, -0.55), locoDark); // smokestack
  tb.add(new THREE.SphereGeometry(0.24, 12, 10).translate(2.45, 2.0, -0.55), locoGold);
  for (const wx of [-2.4, -0.8, 0.6, 1.9]) {
    for (const wz of [-1.48, 0.38]) {
      tb.add(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 16).rotateX(Math.PI / 2).translate(wx, 0.55, wz), locoRed);
    }
  }
  // 2 passenger carriages behind (-x)
  for (let c = 0; c < 2; c++) {
    const ox = -7.6 - c * 7.2;
    tb.add(boxGeo(V(ox - 3.2, 0.55, -1.45), V(ox + 3.2, 0.95, 0.35), 1), locoDark);
    tb.add(boxGeo(V(ox - 3.1, 0.95, -1.4), V(ox + 3.1, 2.25, 0.3), 1), carGreen);
    tb.add(boxGeo(V(ox - 3.1, 2.25, -1.4), V(ox + 3.1, 3.15, 0.3), 1), carCream);
    tb.add(boxGeo(V(ox - 3.25, 3.15, -1.55), V(ox + 3.25, 3.45, 0.45), 1), locoDark);
    for (const wx of [ox - 2.1, ox + 2.1]) {
      for (const wz of [-1.48, 0.38]) {
        tb.add(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 14).rotateX(Math.PI / 2).translate(wx, 0.48, wz), locoDark);
      }
    }
  }
  tb.build(train, true);
  grp.add(train);

  root.add(grp);
  return { train, clock: { group: grp, setTime: platClock.setTime } };
}

export function buildPadlockDoor(root: THREE.Object3D, origin: THREE.Vector3): { lock: THREE.Group } {
  const grp = new THREE.Group();
  grp.position.copy(origin);
  const b = new Batch();
  const stoneM = lam("doorStone", () => ({ map: rep(stoneHD("towerHD"), 1, 1) }));
  const woodM = lam("doorWoodHD", () => ({ color: "#754728" }));
  const ironM = lam("lampIron", () => ({ color: "#2d313b" }));

  b.add(boxGeo(V(-3.2, 0, -0.4), V(3.2, 5.2, 0.0), 2), stoneM);
  b.add(boxGeo(V(-1.35, 0, -0.05), V(1.35, 3.55, 0.16), 1), woodM);
  b.add(boxGeo(V(-1.38, 0.9, 0.14), V(1.38, 1.12, 0.22), 1), ironM);
  b.add(boxGeo(V(-1.38, 2.4, 0.14), V(1.38, 2.62, 0.22), 1), ironM);
  b.add(new THREE.TorusGeometry(0.22, 0.04, 8, 16).translate(0.7, 1.55, 0.22), ironM);
  b.build(grp, true);

  const lock = new THREE.Group();
  lock.position.set(0.7, 1.32, 0.3);
  const lb = new Batch();
  const brass = lam("padlockBrass", () => ({ color: "#e5b942" }));
  const steel = lam("padlockSteel", () => ({ color: "#b6bec8" }));
  lb.add(boxGeo(V(-0.24, -0.32, -0.09), V(0.24, 0.12, 0.09), 1), brass);
  lb.add(new THREE.TorusGeometry(0.15, 0.042, 8, 18, Math.PI).translate(0, 0.12, 0), steel);
  lb.build(lock, true);
  grp.add(lock);

  root.add(grp);
  return { lock };
}
