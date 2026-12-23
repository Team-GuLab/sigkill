import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { CASE_DEPTH } from "../board";
import type { Death } from "../character";
import { GLOSSY, MATTE } from "../materials";
import { INK, PINK } from "../palette";
import { addMesh, addPart, createLathe, mergeParts } from "../shapes";
import {
  getDirection,
  ramp,
  STRIKE_DELAY,
  TRAP_DURATION,
  type TrapFactory,
} from "./trap";

const FUR = "#e8a66a";
const STRIPE = "#ca8148";
const WHITE = "#fffaf2";

const RAISED_HEIGHT = 2.5;
const PRESSED_HEIGHT = 0.72;
/** 누른 채 머무는 시간과 쓸어내는 시간(초) */
const PRESS_TIME = 0.3;
const SWEEP_TIME = 0.42;
const SWEEP_DISTANCE = 10;

const BALL = new SphereGeometry(1, 16, 12);
/** 발가락처럼 작아서 거칠어도 티가 나지 않는 곳에 쓴다 */
const SMALL_BALL = new SphereGeometry(1, 9, 6);

const createPawGeometry = () => {
  const root = new Group();
  const arm = createLathe(
    [
      [1.1, -11],
      [1.05, -5],
      [0.92, -2.4],
      [0.9, -1],
      [0.98, 0],
    ],
    16,
  ).rotateZ(-Math.PI / 2);
  addPart(root, arm, FUR);
  for (let i = 0; i < 4; i++) {
    const stripe = new TorusGeometry(0.885 + i * 0.022, 0.07, 4, 18).rotateY(
      Math.PI / 2,
    );
    addPart(root, stripe, STRIPE, -1.7 - i * 0.8, 0, 0).scale.x = 2.4;
  }

  addPart(root, BALL, WHITE, 0.1, -0.05, 0).scale.set(1.15, 0.86, 1.12);
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.52;
    const x = 0.98 - Math.abs(i - 1.5) * 0.13;
    addPart(root, SMALL_BALL, WHITE, x, -0.12, z).scale.set(0.42, 0.42, 0.33);
    addPart(root, SMALL_BALL, PINK, x + 0.1, -0.42, z).scale.set(
      0.17,
      0.12,
      0.15,
    );
  }
  addPart(root, SMALL_BALL, PINK, 0.18, -0.78, 0).scale.set(0.42, 0.16, 0.48);
  return mergeParts(root);
};

const createHeadGeometry = () => {
  const root = new Group();
  addPart(root, BALL, FUR).scale.set(1.75, 1.35, 1.3);
  const ear = new ConeGeometry(0.62, 1.05, 4).rotateY(Math.PI / 4);
  const innerEar = new ConeGeometry(0.36, 0.68, 4).rotateY(Math.PI / 4);
  const whisker = new CylinderGeometry(0.014, 0.014, 1.1, 4).rotateZ(
    Math.PI / 2,
  );

  for (const side of [-1, 1]) {
    const outer = addPart(root, ear, FUR, side * 1.05, 1.22, -0.05);
    outer.scale.z = 0.5;
    outer.rotation.z = -side * 0.28;
    const inner = addPart(root, innerEar, PINK, side * 1.04, 1.16, 0.16);
    inner.scale.z = 0.4;
    inner.rotation.z = -side * 0.28;

    addPart(root, BALL, WHITE, side * 0.26, -0.28, 1.13).scale.set(
      0.36,
      0.27,
      0.22,
    );
    addPart(root, BALL, STRIPE, side * 1.45, 0, 0.62).scale.set(0.1, 0.3, 0.2);
    for (let i = 0; i < 3; i++) {
      addPart(
        root,
        whisker,
        WHITE,
        side * 1.12,
        -0.22 - i * 0.1,
        1.02,
      ).rotation.set(0, -side * 0.3, side * (0.12 - i * 0.13));
    }
  }
  for (let i = -1; i <= 1; i++) {
    const stripe = addPart(
      root,
      BALL,
      STRIPE,
      i * 0.3,
      1.05 - Math.abs(i) * 0.06,
      0.72,
    );
    stripe.scale.set(0.09, 0.34, 0.12);
    stripe.rotation.x = -0.75;
  }
  return mergeParts(root);
};

