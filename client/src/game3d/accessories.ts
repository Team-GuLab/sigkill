import {
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Object3D,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Accessory } from "./look";
import {
  FROG_GREEN,
  GOLD,
  INK,
  LEAF,
  MINE,
  NAVY,
  PINK,
  PUMPKIN_ORANGE,
  RED,
  SCARLET,
  SHARK_BLUE,
  STEEL,
  VIOLET,
  WHITE,
  WOOD,
} from "./palette";
import { addPart, createLathe, mergeParts } from "./shapes";
import { BALL, OUTLINE, stick } from "./slime-shape";

const dome = (radius: number) =>
  new SphereGeometry(radius, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);

const createHeadphones = (root: Group) => {
  const band = new TorusGeometry(0.5, 0.045, 8, 20, Math.PI);
  addPart(root, band, NAVY, 0, 0.42, 0);
  const cup = new CylinderGeometry(0.17, 0.17, 0.13, 18).rotateZ(Math.PI / 2);
  const cover = new CylinderGeometry(0.11, 0.11, 0.03, 18).rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    addPart(root, cup, NAVY, side * 0.54, 0.4, 0);
    addPart(root, cover, GOLD, side * 0.61, 0.4, 0);
  }
};

const createRibbon = (root: Group) => {
  for (const side of [-1, 1]) {
    const loop = addPart(root, BALL, RED, side * 0.15, 0.86, 0);
    loop.scale.set(0.15, 0.1, 0.07);
    loop.rotation.z = side * 0.5;
  }
  addPart(root, BALL, RED, 0, 0.84, 0.02).scale.setScalar(0.07);
};

const createSprout = (root: Group) => {
  addPart(root, new CylinderGeometry(0.018, 0.024, 0.18, 6), LEAF, 0, 0.9, 0);
  for (const side of [-1, 1]) {
    const leaf = addPart(root, BALL, LEAF, side * 0.12, 1.01, 0);
    leaf.scale.set(0.14, 0.035, 0.08);
    leaf.rotation.z = side * 0.45;
  }
};

const createGlasses = (root: Group) => {
  const rim = new TorusGeometry(0.135, 0.022, 8, 22);
  for (const side of [-1, 1]) {
    stick(addPart(root, rim, NAVY), 0.47, side * 0.4, 0.05);
  }
  const bridge = new CylinderGeometry(0.018, 0.018, 0.12, 6).rotateZ(
    Math.PI / 2,
  );
  addPart(root, bridge, NAVY, 0, 0.5, 0.53);
};

/** 챙이 눈을 가리지 않도록 뒤로 돌려 쓴다 */
const createCap = (root: Group) => {
  addPart(root, dome(0.43), NAVY, 0, 0.55, 0.02).scale.y = 0.78;
  const brim = new CylinderGeometry(0.3, 0.3, 0.035, 20);
  const part = addPart(root, brim, RED, 0, 0.6, -0.36);
  part.scale.z = 0.8;
  part.rotation.x = -0.18;
  addPart(root, BALL, RED, 0, 0.89, 0.02).scale.setScalar(0.05);
};

const createPropellerHat = (root: Group) => {
  addPart(root, dome(0.3), RED, 0, 0.66, 0).scale.y = 0.8;
  addPart(root, new CylinderGeometry(0.015, 0.015, 0.14, 6), NAVY, 0, 0.95, 0);
};

/** 봇 전용. 몸은 사람과 같고 안테나와 양옆의 나사로 구분한다 */
const createAntenna = (root: Group) => {
  addPart(root, dome(0.13), STEEL, 0, 0.79, 0).scale.y = 0.6;
  addPart(root, new CylinderGeometry(0.02, 0.026, 0.26, 8), STEEL, 0, 0.96, 0);
  addPart(root, BALL, RED, 0, 1.12, 0).scale.setScalar(0.075);
  const plate = new CylinderGeometry(0.14, 0.14, 0.08, 18).rotateZ(Math.PI / 2);
  const bolt = new CylinderGeometry(0.075, 0.075, 0.1, 6).rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    addPart(root, plate, STEEL, side * 0.53, 0.42, 0);
    addPart(root, bolt, NAVY, side * 0.59, 0.42, 0);
  }
};

/** 몸에서 gap만큼 띄운 겉옷. from부터 to 높이까지 감싼다 */
const createShell = (from: number, to: number, gap: number, segments = 32) => {
  const points: [number, number][] = [];
  const profile = OUTLINE.getPoints(segments);
  profile.forEach(({ x, y }, i) => {
    if (y < from || y > to) return;
    const previous = profile[i - 1];
    const next = profile[i + 1] ?? { x: 0, y };
    const normal = new Vector2(next.y - previous.y, previous.x - next.x);
    normal.setLength(gap);
    points.push([Math.max(0, x + normal.x), y + normal.y]);
  });
  return createLathe(points, segments);
};

