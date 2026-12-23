import {
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MathUtils,
  Shape,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { CASE_DEPTH, DESK_Y } from "../board";
import type { Character, Death } from "../character";
import type { Point } from "../layout";
import { GLOSSY, METAL } from "../materials";
import { INK } from "../palette";
import { addMesh, addPart, mergeParts } from "../shapes";
import {
  LEAVE_AT,
  STRIKE_DELAY,
  TRAP_DURATION,
  type TrapFactory,
} from "./trap";

const BIN: Point = { x: -2.5, z: -CASE_DEPTH / 2 - 1.75 };
const BIN_TOP = 1.5;
const DRAG_START = 0.14;
const DRAG_END = 0.62;
const DROP_END = 0.78;

const createCursorGeometry = () => {
  const shape = new Shape(
    [
      [0, 0],
      [0, -1.62],
      [0.38, -1.27],
      [0.64, -1.88],
      [0.92, -1.76],
      [0.66, -1.17],
      [1.16, -1.14],
    ].map(([x, y]) => new Vector2(x, y)),
  );
  const extrude = (depth: number, bevelSize: number) =>
    new ExtrudeGeometry(shape, {
      depth,
      bevelSize,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
  const root = new Group();
  addPart(root, extrude(0.1, 0.02), "#ffffff", 0, 0, 0.06);
  addPart(root, extrude(0.08, 0.1), INK, 0, 0, -0.05);
  return mergeParts(root);
};

const createBinGeometry = () => {
  const root = new Group();
  const color = "#dfe8f7";
  for (let i = 0; i < 4; i++) {
    const hoop = new TorusGeometry(
      0.8 + i * 0.09,
      i === 3 ? 0.07 : 0.03,
      6,
      28,
    );
    addPart(root, hoop, color, 0, 0.05 + i * 0.55, 0).rotation.x = Math.PI / 2;
  }
  const wire = new CylinderGeometry(0.018, 0.018, 1.72, 4);
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const outward = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    // 양쪽으로 비스듬히 겹쳐 철망처럼 보이게
    for (const lean of [-0.22, 0.22]) {
      const { x, z } = outward;
      const part = addPart(root, wire, color, x * 0.93, 0.87, z * 0.93);
      part.rotation.set(z * 0.16, 0, -x * 0.16);
      part.rotateOnWorldAxis(outward, lean);
    }
  }
  const floor = new CircleGeometry(0.8, 24).rotateX(-Math.PI / 2);
  addPart(root, floor, color, 0, 0.04, 0);
  return mergeParts(root);
};

const CURSOR_GEOMETRY = createCursorGeometry();
const BIN_GEOMETRY = createBinGeometry();

/** 버둥거리며 끌려가 휴지통에 버려진다. 유령은 휴지통에서 나온다 */
const createDragDeath = ({ x, z }: Point): Death => {
  const from = new Vector3(x, 0, z);
  const to = new Vector3(BIN.x, BIN_TOP, BIN.z);
  return {
    face: "scared",
    ghostAt: 0.85,
    ghostFrom: BIN,
    isCarriedAway: true,
    pose: (body, elapsed) => {
      const drag = MathUtils.smoothstep(elapsed, DRAG_START, DRAG_END);
      const fall = MathUtils.clamp(
        (elapsed - DRAG_END) / (DROP_END - DRAG_END),
        0,
        1,
      );
      const arc = Math.sin(drag * Math.PI);
      const size = 1 - drag * 0.3;
      const stretch = 1 + arc * 0.35;
      body.position.lerpVectors(from, to, drag).sub(from);
      body.position.y += arc * 1.3 - fall * 1.7;
      body.rotation.set(-0.3, 0, Math.sin(elapsed * 22) * 0.3);
      body.scale.set(
        size / stretch,
        size * stretch * (1 - fall * 0.6),
        size / stretch,
      );
      if (fall === 1) body.scale.setScalar(0.001);
    },
  };
};

const BODY_POSITION = new Vector3();

/** 거대한 마우스 커서가 슬라임을 집어 휴지통에 버린다 */
export const createCursor: TrapFactory = (
  { center, victims, isFirst },
  { effects, camera },
) => {
  const group = new Group();
  const bin = isFirst ? addMesh(group, BIN_GEOMETRY, METAL) : null;
  if (bin) {
    bin.castShadow = true;
    bin.position.set(BIN.x, DESK_Y, BIN.z);
  }

  const createPointer = (victim: Character, index: number) => {
    const mesh = addMesh(group, CURSOR_GEOMETRY, GLOSSY);
    const start = new Vector3(index % 2 ? 0.9 : -0.9, -1.2, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize()
      .multiplyScalar(24)
      .add(camera.position);
    return { victim, mesh, start, grip: new Vector3() };
  };
  const pointers = victims.map(createPointer);

  return {
    group,
    shake: 0.2,
    update: elapsed => {
      const after = elapsed - STRIKE_DELAY;
      const appear = MathUtils.smoothstep(elapsed, 0, 0.35);
      const leave = MathUtils.smoothstep(elapsed, LEAVE_AT, TRAP_DURATION);
      // 버려질 때마다 휴지통이 들썩인다
      const thump = Math.max(0, after - DRAG_END);
      const wobble = Math.exp(-thump * 8) * Math.sin(thump * 40) * 0.08;
      bin?.scale.setScalar(
        Math.max(0.001, appear * (1 - leave) * (1 + wobble)),
      );

      const approach = 1 - (1 - MathUtils.clamp(elapsed / 0.6, 0, 1)) ** 3;
      for (const { victim, mesh, start, grip } of pointers) {
        // 휴지통 위에서 놓은 뒤에는 따라 떨어지지 않는다
        if (after < DRAG_END) {
          victim.body.getWorldPosition(BODY_POSITION);
          grip.copy(BODY_POSITION);
          grip.y += 0.75;
          grip.z += 0.3;
        }
        mesh.position.lerpVectors(start, grip, approach);
        mesh.quaternion.copy(camera.quaternion);
        const isClicking = after > 0 && after < 0.12;
        const vanish = MathUtils.smoothstep(after, 0.85, 1.05);
        mesh.scale.setScalar(
          Math.max(0.001, (isClicking ? 0.68 : 0.85) * (1 - vanish)),
        );
      }
    },
    strike: () => {
      if (victims.length > 0) effects.shockwave(center, 1.6);
      for (const victim of victims) {
        victim.die(createDragDeath(victim.destination));
      }
    },
  };
};
