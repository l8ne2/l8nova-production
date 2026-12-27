// src/core/acting.ts — Helpers d'acting vivant pour personnages 2D L8NOVA v3
// (déplacements synchronisés, apesanteur, sursauts squash/stretch, aucune pose figée > 12 frames).
export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Déplace un personnage d'un point A à un point B et calcule sa phase de marche réelle. */
export function walkPath(
  t: number,
  t0: number,
  t1: number,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): { x: number; z: number; moving: boolean; phase: number; dirX: number; dirZ: number } {
  const u = smootherstep(t0, t1, t);
  const x = fromX + (toX - fromX) * u;
  const z = fromZ + (toZ - fromZ) * u;
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz);
  const moving = t > t0 && t < t1 && dist > 0.05;
  const phase = (dist * u) * 2.2;
  return {
    x,
    z,
    moving,
    phase,
    dirX: dist > 0.01 ? dx / dist : 0,
    dirZ: dist > 0.01 ? dz / dist : 1,
  };
}

/** Effet de flottement naturel en microgravité (apesanteur ISS). */
export function zeroGFloat(t: number, seed = 1, ampY = 0.14, ampTilt = 7): { y: number; tilt: number; headTilt: number } {
  return {
    y: 0.18 + Math.sin(t * 1.45 + seed * 1.7) * ampY,
    tilt: Math.sin(t * 0.95 + seed * 2.3) * ampTilt,
    headTilt: Math.sin(t * 1.3 + seed * 3.1) * (ampTilt * 0.8),
  };
}

/** Sursaut/réaction (squash & stretch conservant le volume : sx = 1/sqrt(sy)). */
export function popReact(t: number, hitT: number, duration = 0.35, peak = 1.18): { sy: number; sx: number } {
  const dt = t - hitT;
  if (dt < 0 || dt > duration) return { sy: 1, sx: 1 };
  const decay = Math.exp(-dt * 9.0);
  const sy = 1 + (peak - 1) * Math.sin((dt / duration) * Math.PI * 2.5) * decay;
  return { sy, sx: 1 / Math.sqrt(Math.max(0.5, sy)) };
}

/**
 * Rebond court style Ricks Clips (docs/movimento.md) : dépasse la cible puis se stabilise.
 * Recommandé : expression/icône overshoot=0.12 (2 osc.), texte 0.05, caméra max 0.03 (1 osc.).
 */
export function bounceReact(
  t: number,
  hitT: number,
  duration = 0.42,
  overshoot = 0.12,
  oscillations = 2,
): { sy: number; sx: number; value: number } {
  const dt = t - hitT;
  if (dt <= 0) return { sy: 1, sx: 1, value: 0 };
  if (dt >= duration) return { sy: 1, sx: 1, value: 1 };
  const x = dt / duration;
  const c = 0.42;
  let value: number;
  if (x < c) {
    const u = x / c;
    value = (1 + overshoot) * u * u * (3 - 2 * u);
  } else {
    const u = (x - c) / (1 - c);
    value = 1 + overshoot * Math.cos(u * Math.PI * (oscillations + 0.5)) * Math.pow(1 - u, 2.2);
  }
  const sy = 1 + (value - 1) * 0.9;
  return { sy, sx: 1 / Math.sqrt(Math.max(0.5, sy)), value };
}

/** Course rapide entre A et B avec inclinaison dynamique vers l'avant. */
export function runPath(
  t: number,
  t0: number,
  t1: number,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): { x: number; z: number; moving: boolean; phase: number; dirX: number; dirZ: number; tilt: number } {
  const w = walkPath(t, t0, t1, fromX, fromZ, toX, toZ);
  const lean = w.moving ? (w.dirX >= 0 ? 9.5 : -9.5) : 0;
  return { ...w, phase: w.phase * 1.85, tilt: lean };
}

/** Saut parabolique cartoon avec anticipation (crouch) et squash/stretch à l'atterrissage. */
export function jumpArc(
  t: number,
  t0: number,
  duration = 0.72,
  height = 0.65,
): { dy: number; sy: number; sx: number; inAir: boolean } {
  const dt = t - t0;
  if (dt < 0 || dt > duration) return { dy: 0, sy: 1, sx: 1, inAir: false };
  const u = dt / duration;
  if (u < 0.14) {
    // Anticipation crouch
    const k = u / 0.14;
    const sy = 1 - 0.18 * Math.sin(k * Math.PI * 0.5);
    return { dy: 0, sy, sx: 1 / Math.sqrt(Math.max(0.5, sy)), inAir: false };
  }
  if (u > 0.86) {
    // Landing squash settle
    const k = (u - 0.86) / 0.14;
    const sy = 1 - 0.2 * Math.sin((1 - k) * Math.PI * 0.5);
    return { dy: 0, sy, sx: 1 / Math.sqrt(Math.max(0.5, sy)), inAir: false };
  }
  const airU = (u - 0.14) / 0.72;
  const dy = 4 * height * airU * (1 - airU);
  const sy = 1 + 0.14 * Math.sin(airU * Math.PI);
  return { dy, sy, sx: 1 / Math.sqrt(Math.max(0.5, sy)), inAir: true };
}

/** Tremblement nerveux (panique, froid, choc) entre t0 et t1. */
export function shiver(t: number, t0: number, t1: number, ampX = 0.045, freq = 34): number {
  if (t < t0 || t > t1) return 0;
  return Math.sin(t * freq) * ampX;
}

/** Recul brusque sous le choc (explosion, vagues, surprise) puis retour élastique. */
export function recoilBack(t: number, hitT: number, duration = 0.55, dist = 0.35): { dx: number; tilt: number } {
  const dt = t - hitT;
  if (dt <= 0 || dt >= duration) return { dx: 0, tilt: 0 };
  const u = dt / duration;
  const curve = Math.sin(u * Math.PI) * Math.pow(1 - u, 1.35);
  return { dx: -dist * curve, tilt: -14 * curve };
}

/** Hochement de tête affirmatif (en degrés) synchronisé à la voix. */
export function headNod(t: number, t0: number, t1: number, freq = 5.5, ampDeg = 7): number {
  if (t < t0 || t > t1) return 0;
  const env = Math.sin(clamp01((t - t0) / Math.max(0.05, t1 - t0)) * Math.PI);
  return Math.sin(t * freq * Math.PI) * ampDeg * env;
}

/** Secousse latérale "non / impossible" (déplacement X subtil). */
export function headShake(t: number, t0: number, t1: number, freq = 10, ampX = 0.035): number {
  if (t < t0 || t > t1) return 0;
  const env = Math.sin(clamp01((t - t0) / Math.max(0.05, t1 - t0)) * Math.PI);
  return Math.sin(t * freq * Math.PI) * ampX * env;
}

/** Clignement d'yeux naturel périodique pour éviter les regards figés. */
export function autoBlink(t: number, seed = 1, interval = 3.2, duration = 0.14): boolean {
  const phase = (t + seed * 1.17) % interval;
  return phase < duration;
}

/** Respiration subtile continue (sy, tilt, headTilt) pour garder les personnages vivants. */
export function idleBreath(t: number, seed = 1): { sy: number; tilt: number; headTilt: number } {
  const s = seed * 2.13;
  return {
    sy: 1 + Math.sin(t * 2.2 + s) * 0.014,
    tilt: Math.sin(t * 1.1 + s) * 1.2,
    headTilt: Math.sin(t * 1.55 + s * 1.4) * 2.1,
  };
}
