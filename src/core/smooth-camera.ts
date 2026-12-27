// SmoothSplineCameraRig v3 + MovimentoCameraRig (Trilha / cubic-bezier / logZoom)
// 100% backward compatible with v1 & v2 scenes (all existing exports preserved).
// New in v3 (ported from docs/movimento.md):
//  - bezier(x, x1, y1, x2, y2): exact cubic-bezier timing curve solver
//  - pico, picoSuave, freioLongo, arranqueTardio, geo, bounce
//  - Trilha: additive overlapping moves so speed never drops to zero (eliminates stop-go)
//  - MovimentoCameraRig: posX/Y/Z, lookX/Y/Z, logZoom (exponential zoom), bankDeg

export interface SmoothCamKey {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  bank?: number;
}

export interface SmoothShotDef {
  name: string;
  start: number;
  sd?: number;
  easeMode?: "pchip" | "bell";
  microPushPerFrame?: number;
  driftPerSec?: [number, number, number];
  keys: SmoothCamKey[];
}

export interface SmoothCamSample {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  roll: number;
  focusDist: number;
}

// ============================================================================
// v3: Courbes de mouvement continues (docs/movimento.md)
// ============================================================================

export type CurveFn = (x: number) => number;

/** Résout cubic-bezier(x1, y1, x2, y2) par dichotomie (24 itérations). */
export function bezier(x: number, x1: number, y1: number, x2: number, y2: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let a = 0;
  let b = 1;
  for (let i = 0; i < 24; i++) {
    const u = (a + b) * 0.5;
    const q = 1 - u;
    const bx = 3 * x1 * u * q * q + 3 * x2 * u * u * q + u * u * u;
    if (bx < x) a = u;
    else b = u;
  }
  const u = (a + b) * 0.5;
  const q = 1 - u;
  return 3 * y1 * u * q * q + 3 * y2 * u * u * q + u * u * u;
}

/** Standard : changement de cadrage ou déplacement d'objet (0.825, 0, 0.15, 1). */
export const pico: CurveFn = (x) => bezier(x, 0.825, 0, 0.15, 1);
/** Douce : push caméra et mouvements chevauchés (0.695, 0, 0.29, 1). */
export const picoSuave: CurveFn = (x) => bezier(x, 0.695, 0, 0.29, 1);
/** Frein long : arrivée d'objet, mot, icône, nombre (0.35, 0, 0, 1). */
export const freioLongo: CurveFn = (x) => bezier(x, 0.35, 0, 0, 1);
/** Départ tardif : sortie de scène (1, 0, 0.75, 1). */
export const arranqueTardio: CurveFn = (x) => bezier(x, 1, 0, 0.75, 1);
/** Dérive longue / arrière-plan (0.37, 0, 0.33, 0.98). */
export const geo: CurveFn = (x) => bezier(x, 0.37, 0, 0.33, 0.98);

/**
 * Ressort court : dépasse la cible puis se stabilise.
 * Recommandations : expression/icône 0.08–0.14 (2–3 oscillations), texte 0.04–0.06, caméra max 0.03 (1 oscillation).
 */
export function bounce(x: number, overshoot = 0.12, oscillations = 2): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const c = 0.42;
  if (x < c) {
    const u = x / c;
    return (1 + overshoot) * u * u * (3 - 2 * u);
  }
  const u = (x - c) / (1 - c);
  return 1 + overshoot * Math.cos(u * Math.PI * (oscillations + 0.5)) * Math.pow(1 - u, 2.2);
}

export interface TrilhaMove {
  /** Début du mouvement en secondes (commencer 0,3–1,3 s AVANT la fin du précédent !). */
  start: number;
  /** Durée en secondes. */
  duration: number;
  /** Delta ajouté (additif, jamais absolu). */
  delta: number;
  /** Courbe de temps (défaut : pico). */
  curve?: CurveFn;
}

/**
 * Piste additive continue : valeur(t) = initial + driftPerSec * t + Σ delta * curve((t - start) / duration).
 */
