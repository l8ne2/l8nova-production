// Le contre-feu des pompiers (backburning) — L8NOVA v4.2 (52.36 s = 1571 frames @ 30 FPS)
// Synced verbatim to words.json (speech 0.00 -> 51.92 s + 0.44 s hold).
// Features:
// - SmoothSplineCameraRig (PCHIP + lissage gaussien + roulis/bank° + cuts francs entre décors + metrics anti-saccade).
// - Feu procédural GLSL fBM (rouge profond -> orange vif -> or chaud, zéro zone blanche brûlée, braises, fumée).
// - Dense real .glb props from public/kits/ (firetruck, village buildings, shrubs, logs) with maxDim clamp.
// - 3 targeted hero interactions:
//   1) Tactical firefighter (yellow) walking with a lit flaming torch, laying down the growing black firebreak strip.
//   2) Rival chief (red) beside firetruck.glb spraying an animated blue water arc that cuts to zero at 29.32 s.
//   3) 3D Domino Analogy (44.28-47.88 s): dominoes 1-5 tip sequentially into the missing gap (#6); 7-11 stay standing!
import * as THREE from "three";
import { L8novaEngine, L8novaScene, attachBrowserBridge, FrameState } from "../core/engine";
import { movingHold } from "../core/camera-rig";
import { SmoothSplineCameraRig, SmoothShotDef } from "../core/smooth-camera";
import { createSkyDome, setSkyLight, createSunDisc, applyLighting } from "../core/world-kit";
import { CastRenderer, Stage, placeCharacter } from "../core/cast-pool";
import { createOutfit } from "../core/characters";
import { LightKey } from "../core/lights";
import { Outfit, fxStars, fxBurst, fxRing, fxPuff, fxBulb } from "../core/toon";
import { walkPath, popReact } from "../core/acting";
import { loadToonGlb } from "../core/glb-loader";

const FPS = 30;
const TOTAL_FRAMES = 1571; // 52.36 s

// ---- Cast ----
const TACTICAL: Outfit = createOutfit({
  jacket: "#f2b824",
  pants: "#27303d",
  boots: "#19181f",
  hair: "#4c3224",
  skin: "#ffe9d6",
  buttons: "#2c3442",
});

const RIVAL: Outfit = createOutfit({
  jacket: "#d93f34",
  pants: "#222936",
  boots: "#18171c",
  hat: "hair",
  hair: "#242228",
  skin: "#f5d3ba",
  buttons: "#ffd452",
  build: "stout",
});

const MAYOR: Outfit = createOutfit({
  jacket: "#2c548a",
  pants: "#1d2738",
  boots: "#191820",
  hat: "hair",
  hair: "#9aa3b2",
  skin: "#fff0de",
  buttons: "#f7e188",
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

function grassTex(rx = 8, ry = 8): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#5c9e47"; g.fillRect(0, 0, 256, 256);
  let s = 33;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 650; i++) {
    g.fillStyle = i % 2 === 0 ? "#6eb055" : "#4b8739";
    g.fillRect(r() * 256, r() * 256, 6, 10);
  }
  return texFrom(c, rx, ry);
}

function charTex(rx = 4, ry = 2): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 128);
  g.fillStyle = "#525866"; g.fillRect(0, 0, 256, 128);
  let s = 91;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 320; i++) {
    g.fillStyle = i % 3 === 0 ? "#6b7385" : "#3a3e4a";
    g.fillRect(r() * 256, r() * 128, 7, 5);
  }
  return texFrom(c, rx, ry);
}

function woodTex(rx = 4, ry = 4): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = "#b88758"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#8c5f38"; g.lineWidth = 4;
  for (let y = 0; y < 256; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
  }
  return texFrom(c, rx, ry);
}

function dominoFaceTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(128, 256);
  g.fillStyle = "#fff9ed"; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = "#1d1a26"; g.lineWidth = 10; g.strokeRect(6, 6, 116, 244);
  g.beginPath(); g.moveTo(16, 128); g.lineTo(112, 128); g.stroke();
  g.fillStyle = "#1d1a26";
  for (const [x, y] of [[42, 46], [86, 86], [64, 192]]) {
    g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft radial glow texture for fire light halo & embers (no hard edges, no outline pass). */
function radialGlowTex(inner = "#ffd966", mid = "rgba(255,90,10,0.42)", outer = "rgba(180,20,0,0)"): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  const grad = g.createRadialGradient(128, 128, 4, 128, 128, 124);
  grad.addColorStop(0.0, inner);
  grad.addColorStop(0.35, mid);
  grad.addColorStop(1.0, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft billowing smoke puff texture. */
function smokePuffTex(): THREE.CanvasTexture {
  const [c, g] = mkCanvas(256, 256);
  const grad = g.createRadialGradient(128, 128, 16, 128, 128, 118);
  grad.addColorStop(0.0, "rgba(64, 58, 60, 0.78)");
  grad.addColorStop(0.5, "rgba(48, 44, 46, 0.36)");
  grad.addColorStop(1.0, "rgba(38, 34, 36, 0.0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- Procedural GLSL Fire Shader (rich deep red/orange/gold, non-blown-out, zero black outlines) ----
const FIRE_VERT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uSeed;
  uniform float uSway;
  void main() {
    vUv = uv;
    vec3 pos = position;
    float tip = pow(clamp(uv.y, 0.0, 1.0), 1.35);
    float wave = sin(uTime * 4.8 + uSeed * 6.283 + uv.y * 4.5) * uSway * tip;
    pos.x += wave;
    pos.z += cos(uTime * 3.9 + uSeed * 4.1 + uv.y * 3.8) * (uSway * 0.5) * tip;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FIRE_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform float uSpeed;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.07 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 nUv = vec2(uv.x * 3.8 + uSeed * 5.0, uv.y * 2.8 - uTime * uSpeed);
    float n1 = fbm(nUv);
    float n2 = fbm(nUv * 1.9 + vec2(uSeed * 3.1, -uTime * uSpeed * 0.7));
    float turb = mix(n1, n2, 0.45);

    // Organic teardrop / flame-tongue envelope
    float taper = mix(1.02, 0.14, pow(uv.y, 0.80));
    float warpX = (turb - 0.5) * 0.44 * (0.35 + uv.y * 0.85);
    float dist = abs(uv.x - 0.5 + warpX) * 2.0;

    float shape = smoothstep(taper + 0.18, taper - 0.22, dist);
    float topMask = smoothstep(1.0, 0.26, uv.y + (turb - 0.5) * 0.36);
    float bottomMask = smoothstep(0.0, 0.12, uv.y);
    float mask = clamp(shape * topMask * bottomMask * (0.78 + turb * 0.82), 0.0, 1.0);

    // Rich fire palette: avoids blown-out pure white sheet
    float heat = clamp(mask * (1.06 - uv.y * 0.72) * (0.82 + turb * 0.40), 0.0, 1.0);
    vec3 cCrimson = vec3(0.58, 0.05, 0.01);
    vec3 cOrange  = vec3(0.96, 0.28, 0.02);
    vec3 cAmber   = vec3(1.00, 0.64, 0.08);
    vec3 cCore    = vec3(1.00, 0.88, 0.36);

    vec3 col = mix(cCrimson, cOrange, smoothstep(0.10, 0.40, heat));
    col = mix(col, cAmber, smoothstep(0.40, 0.72, heat));
    col = mix(col, cCore, smoothstep(0.76, 0.98, heat));

    // Slightly firmer body so dark pine outlines stay softened behind the wall of fire
    float alpha = smoothstep(0.10, 0.40, mask) * uIntensity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function makeFireMaterial(seed: number, sway = 0.16, speed = 2.1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FIRE_VERT,
    fragmentShader: FIRE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uIntensity: { value: 1.0 },
      uSway: { value: sway },
      uSpeed: { value: speed },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
}

/** Safe async .glb loader with maxDim clamp (never explodes flat props). */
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
        if (largest > maxDim) m.scale.multiplyScalar(maxDim / largest);
      }
      parent.add(m);
    })
    .catch(() => { /* silent fallback */ });
}

interface FireRig {
  group: THREE.Group;
  materials: THREE.ShaderMaterial[];
  smoke: { sprite: THREE.Sprite; seed: number; baseX: number; baseZ: number }[];
  embers: { sprite: THREE.Sprite; seed: number; baseX: number; baseZ: number; maxH: number }[];
  glow: THREE.Sprite;
  update: (t: number, intensity: number) => void;
}

/** Volumetric organic wildfire wall: crossed GLSL flame planes + controlled glow + smoke + embers. */
function buildFlameWall(count = 14): FireRig {
  const g = new THREE.Group();
  const materials: THREE.ShaderMaterial[] = [];
  const smoke: FireRig["smoke"] = [];
  const embers: FireRig["embers"] = [];

  let s = 42;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const glowTex = radialGlowTex("#ffbd42", "rgba(245,82,12,0.34)", "rgba(150,15,0,0)");
  const emberTex = radialGlowTex("#fff0a8", "rgba(255,145,25,0.85)", "rgba(220,40,0,0)");
  const puffTex = smokePuffTex();

  // Subtle warm glow behind the fireline (kept controlled to avoid white clipping)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.42,
  }));
  glow.position.set(0.15, 1.35, 0);
  glow.scale.set(2.9, 3.3, 1);
  glow.renderOrder = 2;
  g.add(glow);

  // Overlapping crossed flame planes for volumetric look from every camera angle
  for (let i = 0; i < count; i++) {
    const z = -2.85 + (i / (count - 1)) * 5.7;
    const xOff = (r() - 0.5) * 0.55;
    const h = 2.2 + r() * 1.35;
    const w = 1.3 + r() * 0.5;
    const seed = r() * 10.0;
    const mat = makeFireMaterial(seed, 0.22, 2.0 + r() * 0.8);
    materials.push(mat);

    const planeGeo = new THREE.PlaneGeometry(w, h, 4, 8);
    const p1 = new THREE.Mesh(planeGeo, mat);
    p1.position.set(xOff, h * 0.42, z);
    p1.rotation.y = Math.PI * 0.36 + (r() - 0.5) * 0.3;
    p1.renderOrder = 5;
    g.add(p1);

    const p2 = new THREE.Mesh(planeGeo, mat);
    p2.position.set(xOff + 0.08, h * 0.40, z + (r() - 0.5) * 0.22);
    p2.rotation.y = Math.PI * 0.08 + (r() - 0.5) * 0.35;
    p2.scale.set(0.88, 0.92, 1);
    p2.renderOrder = 4;
    g.add(p2);
  }

  // Drifting smoke plumes above the wildfire
  for (let i = 0; i < 10; i++) {
    const baseZ = -2.4 + (i / 9) * 4.8;
    const baseX = -0.25 + (r() - 0.5) * 0.6;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: puffTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.46,
    }));
    sp.renderOrder = 3;
    g.add(sp);
    smoke.push({ sprite: sp, seed: r(), baseX, baseZ });
  }

  // Floating glowing sparks / embers
  for (let i = 0; i < 24; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: emberTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.95,
    }));
    sp.renderOrder = 7;
    g.add(sp);
    embers.push({
      sprite: sp,
      seed: r(),
      baseX: (r() - 0.5) * 0.9,
      baseZ: -2.5 + r() * 5.0,
      maxH: 2.6 + r() * 2.2,
    });
  }

  const update = (t: number, intensity: number) => {
    for (const m of materials) {
      m.uniforms.uTime.value = t;
      m.uniforms.uIntensity.value = intensity;
    }
    glow.material.opacity = intensity * (0.34 + 0.10 * Math.sin(t * 9.5));

    for (const p of smoke) {
      const cycle = (t * 0.24 + p.seed) % 1.0;
      const y = 1.9 + cycle * 3.1;
      const sway = Math.sin(t * 1.4 + p.seed * 6.28) * 0.35 + cycle * 0.7;
      p.sprite.position.set(p.baseX + sway, y, p.baseZ + Math.cos(t + p.seed * 4) * 0.2);
      const sc = 1.15 + cycle * 1.65;
      p.sprite.scale.set(sc, sc, 1);
      p.sprite.material.opacity = Math.sin(cycle * Math.PI) * 0.46 * intensity;
    }

    for (const e of embers) {
      const cycle = (t * 0.55 + e.seed) % 1.0;
      const y = 0.45 + cycle * e.maxH;
      const driftX = Math.sin(t * 3.2 + e.seed * 12.0) * 0.28 + cycle * 0.55;
      const driftZ = Math.cos(t * 2.5 + e.seed * 9.0) * 0.22;
      e.sprite.position.set(e.baseX + driftX, y, e.baseZ + driftZ);
      const sc = (0.085 + 0.055 * Math.sin(t * 18 + e.seed * 10)) * (1.0 - cycle * 0.5);
      e.sprite.scale.set(sc, sc, 1);
      e.sprite.material.opacity = Math.sin(cycle * Math.PI) * intensity;
    }
  };

  return { group: g, materials, smoke, embers, glow, update };
}

