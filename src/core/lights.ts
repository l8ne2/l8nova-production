// Light presets per atmosphere/time of day (v2: adds sunset & storm with blue/violet shadows, no pure black).
export type C3 = [number, number, number];
export type LightKey = "day" | "golden" | "sunset" | "storm" | "night" | "indoor";

export type LightPreset = {
  az: number;
  el: number;
  lit: C3;
  shade: C3;
  lift: C3;
  lambert: number;
  sideK: number;
  term: number;
  charTint: C3;
  charShade: number;
  charGrad: number;
  bodyGrad: number;
  sideTint: C3;
  blob: C3;
  actorShadow: boolean;
  top: string;
  hor: string;
  skyCurve: C3;
  fog: string;
  fogNear: number;
  fogFar: number;
  sunDisc: string;
  sunCol: string;
  sunI: number;
  sky: string;
  ground: string;
  hemiI: number;
  bias: number;
  normalBias: number;
};

export const LIGHTS: Record<LightKey, LightPreset> = {
  day: {
    az: 75,
    el: 48,
    lit: [1.58, 1.5, 1.33],
    shade: [0.3, 0.29, 0.36],
    lift: [0.05, 0.06, 0.11],
    lambert: 0.35,
    sideK: 0.84,
    term: 0.2,
    charTint: [1.0, 0.94, 0.92],
    charShade: 0.86,
    charGrad: 0.07,
    bodyGrad: 0.2,
    sideTint: [0.92, 0.9, 0.96],
    blob: [0.62, 0.58, 0.58],
    actorShadow: false,
    top: "#3e7fd2",
    hor: "#b8d0ec",
    skyCurve: [0.0, 0.5, 0.6],
    fog: "#b8d0ec",
    fogNear: 25,
    fogFar: 300,
    sunDisc: "#000000",
    sunCol: "#fff3e0",
    sunI: 2.8,
    sky: "#dcecff",
    ground: "#b49a78",
    hemiI: 0.55,
    bias: -0.00025,
    normalBias: 0.015,
  },
  golden: {
    az: 115,
    el: 22,
    lit: [1.55, 0.92, 0.48],
    shade: [0.22, 0.21, 0.38],
    lift: [0.05, 0.06, 0.14],
    lambert: 0.35,
    sideK: 0.82,
    term: 0.12,
    charTint: [1.0, 0.85, 0.68],
    charShade: 0.88,
    charGrad: 0.09,
    bodyGrad: 0.24,
    sideTint: [0.85, 0.82, 0.96],
    blob: [0.68, 0.66, 0.82],
    actorShadow: true,
    top: "#6a4f8c",
    hor: "#ffd08a",
    skyCurve: [0.05, 0.6, 1.0],
    fog: "#efb489",
    fogNear: 40,
    fogFar: 340,
    sunDisc: "#ffcf9e",
    sunCol: "#ffab5e",
    sunI: 4.8,
    sky: "#d8b0b8",
    ground: "#8a6a60",
    hemiI: 0.5,
    bias: -0.0005,
    normalBias: 0.025,
  },
  sunset: {
    az: 130,
    el: 14,
    lit: [1.62, 0.78, 0.42],
    shade: [0.2, 0.19, 0.42],
    lift: [0.06, 0.05, 0.16],
    lambert: 0.34,
    sideK: 0.8,
    term: 0.14,
    charTint: [1.0, 0.82, 0.68],
    charShade: 0.86,
    charGrad: 0.1,
    bodyGrad: 0.25,
    sideTint: [0.82, 0.78, 0.98],
    blob: [0.62, 0.58, 0.82],
    actorShadow: true,
    top: "#513b78",
    hor: "#ff9e6d",
    skyCurve: [0.08, 0.58, 1.0],
    fog: "#e09684",
    fogNear: 32,
    fogFar: 280,
    sunDisc: "#ffd5a8",
    sunCol: "#ff8c4c",
    sunI: 4.4,
    sky: "#c79ac2",
    ground: "#6c5266",
    hemiI: 0.48,
    bias: -0.00045,
    normalBias: 0.022,
  },
  storm: {
    az: 60,
    el: 28,
    lit: [0.82, 0.94, 1.18],
    shade: [0.16, 0.2, 0.34],
    lift: [0.04, 0.06, 0.12],
    lambert: 0.42,
    sideK: 0.76,
    term: 0.24,
    charTint: [0.86, 0.92, 1.0],
    charShade: 0.84,
    charGrad: 0.08,
    bodyGrad: 0.22,
    sideTint: [0.74, 0.82, 0.96],
    blob: [0.5, 0.56, 0.72],
    actorShadow: true,
    top: "#22334d",
    hor: "#5a728f",
    skyCurve: [0.0, 0.48, 0.85],
    fog: "#4f6682",
    fogNear: 18,
    fogFar: 180,
    sunDisc: "#000000",
    sunCol: "#b8d2f2",
    sunI: 1.9,
    sky: "#4b6280",
    ground: "#263344",
    hemiI: 0.52,
    bias: -0.00035,
    normalBias: 0.02,
  },
  night: {
    az: 50,
    el: 32,
    lit: [0.58, 0.7, 1.05],
    shade: [0.1, 0.12, 0.24],
    lift: [0.02, 0.03, 0.08],
    lambert: 0.4,
    sideK: 0.78,
    term: 0.25,
    charTint: [0.78, 0.84, 1.0],
    charShade: 0.8,
    charGrad: 0.08,
    bodyGrad: 0.22,
    sideTint: [0.68, 0.74, 0.94],
    blob: [0.45, 0.48, 0.65],
    actorShadow: true,
    top: "#101936",
    hor: "#2d4374",
    skyCurve: [0.0, 0.45, 0.9],
    fog: "#243763",
    fogNear: 20,
    fogFar: 220,
    sunDisc: "#e6eeff",
    sunCol: "#9cbcff",
    sunI: 1.8,
    sky: "#283a66",
    ground: "#181e30",
    hemiI: 0.35,
    bias: -0.0004,
    normalBias: 0.02,
  },
  indoor: {
    az: 120,
    el: 55,
    lit: [1.38, 1.28, 1.12],
    shade: [0.28, 0.25, 0.32],
    lift: [0.06, 0.05, 0.08],
    lambert: 0.38,
    sideK: 0.85,
    term: 0.25,
    charTint: [1.0, 0.95, 0.88],
    charShade: 0.86,
    charGrad: 0.06,
    bodyGrad: 0.18,
    sideTint: [0.9, 0.88, 0.94],
    blob: [0.58, 0.54, 0.56],
    actorShadow: true,
    top: "#3b322c",
    hor: "#685648",
    skyCurve: [0.0, 0.5, 0.8],
    fog: "#5a4a3f",
    fogNear: 25,
    fogFar: 180,
    sunDisc: "#000000",
    sunCol: "#ffe6c4",
    sunI: 2.5,
    sky: "#e6d8c5",
    ground: "#78624d",
    hemiI: 0.6,
    bias: -0.0003,
    normalBias: 0.018,
  },
};

