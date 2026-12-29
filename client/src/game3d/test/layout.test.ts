import { getZoneSlot, isCrowded, type Point, SLOT_COUNT } from "../layout";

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
});
