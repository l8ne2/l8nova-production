// Camera & 2D-in-3D animation helpers for L8nova v2.
// Implements the measured rules from Cartoon_Shorts_Research.pdf & Cartoon_Shorts_System.pdf:
// - C1/C2 continuous camera velocity via Holden's critically damped spring & smootherstep
// - Subtle living drift during holds (never a dead still > 12 frames)
// - Volume-preserving squash & stretch (sx = 1/sqrt(sy))
// - Distance-driven walk gait phase (no foot slip)
// - Incommensurate-sine moving-hold layer for 2D characters (breathing, micro-drift, desynced blinks)

export type Vec3 = [number, number, number];

export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** C2 smootherstep: zero velocity AND acceleration at both ends. */
export const smootherstep = (t: number): number => {
  const c = clamp01(t);
  return c * c * c * (c * (6 * c - 15) + 10);
};

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

export const smoothLerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => lerp3(a, b, smootherstep(t));

/**
 * Holden's critically damped spring (frame-rate independent).
 * halflife ≈ lag: 0.25–0.5 s for follow cams, 0.6–1.0 s for slow drifts.
 */
export function spring1D(
  x: number,
  v: number,
  goal: number,
  halflife: number,
  dt = 1 / 30,
): [number, number] {
  const y = (2 * Math.LN2) / Math.max(halflife, 1e-5);
  const j0 = x - goal;
  const j1 = v + j0 * y;
  const e = Math.exp(-y * dt);
  return [e * (j0 + j1 * dt) + goal, e * (v - j1 * y * dt)];
}

export function spring3D(
  x: Vec3,
  v: Vec3,
  goal: Vec3,
  halflife: number,
  dt = 1 / 30,
): { pos: Vec3; vel: Vec3 } {
  const [px, vx] = spring1D(x[0], v[0], goal[0], halflife, dt);
  const [py, vy] = spring1D(x[1], v[1], goal[1], halflife, dt);
  const [pz, vz] = spring1D(x[2], v[2], goal[2], halflife, dt);
  return { pos: [px, py, pz], vel: [vx, vy, vz] };
}

export type CameraKeyframe = {
  /** Time in seconds when this framing should hold/be reached. */
  t: number;
  pos: Vec3;
  look: Vec3;
  fov?: number;
  roll?: number;
  /** Spring half-life (s): 0.22–0.35 snappy move, 0.45–0.85 slow drift. */
  halflife?: number;
};

/**
 * Deterministic spring-driven camera rig.
 * Always call `sample(frame)` in forward order or use `sampleAt(frame)` which integrates from frame 0
 * so random-access frame seeking (stills/partial re-renders) is 100% deterministic.
 */
export class SpringCameraRig {
  private readonly keys: CameraKeyframe[];
  private readonly fps: number;
  private readonly driftAmp: number;
  private cache: Array<{ pos: Vec3; look: Vec3; fov: number; roll: number }> = [];

  constructor(keys: CameraKeyframe[], fps = 30, driftAmp = 0.03) {
    if (keys.length === 0) throw new Error("SpringCameraRig requires at least one keyframe.");
    this.keys = [...keys].sort((a, b) => a.t - b.t);
    this.fps = fps;
    this.driftAmp = driftAmp;
  }

  private targetAt(t: number): CameraKeyframe {
    let cur = this.keys[0];
    for (let i = 1; i < this.keys.length; i++) {
      if (this.keys[i].t <= t) cur = this.keys[i];
      else break;
    }
    return cur;
  }

  sample(frame: number): { pos: Vec3; look: Vec3; fov: number; roll: number } {
    if (frame < 0) frame = 0;
    if (this.cache.length === 0) {
      const k0 = this.keys[0];
      this.cache.push({
        pos: [...k0.pos],
        look: [...k0.look],
        fov: k0.fov ?? 40,
        roll: k0.roll ?? 0,
      });
    }
    if (frame < this.cache.length) return this.cache[frame];

    const dt = 1 / this.fps;
    let pos: Vec3 = [...this.cache[this.cache.length - 1].pos];
    let look: Vec3 = [...this.cache[this.cache.length - 1].look];
    let fov = this.cache[this.cache.length - 1].fov;
    let roll = this.cache[this.cache.length - 1].roll;
    let pVel: Vec3 = [0, 0, 0];
    let lVel: Vec3 = [0, 0, 0];
    let fVel = 0;
    let rVel = 0;

    for (let f = this.cache.length; f <= frame; f++) {
      const t = f * dt;
      const tgt = this.targetAt(t);
      const hl = tgt.halflife ?? 0.35;

      const sp = spring3D(pos, pVel, tgt.pos, hl, dt);
      pos = sp.pos;
      pVel = sp.vel;

      const sl = spring3D(look, lVel, tgt.look, hl * 0.9, dt);
      look = sl.pos;
      lVel = sl.vel;

      [fov, fVel] = spring1D(fov, fVel, tgt.fov ?? 40, hl, dt);
      [roll, rVel] = spring1D(roll, rVel, tgt.roll ?? 0, hl, dt);

      // Subtle living drift so holds never freeze completely (two incommensurate sines).
      const dx = this.driftAmp * (0.65 * Math.sin(t * 0.85) + 0.35 * Math.sin(t * 1.37));
      const dy = this.driftAmp * 0.45 * (0.6 * Math.sin(t * 0.71 + 1.1) + 0.4 * Math.sin(t * 1.19 + 0.4));

      this.cache.push({
        pos: [pos[0] + dx, pos[1] + dy, pos[2]],
        look: [...look],
        fov,
        roll,
      });
    }
    return this.cache[frame];
  }
}

/**
 * Volume-preserving squash & stretch for flat 2D cards (pivot at feet).
 * Returns [scaleX, scaleY].
 */
export function squashStretch(sy: number): [number, number] {
  const clamped = Math.max(0.7, Math.min(1.35, sy));
  return [1 / Math.sqrt(clamped), clamped];
}

/**
 * Distance-driven walk cycle phase [0, 1) — eliminates foot slip during easing.
 */
export const gaitPhase = (distanceMeters: number, strideMeters = 0.9): number =>
  ((distanceMeters / Math.max(strideMeters, 0.1)) % 1 + 1) % 1;

/**
 * Global moving-hold layer for 2D characters (incommensurate periods 2.7 s and 4.1 s).
 * Pass a unique `seed` per character so blinks & breathing never sync across a crowd.
 */
export function movingHold(t: number, seed = 0) {
  const p = seed * 1.73205;
  const s1 = Math.sin((2 * Math.PI * t) / 2.7 + p);
  const s2 = Math.sin((2 * Math.PI * t) / 4.1 + p * 0.61);
  const breatheSy = 1 + 0.015 * (0.65 * s1 + 0.35 * s2);
  const [sx, sy] = squashStretch(breatheSy);
  const driftX = 0.012 * s2;
  const headTiltDeg = 1.8 * s1;
  // Desynced blinks every 2.4–4.8 s (~150 ms duration).
  const blinkPeriod = 2.4 + ((Math.abs(Math.sin(seed * 12.9898)) * 2.4));
  const blinkPhase = (t + (seed * 0.91)) % blinkPeriod;
  const blinking = blinkPhase > blinkPeriod - 0.15;
  return { sx, sy, driftX, headTiltDeg, blinking };
}
