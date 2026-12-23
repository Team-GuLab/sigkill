import {
  CircleGeometry,
  DoubleSide,
  Group,
  MathUtils,
  MeshBasicMaterial,
} from "three";
import { CASE_FLOOR_Y } from "../board";
import type { Death } from "../character";
import { KEY_DEPTH, KEY_WIDTH } from "../layout";
import { addMesh, createCanvasTexture, createLoft } from "../shapes";
import {
  LEAVE_AT,
  STRIKE_DELAY,
  TRAP_DURATION,
  type TrapFactory,
} from "./trap";

const FALL_DEPTH = 1.75;
/** 상황을 깨닫기까지 공중에 떠 있는 시간(초) */
const HANG_TIME = 0.42;

const HOLE_MATERIAL = new MeshBasicMaterial({
  side: DoubleSide,
  map: createCanvasTexture(128, 110, context => {
    const depth = context.createRadialGradient(64, 68, 5, 64, 60, 80);
    depth.addColorStop(0, "#02030a");
    depth.addColorStop(0.6, "#0a0f24");
    depth.addColorStop(1, "#33407a");
    context.fillStyle = depth;
    context.fillRect(0, 0, 128, 110);
  }),
});
const PIT_GEOMETRY = createLoft(
  [
    [KEY_WIDTH - 0.02, KEY_DEPTH - 0.02, 0.36, 0],
    [0.01, 0.01, 0.004, 0],
  ],
  KEY_WIDTH,
  KEY_DEPTH,
);
const HOLE_GEOMETRY = new CircleGeometry(0.85, 32).rotateX(-Math.PI / 2);

/** 허공에 잠깐 떠 있다가 길게 늘어나며 추락한다 */
const FALL: Death = {
  face: "scared",
  ghostAt: 0.95,
  isCarriedAway: true,
  pose: (body, elapsed) => {
    const fall = Math.max(0, elapsed - HANG_TIME);
    const isHanging = fall === 0;
    const stretch = 1 + fall * 0.9;
    body.position.set(
      isHanging ? Math.sin(elapsed * 50) * 0.03 : 0,
      Math.min(1, elapsed / 0.1) * 0.18 - 15 * fall * fall,
      0,
    );
    body.rotation.set(-0.3 + fall * 2, 0, Math.sin(elapsed * 18) * 0.12);
    body.scale.set(1 / stretch, stretch, 1 / stretch);
    if (body.position.y < -FALL_DEPTH) body.scale.setScalar(0.001);
  },
};

/** 발밑의 키캡이 어둠 속으로 꺼진다 */
export const createDrop: TrapFactory = (
  { center, keycap, victims },
  { effects },
) => {
  const group = new Group();
  const hole = addMesh(
    group,
    keycap ? PIT_GEOMETRY : HOLE_GEOMETRY,
    HOLE_MATERIAL,
  );
  group.position.set(center.x, keycap ? CASE_FLOOR_Y + 0.01 : 0.014, center.z);

  return {
    group,
    shake: keycap ? 0.4 : 0.15,
    update: elapsed => {
      const after = elapsed - STRIKE_DELAY;
      const back = MathUtils.smoothstep(elapsed, LEAVE_AT, TRAP_DURATION);
      if (!keycap) {
        const open = MathUtils.smoothstep(after, -0.05, 0.08);
        hole.scale.setScalar(Math.max(0.001, open * (1 - back)));
        return;
      }
      if (after < 0) {
        const tremble = MathUtils.smoothstep(elapsed, 0.1, 0.5);
        keycap.offset.set(Math.sin(elapsed * 70) * 0.035 * tremble, 0);
        return;
      }
      const depth = Math.min(FALL_DEPTH, 16 * after * after);
      keycap.offset.set(0, -depth * (1 - back));
    },
    strike: () => {
      effects.dust(center, keycap ? 8 : 3, keycap ? 1.8 : 0.8, 1.4);
      for (const victim of victims) victim.die(FALL);
    },
  };
};