/** 얼굴이 드러나는 구멍의 가운데 높이와 반지름(좌우는 각도) */
const FACE_HOLE = { height: 0.45, width: 0.86, tall: 0.215 };

/**
 * 얼굴만 내놓고 온몸을 덮는 인형 옷
 * @param ridges - 호박처럼 세로로 난 골의 수
 */
const createHood = (root: Group, color: string, rim: string, ridges = 0) => {
  const gap = 0.05;
  const suit = createShell(0.04, 1, gap, 72);
  const { position } = suit.attributes;
  const isInHole = (i: number) => {
    const angle = Math.atan2(position.getX(i), position.getZ(i));
    const x = angle / FACE_HOLE.width;
    const y = (position.getY(i) - FACE_HOLE.height) / FACE_HOLE.tall;
    return x * x + y * y < 1;
  };
  const index = suit.getIndex()!;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!corners.some(isInHole)) kept.push(...corners);
  }
  suit.setIndex(kept);
  if (ridges) {
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      const bulge = Math.abs(Math.cos((Math.atan2(x, z) * ridges) / 2));
      const scale = 0.99 + bulge * 0.09;
      position.setX(i, x * scale);
      position.setZ(i, z * scale);
    }
    suit.computeVertexNormals();
  }
  addPart(root, suit, color);

  const edge = Array.from({ length: 40 }, (_, i) => {
    const turn = (i / 40) * Math.PI * 2;
    const point = new Object3D();
    const height = FACE_HOLE.height + Math.sin(turn) * FACE_HOLE.tall * 1.06;
    stick(point, height, Math.cos(turn) * FACE_HOLE.width * 1.04, gap * 0.8);
    return point.position;
  });
  const line = new CatmullRomCurve3(edge, true);
  addPart(root, new TubeGeometry(line, 80, 0.04, 8, true), rim);
};

/** 납작한 판. 점은 순서대로 이은 외곽선 */
const createPlate = (points: [number, number][], depth: number) =>
  new ExtrudeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))), {
    depth,
    bevelEnabled: false,
  });

/** 끝이 가늘어지며 휘는 뿔과 모자 */
const createHorn = (points: [number, number, number][], radius: number) => {
  const segments = 20;
  const sides = 14;
  const line = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
  const horn = new TubeGeometry(line, segments, radius, sides);
  const { position } = horn.attributes;
  const center = new Vector3();
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const progress = Math.floor(i / (sides + 1)) / segments;
    line.getPointAt(progress, center);
    point.fromBufferAttribute(position, i).sub(center);
    point.multiplyScalar(1 - progress * 0.92).add(center);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  horn.computeVertexNormals();
  return horn;
};

/** 번개 가면. 큰 흰 눈 위에 표정이 그대로 보인다 */
const createHeroMask = (root: Group) => {
  addPart(root, createShell(0.24, 1, 0.006), VIOLET);
  addPart(
    root,
    new TorusGeometry(0.565, 0.03, 8, 40),
    GOLD,
    0,
    0.26,
    0,
  ).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    for (const [color, width, height, gap] of [
      [NAVY, 0.2, 0.165, 0.003],
      [WHITE, 0.165, 0.13, 0.009],
    ] as const) {
      const lens = new Group();
      root.add(lens);
      const part = addPart(lens, BALL, color);
      part.scale.set(width, height, 0.012);
      part.rotation.z = side * 0.45;
      stick(lens, 0.5, side * 0.42, gap);
    }
    const fin = createPlate(
      [
        [0, 0],
        [0.2, 0],
        [0.16, 0.42],
      ],
      0.05,
    );
    const part = addPart(root, fin, GOLD, side * 0.36, 0.56, -0.02);
    part.rotation.y = side > 0 ? 0 : Math.PI;
  }
  const bolt = createPlate(
    [
      [0.03, 0.15],
      [-0.09, -0.02],
      [-0.01, -0.02],
      [-0.04, -0.15],
      [0.09, 0.03],
      [0.01, 0.03],
    ],
    0.03,
  );
  stick(addPart(root, bolt, GOLD), 0.7, 0, 0.012);
};

