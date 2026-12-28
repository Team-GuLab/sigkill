import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  SplineCurve,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Accessory, Look } from "./look";
import { FLAT, SATIN, METAL } from "./materials";
import {
  GOLD,
  INK,
  LEAF,
  MINE,
  NAVY,
  PINK,
  RED,
  SLIMES,
  STEEL,
} from "./palette";
import { addMesh, addPart, createLathe, mergeParts } from "./shapes";

export type Face = "open" | "blink" | "scared" | "happy" | "dead";

const MOUTH = "#3a1226";

/** 물방울 모양 몸의 옆선 (바닥 중심 → 꼭대기) */
const PROFILE = new SplineCurve(
  [
    [0, 0],
    [0.36, 0],
    [0.53, 0.05],
    [0.575, 0.2],
    [0.53, 0.4],
    [0.4, 0.6],
    [0.22, 0.74],
    [0.09, 0.82],
    [0, 0.85],
  ].map(([x, y]) => new Vector2(x, y)),
).getPoints(24);

const SLIME_GEOMETRY = createLathe(
  PROFILE.map(({ x, y }) => [Math.max(0, x), y]),
  32,
);
const BALL = new SphereGeometry(1, 14, 10);

/** 몸 표면의 (높이, 좌우 각도) 위치에 바깥을 보도록 붙인다 */
const stick = (part: Object3D, height: number, angle: number, gap = 0) => {
  const upper = PROFILE.findIndex(({ x, y }) => y > height && x < 0.575);
  const a = PROFILE[upper - 1];
  const b = PROFILE[upper];
  const ratio = MathUtils.clamp((height - a.y) / (b.y - a.y), 0, 1);
  const radius = MathUtils.lerp(a.x, b.x, ratio);
  const normal = new Vector3(
    Math.sin(angle) * (b.y - a.y),
    a.x - b.x,
    Math.cos(angle) * (b.y - a.y),
  ).normalize();
  part.position
    .set(Math.sin(angle) * radius, height, Math.cos(angle) * radius)
    .addScaledVector(normal, gap);
  part.quaternion.copy(
    new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal),
  );
};

const createFace = (face: Face) => {
  const root = new Group();
  const smile = new TorusGeometry(0.05, 0.015, 6, 12, Math.PI).rotateZ(Math.PI);

  for (const side of [-1, 1]) {
    const eye = new Group();
    root.add(eye);
    if (face === "open") {
      addPart(eye, BALL, INK).scale.set(0.082, 0.105, 0.045);
      addPart(eye, BALL, "#fff", 0.026, 0.04, 0.036).scale.set(
        0.03,
        0.034,
        0.014,
      );
      addPart(eye, BALL, "#fff", -0.024, -0.036, 0.038).scale.set(
        0.014,
        0.015,
        0.008,
      );
    } else if (face === "scared") {
      addPart(eye, BALL, "#fff").scale.set(0.105, 0.125, 0.04);
      addPart(eye, BALL, INK, 0, 0, 0.03).scale.set(0.042, 0.048, 0.02);
    } else if (face === "dead") {
      const line = new CapsuleGeometry(0.019, 0.13, 3, 6);
      for (const tilt of [-1, 1]) {
        addPart(eye, line, INK).rotation.z = (tilt * Math.PI) / 4;
      }
    } else {
      // 웃는 눈은 위로 굽고, 깜빡이는 눈은 아래로 굽는다
      const lid = new TorusGeometry(0.075, 0.021, 6, 14, Math.PI);
      const part = addPart(eye, lid, INK);
      if (face === "blink") part.rotation.z = Math.PI;
      part.scale.y = face === "blink" ? 0.35 : 1;
    }
    stick(eye, 0.5, side * 0.42, 0.01);

    const blush = new CircleGeometry(0.062, 16);
    stick(addPart(root, blush, PINK, 0, 0, 0, 0.5), 0.37, side * 0.78, 0.008);
  }

  if (face === "happy") {
    const mouth = new CircleGeometry(0.085, 16, Math.PI, Math.PI);
    stick(addPart(root, mouth, MOUTH), 0.4, 0, 0.014);
  } else if (face === "scared") {
    const mouth = addPart(root, BALL, MOUTH);
    stick(mouth, 0.36, 0, 0.005);
    mouth.scale.set(0.05, 0.065, 0.01);
  } else if (face === "dead") {
    const mouth = new CapsuleGeometry(0.014, 0.08, 3, 6).rotateZ(Math.PI / 2);
    stick(addPart(root, mouth, MOUTH), 0.37, 0, 0.012);
  } else {
    stick(addPart(root, smile, MOUTH), 0.39, 0, 0.01);
  }
  return mergeParts(root);
};