/** Real 3D cartoon pine tree (replaces alpha-cutout billboard cards that turned into black rectangles). */
function buildPineTree(height = 3.2): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, height * 0.28, 10),
    new THREE.MeshLambertMaterial({ color: "#6e472b" }),
  );
  trunk.position.y = height * 0.14;
  const g1 = new THREE.Mesh(new THREE.ConeGeometry(height * 0.34, height * 0.42, 10), new THREE.MeshLambertMaterial({ color: "#2f783e" }));
  g1.position.y = height * 0.44;
  const g2 = new THREE.Mesh(new THREE.ConeGeometry(height * 0.27, height * 0.36, 10), new THREE.MeshLambertMaterial({ color: "#3d944e" }));
  g2.position.y = height * 0.66;
  const g3 = new THREE.Mesh(new THREE.ConeGeometry(height * 0.19, height * 0.28, 10), new THREE.MeshLambertMaterial({ color: "#4db05e" }));
  g3.position.y = height * 0.85;
  g.add(trunk, g1, g2, g3);
  return g;
}

interface TorchRig {
  group: THREE.Group;
  update: (t: number) => void;
}

/** Wooden torch with iron cup, flickering GLSL fire flame, glow halo & tiny sparks. */
function buildTorch(): TorchRig {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.026, 0.72, 10),
    new THREE.MeshLambertMaterial({ color: "#5c3b22" }),
  );
  stick.position.set(0, 0.36, 0);

  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.042, 0.11, 10),
    new THREE.MeshLambertMaterial({ color: "#2b2d34" }),
  );
  cup.position.set(0, 0.71, 0);
  g.add(stick, cup);

  const m1 = makeFireMaterial(1.7, 0.09, 3.2);
  const m2 = makeFireMaterial(4.3, 0.07, 3.8);
  const fGeo = new THREE.PlaneGeometry(0.36, 0.48, 3, 6);
  const f1 = new THREE.Mesh(fGeo, m1);
  f1.position.set(0, 0.94, 0.02);
  f1.renderOrder = 10;
  const f2 = new THREE.Mesh(fGeo, m2);
  f2.position.set(0, 0.92, 0.01);
  f2.rotation.y = Math.PI * 0.35;
  f2.scale.set(0.85, 0.9, 1);
  f2.renderOrder = 10;
  g.add(f1, f2);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialGlowTex("#ffe27a", "rgba(255,110,18,0.52)", "rgba(200,30,0,0)"),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.58,
  }));
  halo.position.set(0, 0.88, 0.04);
  halo.scale.set(0.55, 0.60, 1);
  halo.renderOrder = 9;
  g.add(halo);

  const sparkTex = radialGlowTex("#fff5c2", "rgba(255,175,35,0.9)", "rgba(255,60,0,0)");
  const sparks: { sp: THREE.Sprite; seed: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sparkTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    sp.renderOrder = 11;
    g.add(sp);
    sparks.push({ sp, seed: i * 0.17 });
  }

  const update = (t: number) => {
    m1.uniforms.uTime.value = t;
    m2.uniforms.uTime.value = t;
    halo.material.opacity = 0.50 + 0.14 * Math.sin(t * 16.0);
    const hs = 0.52 + 0.08 * Math.sin(t * 14.0);
    halo.scale.set(hs, hs * 1.08, 1);

    for (const { sp, seed } of sparks) {
      const cycle = (t * 0.95 + seed) % 1.0;
      sp.position.set(
        Math.sin(t * 6.5 + seed * 18.0) * 0.09,
        0.95 + cycle * 0.48,
        Math.cos(t * 5.2 + seed * 14.0) * 0.06,
      );
      const sc = 0.055 * (1.0 - cycle * 0.65);
      sp.scale.set(sc, sc, 1);
      sp.material.opacity = Math.sin(cycle * Math.PI);
    }
  };

  return { group: g, update };
}