/** 반들거려야 하는 눈과 코 */
const createEyesGeometry = () => {
  const root = new Group();
  for (const side of [-1, 1]) {
    const eye = addPart(root, BALL, "#cde385", side * 0.66, 0.32, 1.02);
    eye.scale.set(0.36, 0.38, 0.16);
    eye.rotation.y = side * 0.4;
    const pupil = addPart(root, BALL, INK, side * 0.67, 0.32, 1.13);
    pupil.scale.set(0.17, 0.29, 0.1);
    pupil.rotation.y = side * 0.4;
    addPart(
      root,
      BALL,
      "#ffffff",
      side * 0.67 - 0.06,
      0.45,
      1.22,
    ).scale.setScalar(0.06);
  }
  addPart(root, BALL, PINK, 0, -0.1, 1.32).scale.set(0.13, 0.09, 0.08);
  return mergeParts(root);
};

const PAW_GEOMETRY = createPawGeometry();
const HEAD_GEOMETRY = createHeadGeometry();
const EYES_GEOMETRY = createEyesGeometry();

const getSweep = (after: number) =>
  ramp(after, PRESS_TIME, PRESS_TIME + SWEEP_TIME) ** 2;

/** 발에 눌렸다가 그대로 쓸려 키보드 밖으로 굴러떨어진다 */
const createSweepDeath = (direction: number): Death => ({
  face: "dead",
  ghostAt: 0.8,
  isCarriedAway: true,
  pose: (body, elapsed) => {
    const squash = ramp(elapsed, 0, 0.05);
    const sweep = getSweep(elapsed);
    const width = MathUtils.lerp(1, 1.35, squash);
    body.position.set(
      -direction * sweep * SWEEP_DISTANCE,
      Math.sin(sweep * Math.PI) * 0.7,
      0,
    );
    body.rotation.set(0, 0, direction * sweep * 9);
    body.scale.set(width, MathUtils.lerp(1, 0.4, squash) + sweep * 0.5, width);
    if (sweep === 1) body.scale.setScalar(0.001);
  },
});

const createHead = () => {
  const head = new Group();
  addMesh(head, HEAD_GEOMETRY, MATTE);
  addMesh(head, EYES_GEOMETRY, GLOSSY);
  head.scale.setScalar(0.92);

  const update = (elapsed: number) => {
    const rise =
      MathUtils.smoothstep(elapsed, 0, 0.35) *
      (1 - MathUtils.smoothstep(elapsed, TRAP_DURATION - 0.35, TRAP_DURATION));
    head.position.set(-0.2, -2.6 + rise * 2.5, -CASE_DEPTH / 2 - 1.35);
    head.rotation.set(
      -0.42,
      Math.sin(elapsed * 2.2) * 0.14,
      Math.sin(elapsed * 3.1) * 0.05,
    );
  };
  return { head, update };
};

/** 키보드 뒤에서 지켜보던 고양이가 앞발로 눌러 쓸어버린다 */
export const createCat: TrapFactory = (
  { center, keycap, victims, isFirst },
  { effects },
) => {
  const size = keycap ? 1 : 0.5;
  const direction = getDirection(center);
  const group = new Group();
  const paw = new Group();
  const mesh = addMesh(paw, PAW_GEOMETRY, MATTE);
  mesh.castShadow = true;
  paw.rotation.y = direction === 1 ? 0 : Math.PI;
  paw.scale.setScalar(size);
  group.add(paw);

  const cat = isFirst ? createHead() : null;
  if (cat) group.add(cat.head);

  return {
    group,
    shake: keycap ? 0.75 : 0.3,
    update: elapsed => {
      cat?.update(elapsed);
      const arrive = MathUtils.smoothstep(elapsed, 0, 0.5);
      const press = ramp(elapsed, STRIKE_DELAY - 0.13, STRIKE_DELAY) ** 2;
      const sweep = getSweep(elapsed - STRIKE_DELAY);
      const wiggle = Math.sin(elapsed * 11) * 0.13 * (1 - press);
      const height = MathUtils.lerp(RAISED_HEIGHT, PRESSED_HEIGHT, press);
      paw.position.set(
        center.x -
          direction * (8 * (1 - arrive) + 0.35 * size + sweep * SWEEP_DISTANCE),
        (height + wiggle) * size + (keycap?.group.position.y ?? 0),
        center.z - (keycap ? 0.3 : 0),
      );
      // 치켜든 동안에는 발바닥 젤리가 보인다
      mesh.rotation.z = MathUtils.lerp(0.62, 0.04, press);
      paw.visible = sweep < 1;
    },
    strike: () => {
      keycap?.push(-4);
      effects.dust(center, keycap ? 9 : 4, 1.1 * size, 2.6 * size);
      const death = createSweepDeath(direction);
      for (const victim of victims) {
        effects.splash(victim.destination, victim.color, 5);
        victim.die(death);
      }
    },
  };
};