export type WorldLook = {
  sky: { c: string[]; e: number[] };
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;
  sat: number;
  cloud: { lit: string; mid: string; shade: string };
};

export const LOOK: Record<LightKey, WorldLook> = {
  day: {
    sky: { c: ["#b8d0ec", "#9cbfea", "#6a9fe0", "#4f8cdb", "#3373cc"], e: [0, 3, 8, 16, 40] },
    water: { near: "#22a7b6", mid: "#167fb2", far: "#1a5596", crest: "#7ddfe8", trough: "#0e4a80", glint: "#ffffff", shade: [0.5, 0.56, 0.72] },
    cloud: { lit: "#fbf8f1", mid: "#e1e5f3", shade: "#c3cbe9" },
    bounce: [0, 0, 0],
    sat: 1.08,
  },
  golden: {
    sky: { c: ["#ffc47c", "#f7ae78", "#e8967c", "#c4848e", "#8a6f8a"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e3a6e", mid: "#355f96", far: "#d4a48e", crest: "#d9a088", trough: "#16294f", glint: "#ffe2b0", shade: [0.42, 0.46, 0.72] },
    cloud: { lit: "#ffd2a8", mid: "#f2a08f", shade: "#a98fc4" },
    bounce: [0.04, 0.02, 0.0],
    sat: 1.08,
  },
  sunset: {
    sky: { c: ["#ff9e6d", "#f08578", "#cc6f8c", "#8e5896", "#513b78"], e: [0, 4, 10, 20, 42] },
    water: { near: "#1c2f63", mid: "#2d4c86", far: "#c9857c", crest: "#f2a48c", trough: "#15214a", glint: "#ffd7a8", shade: [0.4, 0.42, 0.74] },
    cloud: { lit: "#ffc79e", mid: "#e38c9a", shade: "#8b6fa8" },
    bounce: [0.05, 0.02, 0.01],
    sat: 1.12,
  },
  storm: {
    sky: { c: ["#6a809c", "#546b87", "#3f5572", "#2d405c", "#1e2c44"], e: [0, 4, 10, 22, 42] },
    water: { near: "#18334a", mid: "#1d3e59", far: "#2b4d68", crest: "#a7c8de", trough: "#112233", glint: "#dcebff", shade: [0.38, 0.46, 0.62] },
    cloud: { lit: "#9bb0c8", mid: "#637a96", shade: "#3a4d66" },
    bounce: [0.0, 0.01, 0.03],
    sat: 0.96,
  },
  night: {
    sky: { c: ["#2c4270", "#22345e", "#19284c", "#121d3b", "#0b1329"], e: [0, 4, 10, 22, 42] },
    water: { near: "#142442", mid: "#1b3158", far: "#27416e", crest: "#7c9bd4", trough: "#0b1428", glint: "#dce8ff", shade: [0.35, 0.4, 0.6] },
    cloud: { lit: "#6f86ba", mid: "#4b5f91", shade: "#2f3d66" },
    bounce: [0.0, 0.01, 0.03],
    sat: 0.92,
  },
  indoor: {
    sky: { c: ["#685648", "#59483b", "#493b30", "#3a2e25", "#2b221b"], e: [0, 5, 12, 24, 45] },
    water: { near: "#24495e", mid: "#1d3b4d", far: "#162d3b", crest: "#85b8cf", trough: "#0e1d26", glint: "#fff0d4", shade: [0.4, 0.44, 0.52] },
    cloud: { lit: "#e6d8c5", mid: "#cbbba7", shade: "#998977" },
    bounce: [0.03, 0.02, 0.01],
    sat: 1.0,
  },
};
