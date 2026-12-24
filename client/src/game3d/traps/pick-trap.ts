import { TRAP_TYPES, type TrapType } from "../types";

/** 같은 seed면 항상 같은 순서로 0~1 값을 내는 난수 (mulberry32) */
const createRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/**
 * 이번 라운드에 쓸 함정을 고른다
 * - 게임마다 순서를 섞어 하나씩 쓰므로 같은 함정이 연달아 나오지 않는다
 * - 게임 ID로 섞어서 같은 게임을 하는 모두가 같은 연출을 본다
 */
export const pickTrap = (gameId: number, round: number): TrapType => {
  const random = createRandom(gameId);
  const order = [...TRAP_TYPES];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order[round % order.length];
};