const FACES = {
  open: createFace("open"),
  blink: createFace("blink"),
  scared: createFace("scared"),
  happy: createFace("happy"),
  dead: createFace("dead"),
};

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

const createAccessory = (build: (root: Group) => void) => {
  const root = new Group();
  build(root);
  return mergeParts(root);
};

const ACCESSORY_GEOMETRIES: Record<
  Exclude<Accessory, "NONE">,
  BufferGeometry
> = {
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
const PROPELLER = createPropeller();

const createCrown = () => {
  const root = new Group();
  addPart(root, new TorusGeometry(0.22, 0.05, 6, 24), GOLD).rotation.x =
    Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const x = Math.cos(angle) * 0.23;
    const z = Math.sin(angle) * 0.23;
    addPart(root, new ConeGeometry(0.075, 0.22, 8), GOLD, x, 0.12, z);
    addPart(root, BALL, RED, x * 1.16, 0, z * 1.16).scale.setScalar(0.035);
  }
  return mergeParts(root);
};
const CROWN = createCrown();

/** 가장자리와 아래쪽으로 빛이 새어 나오는 젤리 재질 */
const createJellyMaterial = (color: string) => {
  const material = new MeshStandardMaterial({
    color,
    roughness: 0.65,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = `varying float vHeight;\n${shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvHeight = position.y;",
    )}`;
    shader.fragmentShader = `varying float vHeight;\n${shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.2);
      float base = 1.0 - smoothstep(0.0, 0.55, vHeight);
      totalEmissiveRadiance += diffuseColor.rgb * (rim * 0.25 + base * 0.25);`,
    )}`;
  };
  return material;
};

const createMineRing = () => {
  const root = new Group();
  const flat = (inner: number, outer: number) =>
    new RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2);
  addPart(root, flat(0.66, 0.84), "#ffffff");
  addPart(root, flat(0.69, 0.81), MINE, 0, 0.004, 0);
  return mergeParts(root);
};
/** 내 캐릭터 발밑의 표시 */
export const MINE_RING = createMineRing();

/** 플레이어 한 명의 젤리 몸 */
export class Slime {
  readonly group = new Group();
  private readonly faces: Record<Face, Object3D>;
  private readonly accessory = new Group();
  private readonly crown: Object3D;
  private readonly propeller: Object3D | null = null;
  private readonly material: MeshStandardMaterial;

  constructor({ color, accessory }: Look) {
    this.material = createJellyMaterial(SLIMES[color]);
    const body = addMesh(this.group, SLIME_GEOMETRY, this.material);
    body.castShadow = true;

    this.faces = {
      open: addMesh(this.group, FACES.open, FLAT),
      blink: addMesh(this.group, FACES.blink, FLAT),
      scared: addMesh(this.group, FACES.scared, FLAT),
      happy: addMesh(this.group, FACES.happy, FLAT),
      dead: addMesh(this.group, FACES.dead, FLAT),
    };
    this.setFace("open");

    if (accessory !== "NONE") {
      const geometry = ACCESSORY_GEOMETRIES[accessory];
      addMesh(this.accessory, geometry, SATIN).castShadow = true;
    }
    if (accessory === "PROPELLER") {
      this.propeller = addMesh(this.accessory, PROPELLER, SATIN, 0, 1.01, 0);
    }
    this.crown = addMesh(this.group, CROWN, METAL, 0, 0.8, 0.06);
    this.crown.rotation.x = 0.3;
    this.crown.scale.setScalar(1.25);
    this.crown.visible = false;
    this.group.add(this.accessory);
  }

  setFace(face: Face) {
    for (const [name, mesh] of Object.entries(this.faces)) {
      mesh.visible = name === face;
    }
  }

  wearCrown(isWorn: boolean) {
    this.accessory.visible = !isWorn;
    this.crown.visible = isWorn;
  }

  /** 모양은 모두가 함께 쓰므로 이 캐릭터만의 재질만 정리한다 */
  dispose() {
    this.material.dispose();
  }

  update(time: number) {
    if (this.propeller) this.propeller.rotation.y = time * 9;
  }
}