export class Trilha {
  constructor(
    public initial: number,
    public driftPerSec = 0,
    public moves: TrilhaMove[] = [],
  ) {}

  add(start: number, duration: number, delta: number, curve: CurveFn = pico): this {
    this.moves.push({ start, duration, delta, curve });
    return this;
  }

  /** Ajoute un mouvement qui ARRIVE pile à `arriveAt` (ex. sur le mot clé de words.json). */
  addArrive(arriveAt: number, duration: number, delta: number, curve: CurveFn = pico): this {
    this.moves.push({ start: arriveAt - duration, duration, delta, curve });
    return this;
  }

  eval(t: number): number {
    let v = this.initial + this.driftPerSec * t;
    for (const m of this.moves) {
      const u = (t - m.start) / Math.max(1e-6, m.duration);
      v += m.delta * (m.curve ?? pico)(u);
    }
    return v;
  }
}

export interface MovimentoCameraTracks {
  posX: Trilha;
  posY: Trilha;
  posZ: Trilha;
  lookX: Trilha;
  lookY: Trilha;
  lookZ: Trilha;
  /** FOV de base en degrés (ex. 46). Le zoom est appliqué en exponentielle via logZoom ! */
  baseFov: number;
  /** Zoom logarithmique : fov(t) = baseFov / exp(logZoom.eval(t)). */
  logZoom?: Trilha;
  /** Roulis en degrés. */
  bankDeg?: Trilha;
}

export class MovimentoCameraRig {
  constructor(
    private tracks: MovimentoCameraTracks,
    private fps = 30,
  ) {}

  sample(frame: number): SmoothCamSample {
    return this.sampleAt(frame / this.fps);
  }

  sampleAt(t: number): SmoothCamSample {
    const px = this.tracks.posX.eval(t);
    const py = this.tracks.posY.eval(t);
    const pz = this.tracks.posZ.eval(t);
    const lx = this.tracks.lookX.eval(t);
    const ly = this.tracks.lookY.eval(t);
    const lz = this.tracks.lookZ.eval(t);
    const lzVal = this.tracks.logZoom ? this.tracks.logZoom.eval(t) : 0;
    const zoom = Math.exp(lzVal);
    const fov = Math.max(18, Math.min(78, this.tracks.baseFov / Math.max(0.25, zoom)));
    const bankDeg = this.tracks.bankDeg ? this.tracks.bankDeg.eval(t) : 0;
    const focusDist = Math.max(0.05, Math.hypot(lx - px, ly - py, lz - pz));
    return {
      pos: [px, py, pz],
      look: [lx, ly, lz],
      fov,
      roll: (bankDeg * Math.PI) / 180,
      focusDist,
    };
  }
}

// ============================================================================
// v1 / v2: SmoothSplineCameraRig (rétrocompatible)
// ============================================================================

interface CompiledShot {
  name: string;
  start: number;
  t0: number;
  t1: number;
  dt: number;
  n: number;
  microPushPerFrame: number;
  driftPerSec: [number, number, number];
  data: Float64Array;
}

const CH = 9;

function pchipSlopes(ts: number[], ys: number[]): number[] {
  const n = ts.length;
  const m = new Array<number>(n).fill(0);
  if (n < 2) return m;
  if (n === 2) {
    const s = (ys[1] - ys[0]) / Math.max(1e-8, ts[1] - ts[0]);
    return [s, s];
  }
  const h: number[] = [];
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const hi = Math.max(1e-8, ts[i + 1] - ts[i]);
    h.push(hi);
    delta.push((ys[i + 1] - ys[i]) / hi);
  }
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    } else {
      m[i] = 0;
    }
  }
  let m0 = ((2 * h[0] + h[1]) * delta[0] - h[0] * delta[1]) / (h[0] + h[1]);
  if (Math.sign(m0) !== Math.sign(delta[0])) m0 = 0;
  else if (Math.abs(m0) > 3 * Math.abs(delta[0])) m0 = 3 * delta[0];
  m[0] = m0;

  let mn = ((2 * h[n - 2] + h[n - 3]) * delta[n - 2] - h[n - 2] * delta[n - 3]) / (h[n - 2] + h[n - 3]);
  if (Math.sign(mn) !== Math.sign(delta[n - 2])) mn = 0;
  else if (Math.abs(mn) > 3 * Math.abs(delta[n - 2])) mn = 3 * delta[n - 2];
  m[n - 1] = mn;
  return m;
}

