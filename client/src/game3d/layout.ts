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

/** 문제 시작 전 대기 자리 (가운데 스페이스바) */
export const getStartSlot = (index: number, count: number): Point => ({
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
