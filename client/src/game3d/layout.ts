// 캐릭터는 y=0 평면(XZ) 위에서만 이동한다. 단위는 슬라임 지름 ≒ 1
export const KEY_WIDTH = 4.4;
export const KEY_DEPTH = 3.6;
export const KEY_HEIGHT = 0.6;
export const START_DEPTH = 1.5;
const GAP = 0.3;

export const ARENA_WIDTH = KEY_WIDTH * 2 + GAP;
export const ARENA_DEPTH = KEY_DEPTH * 2 + START_DEPTH + GAP * 2;

export interface Point {
  x: number;
  z: number;
}

/** 구역 중심. 2x2 배치 (1 2 / 3 4) */
export const getZoneCenter = (zone: number): Point => ({
  x: ((KEY_WIDTH + GAP) / 2) * (zone % 2 === 1 ? -1 : 1),
  z: ((START_DEPTH + KEY_DEPTH) / 2 + GAP) * (zone <= 2 ? -1 : 1),
});

/** 구역 안에서 서는 자리. 앞쪽은 선지 텍스트가 보이도록 비워둔다 */
export const getZoneSlot = (zone: number, slot: number): Point => {
  const center = getZoneCenter(zone);
  const column = [0, -1, 1][slot % 3];
  const row = Math.floor(slot / 3) % 2;
  return { x: center.x + column * 1.3, z: center.z - 0.25 - row * 0.9 };
};

const spread = (index: number, count: number) =>
  (index - (count - 1) / 2) * Math.min(1.45, (ARENA_WIDTH - 1) / count);

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export const isCrowded = (point: Point, others: Point[], gap: number) =>
  others.some(other => distance(point, other) < gap);

/**
 * 문제를 풀기 전에 서 있을 임의의 자리
 * - 선택과 무관한 시각적 배치이며, 선지 텍스트와 다른 캐릭터를 피한다
 */
export const getRandomSpot = (others: Point[]): Point => {
  let spot: Point = { x: 0, z: 0 };
  for (let attempt = 0; attempt < 30; attempt++) {
    const zone = Math.floor(Math.random() * 5);
    const offset = Math.random() * 2 - 1;
    if (zone === 0) {
      spot = { x: offset * (ARENA_WIDTH / 2 - 0.7), z: 0 };
    } else {
      const center = getZoneCenter(zone);
      spot = {
        x: center.x + offset * (KEY_WIDTH / 2 - 0.7),
        z: center.z - 0.25 - Math.random() * 0.9,
      };
    }
    if (!isCrowded(spot, others, 1.3)) break;
  }
  return spot;
};

/** 우승자가 모이는 자리 (가운데 스페이스바) */
export const getCenterSlot = (index: number, count: number): Point => ({
  x: spread(index, count),
  z: 0,
});

/** 탈락한 유령이 관전하는 자리 (경기장 뒤편) */
export const getGhostSlot = (index: number, count: number): Point => ({
  x: spread(index, count),
  z: -ARENA_DEPTH / 2 - 0.6,
});

/** 평면 좌표가 속한 구역 번호 */
export const findZoneAt = ({ x, z }: Point, zones: number[]) =>
  zones.find(zone => {
    const center = getZoneCenter(zone);
    return (
      Math.abs(x - center.x) <= KEY_WIDTH / 2 &&
      Math.abs(z - center.z) <= KEY_DEPTH / 2
    );
  });
