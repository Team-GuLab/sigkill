import {
  assignSpots,
  getZoneSlot,
  isCrowded,
  type Point,
  SLOT_COUNT,
} from "../layout";

describe("구역 안의 자리", () => {
  it("일곱 명이 같은 구역을 골라도 서로 다른 자리에 선다", () => {
    for (const zone of [1, 2, 3, 4]) {
      const taken: Point[] = [];
      for (let slot = 0; slot < SLOT_COUNT; slot++) {
        const spot = getZoneSlot(zone, slot);
        expect(isCrowded(spot, taken, 0.8)).toBe(false);
        taken.push(spot);
      }
    }
  });

  it("들어온 순서가 달라도 모두에게 같은 자리를 준다", () => {
    const mine = assignSpots(
      new Map([
        [7, 3],
        [2, 3],
        [5, null],
        [4, 1],
      ]),
    );
    const theirs = assignSpots(
      new Map([
        [4, 1],
        [2, 3],
        [7, 3],
        [5, null],
      ]),
    );
    for (const [userId, spot] of mine) {
      expect(theirs.get(userId)).toEqual(spot);
    }
    expect(mine.get(2)).toEqual(getZoneSlot(3, 0));
    expect(mine.get(7)).toEqual(getZoneSlot(3, 1));
    expect(mine.has(5)).toBe(false);
  });
});