function evalPchip(ts: number[], ys: number[], ms: number[], t: number): number {
  const n = ts.length;
  if (t <= ts[0]) return ys[0];
  if (t >= ts[n - 1]) return ys[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] <= t) lo = mid;
    else hi = mid;
  }
  const h = Math.max(1e-8, ts[lo + 1] - ts[lo]);
  const s = (t - ts[lo]) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * ys[lo] + (s3 - 2 * s2 + s) * h * ms[lo] + (-2 * s3 + 3 * s2) * ys[lo + 1] + (s3 - s2) * h * ms[lo + 1];
}

function smootherstep(u: number): number {
  const x = Math.max(0, Math.min(1, u));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function gaussianSmoothChannel(src: Float64Array, n: number, stride: number, offset: number, sigmaSamples: number): void {
  if (sigmaSamples <= 0.1 || n < 3) return;
  const radius = Math.max(1, Math.ceil(sigmaSamples * 3.0));
  const kSize = radius * 2 + 1;
  const kernel = new Float64Array(kSize);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-0.5 * (i / sigmaSamples) ** 2);
    kernel[i + radius] = w;
    sum += w;
  }
  for (let i = 0; i < kSize; i++) kernel[i] /= sum;

  const tmp = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = -radius; k <= radius; k++) {
      const idx = Math.max(0, Math.min(n - 1, i + k));
      acc += src[idx * stride + offset] * kernel[k + radius];
    }
    tmp[i] = acc;
  }
  for (let i = 0; i < n; i++) src[i * stride + offset] = tmp[i];
}

function compileShot(def: SmoothShotDef, dt = 0.01): CompiledShot {
  const keys = [...def.keys].sort((a, b) => a.t - b.t);
  const sd = def.sd ?? 0.16;
  const easeMode = def.easeMode ?? "pchip";
  const ts = keys.map((k) => k.t);
  const raw: number[][] = Array.from({ length: CH }, () => []);

  for (const k of keys) {
    const dx = k.look[0] - k.pos[0];
    const dy = k.look[1] - k.pos[1];
    const dz = k.look[2] - k.pos[2];
    const dist = Math.max(1e-4, Math.hypot(dx, dy, dz));
    raw[0].push(k.pos[0]);
    raw[1].push(k.pos[1]);
    raw[2].push(k.pos[2]);
    raw[3].push(dx / dist);
    raw[4].push(dy / dist);
    raw[5].push(dz / dist);
    raw[6].push(dist);
    raw[7].push(k.fov);
    raw[8].push(k.bank ?? 0);
  }

  const t0 = ts[0];
  const t1 = ts[ts.length - 1];
  const n = Math.max(2, Math.ceil((t1 - t0) / dt) + 1);
  const data = new Float64Array(n * CH);

  if (easeMode === "bell" && keys.length >= 2) {
    const last = keys.length - 1;
    const dur = Math.max(1e-6, t1 - t0);
    for (let i = 0; i < n; i++) {
      const t = Math.min(t1, t0 + i * dt);
      const u = smootherstep((t - t0) / dur);
      for (let c = 0; c < CH; c++) data[i * CH + c] = raw[c][0] + (raw[c][last] - raw[c][0]) * u;
    }
  } else {
    const slopes = raw.map((ys) => pchipSlopes(ts, ys));
    for (let i = 0; i < n; i++) {
      const t = Math.min(t1, t0 + i * dt);
      for (let c = 0; c < CH; c++) data[i * CH + c] = evalPchip(ts, raw[c], slopes[c], t);
    }
    const sigmaSamples = sd / dt;
    for (let c = 0; c < CH; c++) gaussianSmoothChannel(data, n, CH, c, sigmaSamples);
  }

  return {
    name: def.name,
    start: def.start,
    t0,
    t1,
    dt,
    n,
    microPushPerFrame: def.microPushPerFrame ?? 0,
    driftPerSec: def.driftPerSec ?? [0, 0, 0],
    data,
  };
}

