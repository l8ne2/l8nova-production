// SmoothSplineCameraRig v2 — PCHIP + Gaussian smoothing + single-bell & continuous micro-push
// Compatible with existing v1 scenes (all new SmoothShotDef fields are optional).
// Designed to satisfy smooth_camera.py:
//  - 0 shakes, 0 sudden zooms
//  - single bell-curve move per transition (1 speed peak, no stop-go)
//  - continuous micro-push (+0.07 to +0.13 %/frame) so longest dead rest <= 13 f

export interface SmoothCamKey {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  /** Roulis / inclinaison latérale en degrés (optionnel, défaut 0). */
  bank?: number;
}

export interface SmoothShotDef {
  name: string;
  start: number;
  /** Écart-type du lissage gaussien en secondes (défaut 0.16). */
  sd?: number;
  /**
   * "bell" : courbe quintique pure entre le premier et le dernier keyframe (1 seul pic garanti).
   * "pchip" : interpolation PCHIP monotone + lissage gaussien (défaut).
   */
  easeMode?: "pchip" | "bell";
  /**
   * Zoom-in continu anti-fixe (% par frame, ex. 0.0010 = 0.10 %/frame).
   * Défaut 0 pour compatibilité v1; mettre ~0.0010 sur les nouveaux plans.
   */
  microPushPerFrame?: number;
  /**
   * Légère translation continue du point d'origine par seconde (m/s) pour éviter tout plan mort.
   */
  driftPerSec?: [number, number, number];
  keys: SmoothCamKey[];
}

export interface SmoothCamSample {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  /** Angle de roulis en radians (compatible FrameState.cam.roll). */
  roll: number;
  focusDist: number;
}

interface CompiledShot {
  name: string;
  start: number;
  t0: number;
  t1: number;
  dt: number;
  n: number;
  microPushPerFrame: number;
  driftPerSec: [number, number, number];
  /** Table plate de longueur n * 9 : [px, py, pz, dx, dy, dz, dist, fov, bankDeg] */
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
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  return h00 * ys[lo] + h10 * h * ms[lo] + h01 * ys[lo + 1] + h11 * h * ms[lo + 1];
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
  for (let i = 0; i < n; i++) {
    src[i * stride + offset] = tmp[i];
  }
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
      for (let c = 0; c < CH; c++) {
        data[i * CH + c] = raw[c][0] + (raw[c][last] - raw[c][0]) * u;
      }
    }
  } else {
    const slopes = raw.map((ys) => pchipSlopes(ts, ys));
    for (let i = 0; i < n; i++) {
      const t = Math.min(t1, t0 + i * dt);
      for (let c = 0; c < CH; c++) {
        data[i * CH + c] = evalPchip(ts, raw[c], slopes[c], t);
      }
    }
    const sigmaSamples = sd / dt;
    for (let c = 0; c < CH; c++) {
      gaussianSmoothChannel(data, n, CH, c, sigmaSamples);
    }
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

    const get = (c: number) =>
      shot.data[i0 * CH + c] * (1 - alpha) + shot.data[i1 * CH + c] * alpha;

    const elapsed = Math.max(0, t - shot.start);
    const px = get(0) + shot.driftPerSec[0] * elapsed;
    const py = get(1) + shot.driftPerSec[1] * elapsed;
    const pz = get(2) + shot.driftPerSec[2] * elapsed;
    let dx = get(3), dy = get(4), dz = get(5);
    const dLen = Math.max(1e-6, Math.hypot(dx, dy, dz));
    dx /= dLen; dy /= dLen; dz /= dLen;
    const dist = Math.max(0.05, get(6));
    // Continuous subtle zoom-in (never dead, ~0.09–0.12 %/frame)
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

  /** Mesure vitesse max et rotation max par frame (anti-saccade, style animation-engine). */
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