// ---- 3 Shots cinématiques (PCHIP + lissage gaussien + roulis/bank° + cuts francs) ----
const CAM_SHOTS: SmoothShotDef[] = [
  {
    name: "forest_main",
    start: 0.0,
    sd: 0.22,
    keys: [
      { t: 0.0, pos: [-1.15, 1.48, 4.35], look: [-0.25, 0.95, 0.0], fov: 44, bank: 0.0 },
      { t: 2.8, pos: [0.45, 2.05, 6.45], look: [-0.65, 1.18, -0.5], fov: 48, bank: -2.2 },
      { t: 5.46, pos: [1.35, 1.85, 5.85], look: [-0.95, 1.15, 0.0], fov: 46, bank: 1.8 },
      { t: 9.24, pos: [1.45, 1.52, 3.85], look: [1.35, 1.18, 0.3], fov: 40, bank: 2.8 },
      { t: 12.84, pos: [0.95, 1.75, 6.25], look: [0.45, 1.08, 0.0], fov: 47, bank: -1.5 },
      { t: 16.48, pos: [0.55, 1.55, 5.25], look: [0.15, 1.12, -0.15], fov: 46, bank: 0.0 },
      { t: 20.3, pos: [-0.15, 1.95, 6.25], look: [-0.45, 1.25, -0.4], fov: 48, bank: -3.2 },
      { t: 23.44, pos: [-0.35, 1.38, 3.85], look: [-0.15, 0.72, 0.0], fov: 42, bank: 0.5 },
      { t: 27.64, pos: [0.45, 1.85, 5.95], look: [-0.35, 1.12, 0.0], fov: 46, bank: -2.5 },
      { t: 29.32, pos: [0.65, 1.48, 3.95], look: [0.45, 1.05, 0.2], fov: 41, bank: 3.4 },
      { t: 31.14, pos: [1.55, 2.05, 6.45], look: [0.0, 1.15, -0.5], fov: 48, bank: -1.6 },
      { t: 34.04, pos: [-0.45, 1.48, 4.45], look: [-0.65, 0.92, 0.0], fov: 42, bank: 1.8 },
      { t: 36.66, pos: [0.15, 1.65, 4.95], look: [-0.25, 1.02, 0.0], fov: 44, bank: 0.0 },
      { t: 40.54, pos: [-0.15, 1.05, 3.65], look: [-0.25, 0.45, 0.0], fov: 42, bank: -1.2 },
      { t: 44.27, pos: [-0.15, 1.05, 3.65], look: [-0.25, 0.45, 0.0], fov: 42, bank: 0.0 },
    ],
  },
  {
    name: "domino_analogy",
    start: 44.28,
    sd: 0.18,
    keys: [
      { t: 44.28, pos: [-0.15, 1.72, 4.75], look: [0.0, 0.72, 0.0], fov: 45, bank: -1.8 },
      { t: 46.5, pos: [0.15, 1.18, 2.95], look: [0.15, 0.58, 0.0], fov: 38, bank: 0.0 },
      { t: 48.29, pos: [0.22, 1.16, 2.82], look: [0.18, 0.58, 0.0], fov: 37, bank: 0.5 },
    ],
  },
  {
    name: "forest_finale",
    start: 48.3,
    sd: 0.20,
    keys: [
      { t: 48.3, pos: [0.30, 1.50, 4.55], look: [0.15, 1.08, 0.15], fov: 42, bank: -1.2 },
      { t: 50.68, pos: [-0.35, 1.42, 3.45], look: [-0.35, 1.08, 0.15], fov: 38, bank: 0.0 },
      { t: 52.36, pos: [-0.38, 1.40, 3.25], look: [-0.35, 1.08, 0.15], fov: 37, bank: 0.6 },
    ],
  },
];

