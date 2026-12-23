import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  MathUtils,
  MeshStandardMaterial,
  type PerspectiveCamera,
  TubeGeometry,
  Vector3,
} from "three";
import type { Character, Death } from "../character";
import type { Effects } from "../effects";
import type { Point } from "../layout";
import { GOLD } from "../palette";
import { addMesh } from "../shapes";
import {
  LEAVE_AT,
  ramp,
  STRIKE_DELAY,
  TRAP_DURATION,
  type TrapFactory,
} from "./trap";

const FLY_TIME = 0.75;
const SPLAT_AT = 0.36;
const SLIDE_AT = 0.85;

/** 높이 1인 용수철 */
const SPRING_GEOMETRY = new TubeGeometry(
  new CatmullRomCurve3(
    Array.from({ length: 41 }, (_, i) => {
      const angle = (i / 8) * Math.PI * 2;
      return new Vector3(Math.cos(angle), i / 40, Math.sin(angle));
    }),
  ),
  100,
  0.12,
  5,
);
const PLATE_GEOMETRY = new CylinderGeometry(1.2, 1.2, 0.12, 24);
const SPRING_MATERIAL = new MeshStandardMaterial({
  color: "#eef3fc",
  metalness: 0.7,
  roughness: 0.25,
});
const PLATE_MATERIAL = new MeshStandardMaterial({
  color: GOLD,
  roughness: 0.35,
});

/** 화면 좌표(-1~1)를 카메라에서 distance만큼 떨어진 실제 위치로 바꾼다 */
const toWorld = (
  camera: PerspectiveCamera,
  x: number,
  y: number,
  distance: number,
) =>
  new Vector3(x, y, 0.5)
    .unproject(camera)
    .sub(camera.position)
    .normalize()
    .multiplyScalar(distance)
    .add(camera.position);

/** 하늘 끝까지 날아가 별이 된다 */
const createFlyDeath = (
  { x, z }: Point,
  camera: PerspectiveCamera,
  effects: Effects,
): Death => {
  const from = new Vector3(x, 0, z);
  const screen = from.clone().project(camera);
  const to = toWorld(camera, screen.x * 0.85, 0.62, 34);
  let hasTwinkled = false;

  return {
    face: "scared",
    ghostAt: 0.9,
    isCarriedAway: true,
    pose: (body, elapsed) => {
      const progress = 1 - (1 - Math.min(1, elapsed / FLY_TIME)) ** 2;
      body.position.lerpVectors(from, to, progress).sub(from);
      body.rotation.set(-elapsed * 16, 0, elapsed * 7);
      body.scale.setScalar(Math.max(0.001, 1 - progress ** 2));
      if (elapsed < FLY_TIME * 0.85 || hasTwinkled) return;
      hasTwinkled = true;
      effects.star(to, camera.quaternion);
    },
  };
};

/** 화면 유리에 철퍼덕 부딪혔다가 미끄러진다 */
const createSplatDeath = (
  { x, z }: Point,
  camera: PerspectiveCamera,
): Death => {
  const from = new Vector3(x, 0, z);
  // 좁은 화면을 다 가리지 않도록 더 멀리 부딪힌다
  const distance = camera.aspect < 1.2 ? 13 : 9;

  return {
    face: "scared",
    faceAfter: { face: "dead", at: SPLAT_AT },
    ghostAt: 1.75,
    isCarriedAway: true,
    pose: (body, elapsed) => {
      const progress = Math.min(1, elapsed / SPLAT_AT);
      const slide = Math.max(0, elapsed - SLIDE_AT);
      const glass = toWorld(camera, -0.12, -slide * slide * 2.6, distance);
      body.position.lerpVectors(from, glass, progress ** 2).sub(from);
      if (progress < 1) {
        body.rotation.set(-elapsed * 20, 0, elapsed * 9);
        body.scale.setScalar(1);
        return;
      }
      const after = elapsed - SPLAT_AT;
      const wobble = 1 + Math.exp(-after * 9) * Math.sin(after * 45) * 0.22;
      body.quaternion.copy(camera.quaternion);
      body.scale.set(1.5 * wobble, 1.45 / wobble, 0.22);
      if (slide > 0.85) body.scale.setScalar(0.001);
    },
  };
};

/** 키캡이 용수철처럼 튀어 올라 위에 선 슬라임을 날려버린다 */
export const createLaunch: TrapFactory = (
  { center, keycap, victims },
  { effects, camera, splatVictim },
) => {
  const group = new Group();
  const radius = keycap ? 1.1 : 0.42;
  const spring = addMesh(group, SPRING_GEOMETRY, SPRING_MATERIAL);
  const plate = keycap ? null : addMesh(group, PLATE_GEOMETRY, PLATE_MATERIAL);
  plate?.scale.setScalar(radius);
  spring.castShadow = true;
  group.position.set(center.x, keycap ? -0.58 : 0, center.z);

  const getDeath = (victim: Character) =>
    victim === splatVictim
      ? createSplatDeath(victim.destination, camera)
      : createFlyDeath(victim.destination, camera, effects);

  return {
    group,
    shake: keycap ? 0.7 : 0.3,
    update: elapsed => {
      const after = Math.max(0, elapsed - STRIKE_DELAY);
      if (keycap) {
        // 튀어 오르기 전에 꾹 눌리며 덜덜거린다
        const charge =
          elapsed < STRIKE_DELAY ? MathUtils.smoothstep(elapsed, 0.1, 0.6) : 0;
        keycap.offset.set(
          Math.sin(elapsed * 70) * 0.02 * charge,
          -0.2 * charge,
        );
        const height = Math.max(0.05, keycap.group.position.y + 0.1);
        spring.scale.set(radius, height, radius);
        spring.visible = after > 0;
        return;
      }
      const recoil = 1 + Math.exp(-after * 7) * Math.sin(after * 40) * 0.4;
      const leave = 1 - ramp(elapsed, LEAVE_AT, TRAP_DURATION);
      const height = after > 0 ? 0.8 * ramp(after, 0, 0.06) * recoil : 0.02;
      spring.scale.set(radius, Math.max(0.02, height * leave), radius);
      if (plate) plate.position.y = height * leave;
      group.visible = elapsed > 0.1 && leave > 0;
    },
    strike: () => {
      keycap?.push(36);
      effects.dust(center, keycap ? 9 : 4, keycap ? 1.4 : 0.5, 2);
      for (const victim of victims) victim.die(getDeath(victim));
    },
  };
};
