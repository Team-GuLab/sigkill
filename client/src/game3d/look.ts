export const SLIME_COLORS = [
  "BLUE",
  "PINK",
  "GREEN",
  "PURPLE",
  "ORANGE",
  "YELLOW",
  "RED",
  "LIME",
  "SKY",
  "MAGENTA",
  "CHOCO",
  "GRAY",
] as const;

/** 사람이 고를 수 있는 장신구 */
export const ACCESSORIES = [
  "NONE",
  "HERO",
  "SANTA",
  "NINJA",
  "WIZARD",
  "VIKING",
  "SHARK",
  "FROG",
  "PUMPKIN",
  "ASTRONAUT",
  "UNICORN",
  "HEADPHONES",
  "RIBBON",
  "SPROUT",
  "GLASSES",
  "CAP",
  "PROPELLER",
] as const;

export type SlimeColor = (typeof SLIME_COLORS)[number];
/** ANTENNA는 봇 전용 */
export type Accessory = (typeof ACCESSORIES)[number] | "ANTENNA";

/** 캐릭터 외형. 서버가 정한 값이라 모든 화면에서 같은 모습이다 */
export interface Look {
  color: SlimeColor;
  accessory: Accessory;
}

/** 누구의 것도 아닌 캐릭터를 보여줄 때 쓴다 */
export const DEFAULT_LOOK: Look = { color: "BLUE", accessory: "HEADPHONES" };