class ContrefeuV4Scene implements L8novaScene {
  readonly width = 1080;
  readonly height = 1920;
  readonly fps = FPS;
  readonly totalFrames = TOTAL_FRAMES;

  private sky!: ReturnType<typeof createSkyDome>;
  private sunDisc!: THREE.Mesh;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private roomFill!: THREE.PointLight;
  private fireLight!: THREE.PointLight;
  private cast!: CastRenderer;
  private camRig = new SmoothSplineCameraRig(CAM_SHOTS, FPS, 0.01);
  private camRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  private forestSet!: THREE.Group;
  private dominoSet!: THREE.Group;
  private flameWall!: FireRig;
  private blackLine!: THREE.Mesh;
  private waterJet!: THREE.Mesh;
  private torch!: TorchRig;
  private dominoes: THREE.Group[] = [];

  init(scene: THREE.Scene) {
    this.camRig.logMetrics();

    this.sky = createSkyDome("day");
    scene.add(this.sky.mesh);
    this.sunDisc = createSunDisc(scene, "day");
    this.sun = new THREE.DirectionalLight("#fff5e0", 3.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight("#eef6ff", "#78859b", 1.2);
    scene.add(this.hemi);
    this.roomFill = new THREE.PointLight("#fff2d6", 2.2, 22, 1.1);
    this.roomFill.position.set(0, 3.2, 2.5);
    scene.add(this.roomFill);

    this.fireLight = new THREE.PointLight("#ff7020", 0.0, 11.0, 1.4);
    this.fireLight.position.set(-2.5, 1.4, 0.2);
    scene.add(this.fireLight);

    this.cast = new CastRenderer(scene);

    // ==================== SET 1: FOREST + VILLAGE + FIREBREAK LINE ====================
    this.forestSet = new THREE.Group();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), new THREE.MeshLambertMaterial({ map: grassTex(10, 8) }));
    ground.rotation.x = -Math.PI / 2;
    const dirtRoad = new THREE.Mesh(new THREE.PlaneGeometry(34, 2.2), new THREE.MeshLambertMaterial({ color: "#b59b78" }));
    dirtRoad.rotation.x = -Math.PI / 2; dirtRoad.position.set(0, 0.012, 1.8);
    this.forestSet.add(ground, dirtRoad);