export class SmoothSplineCameraRig {
  private shots: CompiledShot[];
  private fps: number;

  constructor(shots: SmoothShotDef[], fps = 30, dt = 0.01) {
    this.fps = fps;
    this.shots = [...shots].sort((a, b) => a.start - b.start).map((s) => compileShot(s, dt));
  }

  sample(frame: number): SmoothCamSample {
    return this.sampleAt(frame / this.fps);
  }

  sampleAt(t: number): SmoothCamSample {
    let shot = this.shots[0];
    for (const s of this.shots) {
      if (t >= s.start) shot = s;
      else break;
    }
    const clamped = Math.max(shot.t0, Math.min(shot.t1, t));
    const f = (clamped - shot.t0) / shot.dt;
    const i0 = Math.min(shot.n - 1, Math.floor(f));
    const i1 = Math.min(shot.n - 1, i0 + 1);
    const alpha = f - i0;
    const get = (c: number) => shot.data[i0 * CH + c] * (1 - alpha) + shot.data[i1 * CH + c] * alpha;

    const elapsed = Math.max(0, t - shot.start);
    const px = get(0) + shot.driftPerSec[0] * elapsed;
    const py = get(1) + shot.driftPerSec[1] * elapsed;
    const pz = get(2) + shot.driftPerSec[2] * elapsed;
    let dx = get(3), dy = get(4), dz = get(5);
    const dLen = Math.max(1e-6, Math.hypot(dx, dy, dz));
    dx /= dLen; dy /= dLen; dz /= dLen;
    const dist = Math.max(0.05, get(6));
    const zoomScale = 1.0 + shot.microPushPerFrame * this.fps * elapsed;
    const fov = Math.max(18, Math.min(75, get(7) / Math.max(0.95, zoomScale)));
    const bankDeg = get(8);

    return {
      pos: [px, py, pz],
      look: [px + dx * dist, py + dy * dist, pz + dz * dist],
      fov,
      roll: (bankDeg * Math.PI) / 180,
      focusDist: dist,
    };
  }

  logMetrics(): void {
    const dt = 1 / this.fps;
    for (const s of this.shots) {
      let maxSpeed = 0;
      let maxRotDeg = 0;
      let prev = this.sampleAt(s.t0);
      for (let t = s.t0 + dt; t <= s.t1; t += dt) {
        const cur = this.sampleAt(t);
        const speed = Math.hypot(cur.pos[0] - prev.pos[0], cur.pos[1] - prev.pos[1], cur.pos[2] - prev.pos[2]) / dt;
        if (speed > maxSpeed) maxSpeed = speed;
        const d1x = prev.look[0] - prev.pos[0], d1y = prev.look[1] - prev.pos[1], d1z = prev.look[2] - prev.pos[2];
        const d2x = cur.look[0] - cur.pos[0], d2y = cur.look[1] - cur.pos[1], d2z = cur.look[2] - cur.pos[2];
        const l1 = Math.max(1e-6, Math.hypot(d1x, d1y, d1z));
        const l2 = Math.max(1e-6, Math.hypot(d2x, d2y, d2z));
        const dot = Math.max(-1, Math.min(1, (d1x * d2x + d1y * d2y + d1z * d2z) / (l1 * l2)));
        const rotDeg = (Math.acos(dot) * 180) / Math.PI;
        if (rotDeg > maxRotDeg) maxRotDeg = rotDeg;
        prev = cur;
      }
      console.log(`[SmoothCam] shot="${s.name}" maxSpeed=${maxSpeed.toFixed(2)} m/s | maxRot=${maxRotDeg.toFixed(2)}°/frame`);
    }
  }
}
