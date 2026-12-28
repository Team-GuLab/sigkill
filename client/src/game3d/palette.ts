import type { SlimeColor } from "./look";

/**
 * 3D 경기장의 색
 * - 바닥은 옅게, 캐릭터는 그보다 또렷하게 둔다. 톤을 바꿀 때는 이 파일만 고친다
 */

/** 구역 1~4의 키캡 옆면, 번호, 키 사이로 새는 불빛 */
export const ZONES = [
  { skirt: "#9ab3da", number: "#6b84ac", glow: "#7b9cd4" },
  { skirt: "#baa4da", number: "#8b75ac", glow: "#9b8dd4" },
  { skirt: "#e4be7c", number: "#a5823f", glow: "#c5a776" },
  { skirt: "#e19cb5", number: "#b26d87", glow: "#c185af" },
];
export const CAP = "#fbf8f1";
export const CAP_TEXT = "#2e364d";
export const CORRECT = { skirt: "#5ac17f", mark: "#3f9d63", cap: "#e7f7eb" };
export const WRONG = { skirt: "#d69293", mark: "#b9666a", cap: "#f4eae9" };
/** 시상대 1~3등의 단과 숫자 */
export const PODIUM_COLORS = [
  { skirt: ZONES[2].skirt, number: "#74531a" },
  { skirt: ZONES[0].skirt, number: "#34507f" },
  { skirt: ZONES[3].skirt, number: "#84395a" },
];
/** 내가 고른 키캡과 내 캐릭터의 표시 */
export const MINE = "#558eec";

export const CASE = "#505871";
export const DESK_SHADOW = "#3c4a6c";

export const SLIMES: Record<SlimeColor, string> = {
  BLUE: "#558eec",
  PINK: "#f189b5",
  GREEN: "#56c39e",
  PURPLE: "#a58eea",
  ORANGE: "#ef9a60",
  YELLOW: "#ecc653",
  RED: "#e2535f",
  LIME: "#a9d24a",
  SKY: "#62cdec",
  MAGENTA: "#cf62c4",
  CHOCO: "#a8745a",
  GRAY: "#8791a8",
};

export const INK = "#1d2438";
export const NAVY = "#3a4259";
export const STEEL = "#a9b4c8";
export const RED = "#d3505c";
export const GOLD = "#e8c26f";
export const LEAF = "#64c378";
export const PINK = "#f39dac";
export const WOOD = "#bd8757";
/** 눈에 확 띄어야 하는 코스튬의 색. 소품보다 진하다 */
export const WHITE = "#ffffff";
export const SCARLET = "#e23340";
export const VIOLET = "#5b45c9";
export const SHARK_BLUE = "#5f86a8";
export const FROG_GREEN = "#5cc04a";
export const PUMPKIN_ORANGE = "#f5882b";
