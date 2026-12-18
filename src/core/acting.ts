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