/** 이름표와 뒷줄을 가리지 않도록 낮고 넓게, 끝은 옆으로 늘어뜨린다 */
const createSantaHat = (root: Group) => {
  const hat = createHorn(
    [
      [-0.04, 0, 0],
      [0, 0.2, 0],
      [0.22, 0.34, 0],
      [0.5, 0.24, 0.03],
      [0.68, 0, 0.06],
    ],
    0.44,
  );
  addPart(root, hat, SCARLET, 0, 0.7, -0.05).scale.y = 0.62;
  addPart(root, BALL, WHITE, 0.68, 0.66, 0.02).scale.setScalar(0.14);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const [x, z] = [Math.sin(angle) * 0.37, Math.cos(angle) * 0.37];
    const fur = addPart(root, BALL, WHITE, x, 0.73 - z * 0.08, z - 0.04);
    fur.scale.setScalar(0.11);
  }
  // 수염. 입은 가리지 않는다
  for (const [height, count] of [
    [0.19, 7],
    [0.09, 5],
  ]) {
    for (let i = 0; i < count; i++) {
      const angle = (i - (count - 1) / 2) * 0.27;
      const curl = addPart(root, BALL, WHITE);
      stick(curl, height + Math.abs(angle) ** 2 * 0.22, angle, 0.02);
      curl.scale.setScalar(0.1);
    }
  }
};

/** 눈만 내놓은 두건. 틈으로 몸 색이 보인다 */
const createNinjaMask = (root: Group) => {
  addPart(root, createShell(0.04, 0.4, 0.035), INK);
  addPart(root, createShell(0.6, 1, 0.035), INK);
  addPart(root, createShell(0.58, 0.7, 0.055), SCARLET);
  stick(addPart(root, new BoxGeometry(0.26, 0.11, 0.04), STEEL), 0.64, 0, 0.06);
  addPart(root, BALL, SCARLET, 0.46, 0.66, -0.12).scale.setScalar(0.085);
  for (const [tilt, length] of [
    [0.35, 0.42],
    [-0.35, 0.36],
  ]) {
    const tail = new BoxGeometry(length, 0.1, 0.03).translate(length / 2, 0, 0);
    addPart(root, tail, SCARLET, 0.48, 0.66, -0.12).rotation.z = tilt;
  }
};

const createWizardHat = (root: Group) => {
  const hat = new Group();
  root.add(hat);
  hat.position.set(0, 0.64, -0.02);
  hat.rotation.x = -0.16;
  addPart(hat, new CylinderGeometry(0.6, 0.62, 0.04, 36), VIOLET);
  const cone = createHorn(
    [
      [0, 0, 0],
      [0, 0.3, 0],
      [0.03, 0.52, 0],
      [0.2, 0.7, 0],
    ],
    0.4,
  );
  addPart(hat, cone, VIOLET);
  const band = new TorusGeometry(0.37, 0.045, 8, 32).rotateX(Math.PI / 2);
  addPart(hat, band, GOLD, 0, 0.05, 0);
  const star = createPlate(
    Array.from({ length: 10 }, (_, i) => {
      const angle = (i / 10) * Math.PI * 2;
      const radius = i % 2 ? 0.05 : 0.115;
      return [Math.sin(angle) * radius, Math.cos(angle) * radius];
    }),
    0.03,
  );
  addPart(hat, star, GOLD, 0, 0.24, 0.3).rotation.x = -0.45;
};

const createVikingHelmet = (root: Group) => {
  addPart(root, dome(0.45), STEEL, 0, 0.62, -0.02).scale.y = 0.8;
  const band = new TorusGeometry(0.44, 0.05, 8, 36).rotateX(Math.PI / 2);
  addPart(root, band, GOLD, 0, 0.67, -0.02);
  const ridge = new TorusGeometry(0.4, 0.045, 8, 20, Math.PI);
  addPart(root, ridge.rotateY(Math.PI / 2), GOLD, 0, 0.61, -0.02).scale.z = 1.1;
  for (const side of [-1, 1]) {
    const horn = createHorn(
      [
        [side * 0.4, 0.68, 0],
        [side * 0.62, 0.74, 0],
        [side * 0.74, 0.94, 0],
        [side * 0.66, 1.2, 0],
      ],
      0.13,
    );
    addPart(root, horn, WHITE);
  }
};

const createShark = (root: Group) => {
  createHood(root, SHARK_BLUE, "#c3d6e4");
  const fin = createPlate(
    [
      [-0.24, 0],
      [0.2, 0],
      [-0.2, 0.42],
    ],
    0.08,
  ).translate(0, 0, -0.04);
  addPart(root, fin, SHARK_BLUE, 0, 0.82, -0.08).rotation.y = -0.9;
  for (const side of [-1, 1]) {
    const flipper = addPart(root, BALL, SHARK_BLUE, side * 0.66, 0.24, 0);
    flipper.scale.set(0.2, 0.05, 0.13);
    flipper.rotation.z = -side * 0.5;
    const eye = addPart(root, BALL, INK);
    stick(eye, 0.68, side * 0.75, 0.05);
    eye.scale.setScalar(0.05);
  }
  // 얼굴 위쪽을 따라 난 이빨
  for (let i = -3; i <= 3; i++) {
    const tooth = new Group();
    root.add(tooth);
    const cone = new ConeGeometry(0.05, 0.12, 4).rotateX(Math.PI);
    addPart(tooth, cone, WHITE);
    stick(tooth, 0.645 - i ** 2 * 0.012, i * 0.19, 0.08);
  }
};