    this.blackLine = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.04, 6.2),
      new THREE.MeshLambertMaterial({ color: "#585f70", map: charTex(3, 2) }),
    );
    this.blackLine.position.set(-0.55, 0.02, 0.0);
    this.forestSet.add(this.blackLine);

    this.flameWall = buildFlameWall(14);
    this.flameWall.group.position.set(-3.4, 0, 0);
    this.forestSet.add(this.flameWall.group);

    const waterCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.25, 1.25, -0.25),
      new THREE.Vector3(0.05, 2.15, -0.35),
      new THREE.Vector3(-1.35, 1.05, -0.25),
    ]);
    this.waterJet = new THREE.Mesh(
      new THREE.TubeGeometry(waterCurve, 20, 0.085, 10, false),
      new THREE.MeshBasicMaterial({ color: "#4bc3ff", transparent: true, opacity: 0.85 }),
    );
    this.forestSet.add(this.waterJet);

    this.torch = buildTorch();
    this.forestSet.add(this.torch.group);

    addGlb(this.forestSet, "/kits/cars/firetruck.glb", 1.65, [1.65, 0, -1.05], -Math.PI * 0.45, 3.4);
    addGlb(this.forestSet, "/kits/city/building-a.glb", 4.6, [4.6, 0, -4.6], 0, 4.8);
    addGlb(this.forestSet, "/kits/city/building-b.glb", 4.2, [7.6, 0, -5.2], 0, 4.8);
    addGlb(this.forestSet, "/kits/city/building-d.glb", 3.9, [2.6, 0, -5.4], 0, 4.2);

    for (const [tx, tz, h] of [
      [-4.2, -2.5, 3.4], [-2.8, -3.2, 3.1], [-5.2, -0.5, 3.6],
      [-3.9, 1.8, 2.9], [-6.1, -3.2, 3.8], [0.65, -4.1, 3.1],
      [-1.35, -3.9, 2.95], [1.95, -3.6, 2.75],
    ] as [number, number, number][]) {
      const tree = buildPineTree(h);
      tree.position.set(tx, 0, tz);
      this.forestSet.add(tree);
    }
    addGlb(this.forestSet, "/kits/urban/tree-shrub.glb", 0.72, [1.55, 0, -2.2], 0, 0.9);
    addGlb(this.forestSet, "/kits/urban/tree-shrub.glb", 0.68, [2.85, 0, -2.5], 0, 0.9);
    addGlb(this.forestSet, "/kits/nature/campfire_logs.glb", 0.35, [-0.55, 0, -0.85], 0.4, 0.8);
    scene.add(this.forestSet);

    // ==================== SET 2: DOMINO ANALOGY (BEAT 3: 44.28 - 47.88 s) ====================
    this.dominoSet = new THREE.Group();
    const dFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshLambertMaterial({ map: woodTex(6, 6) }));
    dFloor.rotation.x = -Math.PI / 2;
    const dBack = new THREE.Mesh(new THREE.BoxGeometry(16, 6.0, 0.3), new THREE.MeshLambertMaterial({ color: "#e5ecf5" }));
    dBack.position.set(0, 3.0, -3.4);
    this.dominoSet.add(dFloor, dBack);

    const domGeo = new THREE.BoxGeometry(0.14, 0.72, 0.44);
    const domMat = new THREE.MeshLambertMaterial({ map: dominoFaceTex() });
    for (let i = 0; i < 11; i++) {
      if (i === 5) continue;
      const pivot = new THREE.Group();
      pivot.position.set(-2.0 + i * 0.40, 0, 0);
      const mesh = new THREE.Mesh(domGeo, domMat);
      mesh.position.y = 0.36;
      pivot.add(mesh);
      this.dominoSet.add(pivot);
      this.dominoes.push(pivot);
    }
    const gapMark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.65),
      new THREE.MeshBasicMaterial({ color: "#262830" }),
    );
    gapMark.rotation.x = -Math.PI / 2; gapMark.position.set(0.0, 0.015, 0);
    this.dominoSet.add(gapMark);
    scene.add(this.dominoSet);
  }

  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState {
    const inDomino = t >= 44.28 && t < 48.3;
    const inForest = !inDomino;

    this.forestSet.visible = inForest;
    this.dominoSet.visible = inDomino;

    const isPeakFire = t >= 20.3 && t < 34.04;
    const light: LightKey = inDomino ? "indoor" : isPeakFire ? "sunset" : t >= 34.04 ? "golden" : "day";
    const cam = this.camRig.sample(frame);
    this.tmpPos.set(...cam.pos);
    this.tmpLook.set(...cam.look);
    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
    this.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

    const sunDir = applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc);
    setSkyLight(this.sky, light);

    if (inDomino) {
      scene.background = new THREE.Color("#dce6f2");
      this.hemi.intensity = 1.3;
      this.roomFill.intensity = 2.4;
      this.fireLight.intensity = 0;
    } else if (isPeakFire) {
      scene.background = new THREE.Color("#d96f43");
      this.hemi.intensity = 1.15;
      this.roomFill.intensity = 1.6;
    } else if (t >= 34.04) {
      scene.background = new THREE.Color("#f0cb98");
      this.hemi.intensity = 1.25;
      this.roomFill.intensity = 1.8;
    } else {
      scene.background = new THREE.Color("#bce3fa");
      this.hemi.intensity = 1.25;
      this.roomFill.intensity = 1.7;
    }

    const stage: Stage = { places: [], fx: [] };
    const h1 = movingHold(t, 1);
    const h2 = movingHold(t, 2);
    const h3 = movingHold(t, 3);

    if (inForest) {
      const fireProg = Math.min(1, Math.max(0, t / 34.0));
      const fireX = -3.4 + fireProg * 2.15;
      this.flameWall.group.position.x = fireX;

      const fireIntensity = t >= 34.04 ? Math.max(0.32, 1.0 - (t - 34.04) * 0.20) : 1.0;
      this.flameWall.update(t, fireIntensity);

      this.fireLight.position.set(fireX + 0.7, 1.6, 0.2);
      this.fireLight.intensity = fireIntensity * (2.6 + 0.65 * Math.sin(t * 11.5));

      const stripGrow = Math.min(1, Math.max(0.25, t / 27.6));
      this.blackLine.scale.z = stripGrow;

      const waterOn = t >= 13.6 && t < 29.32;
      this.waterJet.visible = waterOn;
      if (waterOn) {
        const s = 0.88 + 0.15 * Math.sin(t * 22);
        this.waterJet.scale.set(1, s, s);
      }

      const tacWalk = walkPath(t, 23.4, 27.4, -0.55, 1.35, -0.55, -1.15);
      const tx = t >= 23.4 && t < 27.6 ? tacWalk.x : -0.35 + h1.driftX;
      const tz = t >= 23.4 && t < 27.6 ? tacWalk.z : 0.65;
      // Slightly closer to camera so torch flame stays cleanly visible in front of the firetruck
      this.torch.group.position.set(tx + 0.34, 0.72, tz + 0.26);
      this.torch.group.rotation.z = -0.22;
      this.torch.update(t);

      placeCharacter(stage, {
        id: "tactical", seed: 1, outfit: TACTICAL, x: tx, y: 0, z: tz,
        scale: h1.sy, dirX: 0.2, dirZ: 1,
        expr: t >= 34.04 ? "grin" : t >= 48.3 ? "smile" : "neutral",
        front: { mode: tacWalk.moving ? "stroll" : "stand", phase: tacWalk.phase, wave: 0.55, headTilt: h1.headTiltDeg },
      }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);

      if (t >= 8.5 && t < 13.5 || t >= 34.04) {
        const mPop = popReact(t, 9.4, 0.35, 1.15);
        placeCharacter(stage, {
          id: "mayor", seed: 2, outfit: MAYOR, x: 1.25 + h2.driftX, y: 0, z: 0.55,
          scale: h2.sy * mPop.sy, dirX: -0.3, dirZ: 1,
          expr: t >= 34.04 ? "relief_open" : "shock",
          front: { mode: "stand", wave: t < 13.5 ? 0.9 : 0.45, headTilt: h2.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      }

      if (t >= 12.84 && t < 38.0) {
        const rPop = popReact(t, 29.35, 0.35, 1.18);
        placeCharacter(stage, {
          id: "rival", seed: 3, outfit: RIVAL, x: 0.65 + h3.driftX, y: 0, z: 0.45,
          scale: h3.sy * rPop.sy, dirX: -0.35, dirZ: 1,
          expr: t >= 29.32 ? "shock" : "grin",
          front: { mode: "stand", wave: t >= 29.32 ? 0.95 : 0.35, headTilt: h3.headTiltDeg },
        }, this.tmpPos, this.camRight, sunDir, light, t, this.fps);
      }

      if (t >= 29.32 && t < 31.14) {
        stage.fx.push({ key: "dryPuff", cw: 200, ch: 200, draw: (p) => fxPuff(p, (t - 29.32) % 0.9), x: 0.65, y: 1.45, z: 0.55, w: 0.85, h: 0.85 });
      }
      if (t >= 34.04 && t < 36.6) {
        stage.fx.push({ key: "stopBurst", cw: 220, ch: 220, draw: (p) => fxBurst(p, (t - 34.04) % 0.8, "#ffe36e", 9, 20, 88), x: -0.95, y: 1.15, z: 0.0, w: 1.0, h: 1.0 });
      }
      if (t >= 36.66 && t < 40.5) {
        stage.fx.push({ key: "triBulb", cw: 200, ch: 200, draw: (p) => fxBulb(p, (t - 36.66) % 1.0), x: -0.35, y: 1.98, z: 0.65, w: 0.65, h: 0.65 });
      }
      if (t >= 50.68) {
        stage.fx.push({ key: "endRing", cw: 200, ch: 200, draw: (p) => fxRing(p, (t - 50.68) % 1.0), x: -0.35, y: 1.25, z: 0.65, w: 0.85, h: 0.85 });
      }
    } else if (inDomino) {
      const start = 44.65;
      this.dominoes.forEach((d, idx) => {
        if (idx < 5) {
          const fallStart = start + idx * 0.24;
          const p = Math.min(1, Math.max(0, (t - fallStart) / 0.22));
          d.rotation.z = -p * 1.18;
        } else {
          d.rotation.z = 0;
        }
      });
      if (t >= 46.2) {
        stage.fx.push({ key: "domStars", cw: 200, ch: 200, draw: (p) => fxStars(p, (t - 46.2) % 1.0), x: 0.0, y: 1.12, z: 0.1, w: 0.72, h: 0.72 });
      }
    }

    this.cast.renderStage(stage, this.tmpPos, false);
    return {
      light,
      cam: { pos: cam.pos, look: cam.look, fov: cam.fov, roll: cam.roll },
      dof: { cInf: 3.0, focus: [0.0, 1.0, 0.0] },
    };
  }
}

const canvas = document.getElementById("l8nova-canvas") as HTMLCanvasElement;
const story = new ContrefeuV4Scene();
const engine = new L8novaEngine(canvas, story, { multisampling: 4, grain: true, grainAmount: 0.008 });
attachBrowserBridge(engine, story);
engine.renderFrame(0);
