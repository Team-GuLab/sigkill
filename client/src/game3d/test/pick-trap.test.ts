import { pickTrap } from "../traps/pick-trap";
import { TRAP_TYPES } from "../types";

const ROUNDS = [1, 2, 3, 4, 5];

describe("라운드별 함정", () => {
  it("한 게임의 다섯 라운드에서 모두 다른 함정이 나온다", () => {
    for (let gameId = 1; gameId <= 200; gameId++) {
      const traps = ROUNDS.map(round => pickTrap(gameId, round));
      expect(new Set(traps).size).toBe(ROUNDS.length);
    }
  });

  it("같은 게임, 같은 라운드에서는 누구에게나 같은 함정이 나온다", () => {
    expect(ROUNDS.map(round => pickTrap(7, round))).toEqual(
      ROUNDS.map(round => pickTrap(7, round)),
    );
  });

  it("첫 라운드부터 모든 함정이 고르게 나온다", () => {
    const counts = new Map<string, number>();
    for (let gameId = 1; gameId <= 600; gameId++) {
      const trap = pickTrap(gameId, 1);
      counts.set(trap, (counts.get(trap) ?? 0) + 1);
    }
    for (const type of TRAP_TYPES) {
      expect(counts.get(type)).toBeGreaterThan(60);
    }
  });
});
