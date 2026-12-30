import {
  Box3,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  MeshStandardMaterial,
  type Object3D,
  RingGeometry,
  TorusGeometry,
} from "three";
import { ACCESSORY_GEOMETRIES, COSTUMES, PROPELLER } from "./accessories";
import type { Look } from "./look";
import { FLAT, SATIN, METAL } from "./materials";
import { CROWN_GOLD, INK, MINE, PINK, RED, SLIMES } from "./palette";
import { addMesh, addPart, createLathe, mergeParts } from "./shapes";
import { BALL, PROFILE, stick } from "./slime-shape";

export type Face = "open" | "blink" | "scared" | "happy" | "dead";

const MOUTH = "#3a1226";

const SLIME_GEOMETRY = createLathe(
  PROFILE.map(({ x, y }) => [Math.max(0, x), y]),
  32,
);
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

const CROWN_POINTS = 5;

const createCrown = () => {
  const root = new Group();
  addPart(
    root,
    new CylinderGeometry(0.27, 0.23, 0.13, 30, 1, true),
    CROWN_GOLD,
  );
  for (const y of [-0.065, 0.065]) {
    const rim = new TorusGeometry(y < 0 ? 0.235 : 0.27, 0.028, 6, 30);
    addPart(root, rim.rotateX(Math.PI / 2), CROWN_GOLD, 0, y, 0);
  }
  for (let i = 0; i < CROWN_POINTS; i++) {
    // 뿔 하나가 정면을 향한다
    const angle = (i / CROWN_POINTS) * Math.PI * 2;
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    const horn = new ConeGeometry(0.115, 0.26, 4).scale(1, 1, 0.45);
    horn.rotateY(angle);
    addPart(root, horn, CROWN_GOLD, x * 0.27, 0.18, z * 0.27);
    addPart(root, BALL, CROWN_GOLD, x * 0.27, 0.33, z * 0.27).scale.setScalar(
      0.05,
    );
    addPart(root, BALL, RED, x * 0.26, 0.01, z * 0.26).scale.setScalar(0.045);
  }
  return mergeParts(root);
};
const CROWN = createCrown();
const CROWNED_HEIGHT = 1.35;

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
  private readonly bareHeight: number;
  private readonly accessory = new Group();
  private readonly isCostume: boolean;
  private readonly crown: Object3D;
  private readonly propeller: Object3D | null = null;
  private readonly material: MeshStandardMaterial;

  constructor({ color, accessory }: Look) {
    this.isCostume = COSTUMES.has(accessory);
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
    this.group.add(this.accessory);
    this.bareHeight = new Box3().setFromObject(this.group).max.y;
    this.crown = addMesh(this.group, CROWN, METAL, 0, 0.8, 0.06);
    this.crown.rotation.x = 0.3;
    this.crown.scale.setScalar(1.25);
    this.crown.visible = false;
  }

  setFace(face: Face) {
    for (const [name, mesh] of Object.entries(this.faces)) {
      mesh.visible = name === face;
    }
  }

  /** 장신구나 왕관까지 포함한 키 */
  get height() {
    return this.crown.visible ? CROWNED_HEIGHT : this.bareHeight;
  }

  wearCrown(isWorn: boolean) {
    this.accessory.visible = !isWorn || this.isCostume;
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
