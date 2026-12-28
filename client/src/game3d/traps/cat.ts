import {
  type BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Group,
  MathUtils,
  SphereGeometry,
  SplineCurve,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { CASE_DEPTH } from "../board";
import type { Death } from "../character";
import { FLAT, MATTE } from "../materials";
import { INK, PINK } from "../palette";
import { addMesh, addPart, createLathe, mergeParts } from "../shapes";
import {
  getDirection,
  ramp,
  STRIKE_DELAY,
  TRAP_DURATION,
  type TrapFactory,
} from "./trap";

const FUR = "#efb27c";
const STRIPE = "#d98f55";
const WHITE = "#fffaf2";
const MOUTH = "#8a4a3a";

const RAISED_HEIGHT = 2.5;
const PRESSED_HEIGHT = 0.72;
/** 치켜든 앞발을 카메라 쪽으로 돌리는 각도 */
const SHOW_PADS_ANGLE = 2.35;
/** 누른 채 머무는 시간과 쓸어내는 시간(초) */
const PRESS_TIME = 0.3;
const SWEEP_TIME = 0.42;
const SWEEP_DISTANCE = 10;

const BALL = new SphereGeometry(1, 24, 16);
/** 발가락처럼 작아서 거칠어도 티가 나지 않는 곳에 쓴다 */
const SMALL_BALL = new SphereGeometry(1, 12, 9);

const createSmoothLathe = (points: [number, number][], segments: number) =>
  createLathe(
    new SplineCurve(points.map(([x, y]) => new Vector2(x, y)))
      .getPoints(points.length * 2)
      .map(({ x, y }) => [Math.max(0, x), y]),
    segments,
  );

const createPawGeometry = () => {
  const root = new Group();
  const arm = createSmoothLathe(
    [
      [1.02, -17],
      [0.88, -5],
      [0.76, -2.2],
      [0.72, -0.8],
    ],
    24,
  ).rotateZ(-Math.PI / 2);
  addPart(root, arm, FUR);
  for (let i = 0; i < 3; i++) {
    const radius = 0.775 + i * 0.025;
    const stripe = createLathe(
      [
        [radius - 0.03, -0.2],
        [radius + 0.015, -0.1],
        [radius + 0.015, 0.1],
        [radius - 0.03, 0.2],
      ],
      24,
    ).rotateZ(-Math.PI / 2);
    addPart(root, stripe, STRIPE, -2 - i * 0.85, 0, 0);
  }

  // 손목보다 발이 커야 아기 고양이처럼 보인다
  addPart(root, BALL, WHITE, -0.05, 0, 0).scale.set(1.2, 0.86, 1.1);
  addPart(root, BALL, PINK, 0.05, -0.66, 0).scale.set(0.4, 0.28, 0.5);
  for (const i of [-1, 0, 1]) {
    const x = 0.98 - Math.abs(i) * 0.2;
    addPart(root, SMALL_BALL, WHITE, x, 0, i * 0.62).scale.set(
      0.42,
      0.52,
      0.37,
    );
    addPart(root, SMALL_BALL, PINK, x + 0.04, -0.44, i * 0.6).scale.set(
      0.22,
      0.15,
      0.18,
    );
  }
  return mergeParts(root);
};

const HEAD = { width: 1.75, height: 1.28, depth: 1.35 };

/** 볼이 통통하도록 아래로 갈수록 넓어지는 정도 */
const getCheek = (y: number) => 1 - (0.13 * y) / HEAD.height;

const getHeadPoint = (x: number, y: number) => {
  const cheek = getCheek(y);
  const rest = 1 - (y / HEAD.height) ** 2 - (x / (HEAD.width * cheek)) ** 2;
  return new Vector3(x, y, HEAD.depth * cheek * Math.sqrt(Math.max(0, rest)));
};

const createSkullGeometry = () => {
  const geometry = new SphereGeometry(1, 32, 22);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) * HEAD.height;
    const cheek = getCheek(y);
    position.setXYZ(
      i,
      position.getX(i) * HEAD.width * cheek,
      y,
      position.getZ(i) * HEAD.depth * cheek,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** 납작한 도형을 얼굴 곡면에 스티커처럼 붙인다 */
const wrap = (geometry: BufferGeometry, x: number, y: number, gap = 0.012) => {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const point = getHeadPoint(x + position.getX(i), y + position.getY(i));
    const lift = gap + position.getZ(i);
    const normal = new Vector3(
      point.x / HEAD.width ** 2,
      point.y / HEAD.height ** 2,
      point.z / HEAD.depth ** 2,
    ).normalize();
    point.addScaledVector(normal, lift);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
};

const createOval = (width: number, height: number) =>
  new CircleGeometry(1, 28).scale(width, height, 1);

/** 두께가 있으면 붙인 자국이 보여서 납작하게 누른 막대 */
const createBar = (radius: number, length: number, tilt = 0) =>
  new CapsuleGeometry(radius, length, 4, 10).scale(1, 1, 0.12).rotateZ(tilt);

const createHeadGeometry = () => {
  const root = new Group();
  addPart(root, createSkullGeometry(), FUR);
  const ear = createSmoothLathe(
    [
      [0.66, -0.3],
      [0.56, 0.1],
      [0.36, 0.52],
      [0.15, 0.78],
      [0, 0.84],
    ],
    16,
  );
  for (const side of [-1, 1]) {
    const outer = addPart(root, ear, FUR, side * 1.06, 0.92, -0.1);
    outer.scale.z = 0.55;
    outer.rotation.z = -side * 0.42;
    const inner = addPart(root, ear, PINK, side * 1.06, 0.9, 0.12);
    inner.scale.set(0.6, 0.72, 0.36);
    inner.rotation.z = -side * 0.42;
    addPart(root, wrap(createOval(0.36, 0.27), side * 0.24, -0.5), WHITE);
    for (const i of [0, 1]) {
      const stripe = createBar(0.06, 0.2 - i * 0.05, Math.PI / 2 - side * 0.2);
      addPart(root, wrap(stripe, side * 1.46, -0.12 - i * 0.26), STRIPE);
    }
  }
  for (const i of [-1, 0, 1]) {
    const stripe = createBar(0.075, 0.3 - Math.abs(i) * 0.1, i * -0.16);
    addPart(root, wrap(stripe, i * 0.27, 0.84), STRIPE);
  }
  return mergeParts(root);
};

/** 슬라임과 같은 까만 눈과 볼터치 */
const createFaceGeometry = (isHappy: boolean) => {
  const root = new Group();
  for (const side of [-1, 1]) {
    const x = side * 0.7;
    if (isHappy) {
      const lid = new TorusGeometry(0.21, 0.055, 6, 18, Math.PI);
      addPart(root, wrap(lid, x, -0.12, 0.03), INK);
    } else {
      addPart(root, wrap(createOval(0.25, 0.32), x, -0.02, 0.02), INK);
      addPart(
        root,
        wrap(createOval(0.095, 0.105), x + 0.075, 0.11, 0.03),
        "#fff",
      );
      addPart(
        root,
        wrap(createOval(0.045, 0.048), x - 0.08, -0.15, 0.03),
        "#fff",
      );
    }
    const blush = wrap(createOval(0.22, 0.14), side * 1.12, -0.42, 0.016);
    addPart(root, blush, PINK, 0, 0, 0, 0.75);
    const lip = new TorusGeometry(0.1, 0.024, 6, 14, Math.PI).rotateZ(Math.PI);
    addPart(root, wrap(lip, side * 0.1, -0.44, 0.03), MOUTH);
  }
  addPart(root, wrap(createOval(0.1, 0.07), 0, -0.36, 0.035), "#e8798b");
  return mergeParts(root);
};

const PAW_GEOMETRY = createPawGeometry();
const HEAD_GEOMETRY = createHeadGeometry();
const FACE_GEOMETRY = createFaceGeometry(false);
const HAPPY_FACE_GEOMETRY = createFaceGeometry(true);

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
  addMesh(head, HEAD_GEOMETRY, MATTE).castShadow = true;
  const face = addMesh(head, FACE_GEOMETRY, FLAT);
  const happyFace = addMesh(head, HAPPY_FACE_GEOMETRY, FLAT);
  head.scale.setScalar(0.92);

  const update = (elapsed: number) => {
    const rise =
      MathUtils.smoothstep(elapsed, 0, 0.35) *
      (1 - MathUtils.smoothstep(elapsed, TRAP_DURATION - 0.35, TRAP_DURATION));
    head.position.set(-0.2, -3 + rise * 2.75, -CASE_DEPTH / 2 - 1.3);
    head.rotation.set(
      -0.82,
      Math.sin(elapsed * 2.2) * 0.14,
      Math.sin(elapsed * 3.1) * 0.05,
    );
    happyFace.visible = elapsed > STRIKE_DELAY;
    face.visible = !happyFace.visible;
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
  // 발을 먼저 돌린 뒤 팔을 든다
  mesh.rotation.order = "ZYX";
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
          // 내려치기 전에는 옆으로 비켜서 누구를 노리는지 보여준다
          direction *
            (8 * (1 - arrive) +
              (0.35 + 1.4 * (1 - press)) * size +
              sweep * SWEEP_DISTANCE),
        (height + wiggle) * size + (keycap?.group.position.y ?? 0),
        center.z - (keycap ? 0.3 : 0),
      );
      // 치켜든 동안에는 발바닥 젤리가 보인다
      mesh.rotation.set(
        -direction * SHOW_PADS_ANGLE * (1 - press),
        0,
        MathUtils.lerp(0.3, 0.04, press),
      );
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
