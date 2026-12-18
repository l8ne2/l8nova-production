// Story-agnostic character factory for L8nova (builds distinct casts per story without a permanent hero).
import type { Outfit, Build, Expr } from "./toon";

export type CharacterArchetype = {
  build?: Build;
  skin?: string;
  jacket: string;
  pants: string;
  boots: string;
  hair?: string;
  hat?: Outfit["hat"];
  cap?: string;
  dress?: string;
  belt?: string | null;
  sash?: string;
  buttons?: string;
  moustache?: string;
  apron?: string;
};

export const SKIN_TONES = ["#ffe2c2", "#f5c9a0", "#ecd0b6", "#c99067", "#8d5b3e"];

export function createOutfit(cfg: CharacterArchetype): Outfit {
  return {
    jacket: cfg.jacket,
    pants: cfg.pants,
    boots: cfg.boots,
    skin: cfg.skin ?? SKIN_TONES[0],
    build: cfg.build ?? "adult",
    hat: cfg.hat ?? (cfg.hair ? "hair" : null),
    hair: cfg.hair,
    cap: cfg.cap,
    dress: cfg.dress,
    belt: cfg.belt,
    sash: cfg.sash,
    buttons: cfg.buttons,
    moustache: cfg.moustache,
    apron: cfg.apron,
  };
}

export type StoryCharacterMotion = {
  walkCycleSpeed?: number;
  expression: Expr;
  action: "stand" | "stroll" | "march" | "run" | "sit" | "fall";
  waveSpeed?: number;
  headTiltDeg?: number;
};
