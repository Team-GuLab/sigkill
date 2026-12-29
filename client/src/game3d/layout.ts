import { MathUtils } from "three";

// 캐릭터는 y=0 평면(XZ) 위에서만 이동한다. 단위는 슬라임 지름 ≒ 1
export const KEY_WIDTH = 4.4;
/** 세로 화면은 폭이 좁고 위아래가 남는다. 3D를 불러올 때 한 번만 정한다 */
export const IS_PORTRAIT = innerHeight > innerWidth;
/** 세로로 길수록 키캡을 앞뒤로 늘여, 해설이 뜰 자리만 남기고 채운다 */
export const KEY_DEPTH = MathUtils.clamp(
  4.2 + (innerHeight / innerWidth - 1.7) * 2,
  3.6,
  4.8,
);
export const KEY_HEIGHT = 0.6;
const GAP = 0.3;

export const ARENA_WIDTH = KEY_WIDTH * 2 + GAP;
export const ARENA_DEPTH = KEY_DEPTH * 2 + GAP;

export interface Point {
  x: number;
  z: number;
}

/** 구역 중심. 2x2 배치 (1 2 / 3 4) */
export const getZoneCenter = (zone: number): Point => ({
  x: ((KEY_WIDTH + GAP) / 2) * (zone % 2 === 1 ? -1 : 1),
  z: ((KEY_DEPTH + GAP) / 2) * (zone <= 2 ? -1 : 1),
});

/** 앞줄이 서는 깊이. 그 앞은 선지 텍스트가 보이도록 비워둔다 */
export const getFrontRow = ({ z }: Point) => z - KEY_DEPTH / 2 + 1.35;

/** 뒷줄은 앞줄에 가리지 않게 사이사이에 선다 */
const SLOTS = [
  { x: 0, row: 0 },
  { x: -1.3, row: 0 },
  { x: 1.3, row: 0 },
  { x: -0.65, row: 1 },
  { x: 0.65, row: 1 },
  { x: -1.75, row: 1 },
  { x: 1.75, row: 1 },
];
export const SLOT_COUNT = SLOTS.length;

/** 구역 안에서 서는 자리 */
export const getZoneSlot = (zone: number, slot: number): Point => {
  const center = getZoneCenter(zone);
  const { x, row } = SLOTS[slot];
  return { x: center.x + x, z: getFrontRow(center) - row * 0.75 };
};

/**
 * 구역마다 userId 순서로 자리를 나눠 준다
 * - 누가 먼저 왔는지, 누구의 화면인지와 상관없어 모두가 같은 배치를 본다
 * @param zones - userId별로 서 있는 구역. 구역 밖에 있으면 null
 */
export const assignSpots = (zones: Map<number, number | null>) => {
  const spots = new Map<number, Point>();
  const counts = new Map<number, number>();
  for (const [userId, zone] of [...zones].sort(([a], [b]) => a - b)) {
    if (zone === null) continue;
    const slot = counts.get(zone) ?? 0;
    counts.set(zone, slot + 1);
    spots.set(userId, getZoneSlot(zone, Math.min(slot, SLOT_COUNT - 1)));
  }
  return spots;
};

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
    const center = getZoneCenter(1 + Math.floor(Math.random() * 4));
    spot = {
      x: center.x + (Math.random() * 2 - 1) * (KEY_WIDTH / 2 - 0.7),
      z: getFrontRow(center) - Math.random() * 1.05,
    };
    if (!isCrowded(spot, others, 1.3)) break;
  }
  return spot;
};

/** 평면 좌표가 속한 구역 번호 */
export const findZoneAt = ({ x, z }: Point, zones: number[]) =>
  zones.find(zone => {
    const center = getZoneCenter(zone);
    return (
      Math.abs(x - center.x) <= KEY_WIDTH / 2 &&
      Math.abs(z - center.z) <= KEY_DEPTH / 2
    );
  });