const createFrog = (root: Group) => {
  createHood(root, FROG_GREEN, "#c9ec9a");
  for (const side of [-1, 1]) {
    const [x, y] = [side * 0.27, 0.86];
    addPart(root, BALL, FROG_GREEN, x, y, 0).scale.setScalar(0.19);
    addPart(root, BALL, WHITE, x, y + 0.02, 0.08).scale.setScalar(0.14);
    addPart(root, BALL, INK, x, y + 0.02, 0.18).scale.set(0.07, 0.08, 0.05);
  }
};

const createPumpkin = (root: Group) => {
  createHood(root, PUMPKIN_ORANGE, "#c4581c", 10);
  const stem = createHorn(
    [
      [0, 0.84, 0],
      [0, 1, 0],
      [0.1, 1.14, 0],
    ],
    0.1,
  );
  addPart(root, stem, WOOD);
  const leaf = addPart(root, BALL, LEAF, -0.17, 0.93, 0.04);
  leaf.scale.set(0.19, 0.03, 0.11);
  leaf.rotation.z = -0.25;
};

const createAstronaut = (root: Group) => {
  createHood(root, WHITE, STEEL);
  for (const side of [-1, 1]) {
    const pad = new CylinderGeometry(0.16, 0.16, 0.1, 20).rotateZ(Math.PI / 2);
    addPart(root, pad, SCARLET, side * 0.6, 0.45, -0.08);
  }
  const stripe = new TorusGeometry(0.61, 0.035, 8, 40).rotateX(Math.PI / 2);
  addPart(root, stripe, MINE, 0, 0.13, 0);
  addPart(root, new BoxGeometry(0.6, 0.5, 0.2), STEEL, 0, 0.4, -0.62);
  addPart(root, new CylinderGeometry(0.018, 0.018, 0.26, 8), STEEL, 0.2, 0.96);
  addPart(root, BALL, GOLD, 0.2, 1.1, 0).scale.setScalar(0.06);
};

const createUnicorn = (root: Group) => {
  createHood(root, WHITE, PINK);
  const horn = new ConeGeometry(0.1, 0.42, 16);
  addPart(root, horn, GOLD, 0, 1.03, 0.16).rotation.x = 0.3;
  for (const side of [-1, 1]) {
    const ear = addPart(root, BALL, WHITE, side * 0.3, 0.86, 0.02);
    ear.scale.set(0.08, 0.17, 0.05);
    ear.rotation.z = -side * 0.35;
  }
  const mane = [SCARLET, "#ffa94d", "#ffe066", LEAF, MINE, VIOLET];
  mane.forEach((color, i) => {
    const angle = 0.35 + i * 0.3;
    for (const side of [-1, 1]) {
      const curl = addPart(root, BALL, color, side * (0.13 + i * 0.08));
      curl.position.y = 0.52 + Math.cos(angle) * 0.48;
      curl.position.z = -Math.sin(angle) * 0.44;
      curl.scale.setScalar(0.15);
    }
  });
};

const createAccessory = (build: (root: Group) => void) => {
  const root = new Group();
  build(root);
  return mergeParts(root);
};

export const ACCESSORY_GEOMETRIES: Record<
  Exclude<Accessory, "NONE">,
  BufferGeometry
> = {
  HERO: createAccessory(createHeroMask),
  SANTA: createAccessory(createSantaHat),
  NINJA: createAccessory(createNinjaMask),
  WIZARD: createAccessory(createWizardHat),
  VIKING: createAccessory(createVikingHelmet),
  SHARK: createAccessory(createShark),
  FROG: createAccessory(createFrog),
  PUMPKIN: createAccessory(createPumpkin),
  ASTRONAUT: createAccessory(createAstronaut),
  UNICORN: createAccessory(createUnicorn),
  HEADPHONES: createAccessory(createHeadphones),
  RIBBON: createAccessory(createRibbon),
  SPROUT: createAccessory(createSprout),
  GLASSES: createAccessory(createGlasses),
  CAP: createAccessory(createCap),
  PROPELLER: createAccessory(createPropellerHat),
  ANTENNA: createAccessory(createAntenna),
};

const createPropeller = () => {
  const root = new Group();
  for (const angle of [0, Math.PI / 2]) {
    addPart(root, new BoxGeometry(0.5, 0.018, 0.08), GOLD).rotation.y = angle;
  }
  return mergeParts(root);
};
export const PROPELLER = createPropeller();

/** 온몸이나 얼굴을 덮는 옷. 왕관을 써도 벗지 않는다 */
export const COSTUMES: ReadonlySet<Accessory> = new Set([
  "HERO",
  "NINJA",
  "SHARK",
  "FROG",
  "PUMPKIN",
  "ASTRONAUT",
  "UNICORN",
]);
