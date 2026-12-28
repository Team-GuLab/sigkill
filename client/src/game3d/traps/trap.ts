import { MathUtils, type Object3D, type PerspectiveCamera } from "three";
import type { Character } from "../character";
import type { Effects } from "../effects";
import type { Keycap } from "../keycap";
import type { Point } from "../layout";

/** 함정이 등장한 뒤 실제로 타격하기까지 걸리는 시간(초) */
export const STRIKE_DELAY = 0.7;
const LEAVE_AT = 1.5;
export const TRAP_DURATION = 1.8;

export interface TrapTarget {
  /** 타격 지점 */
  center: Point;
  /** 노리는 키캡. 없으면 정답 구역에 서 있던 한 명만 노리는 작은 함정 */
  keycap?: Keycap;
  victims: Character[];
  /** 고양이 얼굴처럼 한 번만 등장하는 소품을 맡는지 여부 */
  isFirst: boolean;
}

export interface TrapStage {
  effects: Effects;
  camera: PerspectiveCamera;
}

export interface Trap {
  group: Object3D;
  /** 타격 순간의 화면 흔들림(0~1) */
  shake: number;
  /** @param elapsed - 함정이 등장한 뒤 흐른 시간(초) */
  update: (elapsed: number) => void;
  /** STRIKE_DELAY에 한 번 호출된다 */
  strike: () => void;
}

export type TrapFactory = (target: TrapTarget, stage: TrapStage) => Trap;

/** start에서 end까지 0에서 1로 일정하게 증가 */
export const ramp = (value: number, start: number, end: number) =>
  MathUtils.clamp((value - start) / (end - start), 0, 1);

/** 함정이 물러나는 정도. 0이면 그대로, 1이면 사라졌다 */
export const getLeave = (elapsed: number) =>
  MathUtils.smoothstep(elapsed, LEAVE_AT, TRAP_DURATION);

/** 가까운 옆쪽에서 들어오도록 정한 방향. 1이면 왼쪽에서 오른쪽으로 */
export const getDirection = ({ x }: Point) => (x <= 0 ? 1 : -1);
