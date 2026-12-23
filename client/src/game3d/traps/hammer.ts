import {
  CylinderGeometry,
  Group,
  MathUtils,
  MeshStandardMaterial,
  RepeatWrapping,
} from "three";
import type { Death } from "../character";
import { GLOSSY, METAL } from "../materials";
import {
  addMesh,
  addPart,
  createCanvasTexture,
  createLathe,
  mergeParts,
} from "../shapes";
import {
  getDirection,
  LEAVE_AT,
  ramp,
  STRIKE_DELAY,
  TRAP_DURATION,
  type TrapFactory,
} from "./trap";

const ARM = 3.3;
const SWING_TIME = 0.13;
const RAISED_ANGLE = 1.5;
const RED = "#e11d2e";
const GOLD = "#ffc94d";

const SIDE_GEOMETRY = new CylinderGeometry(1.06, 1.06, 1.05, 40, 1, true);
const SIDE_MATERIAL = new MeshStandardMaterial({
  roughness: 0.22,
  map: createCanvasTexture(1024, 172, context => {
    context.fillStyle = RED;
    context.fillRect(0, 0, 1024, 172);
    context.fillStyle = "#ffffff";
    context.font = "900 90px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    // 좌우 어느 쪽에서 내려쳐도 글자가 정면에 보이도록 앞뒤로 배치
    for (const x of [0, 512, 1024]) context.fillText("SIGKILL", x, 90);
  }),
});
if (SIDE_MATERIAL.map) SIDE_MATERIAL.map.wrapS = RepeatWrapping;

const createBands = () => {
  const root = new Group();
  const band = createLathe(
    [
      [1.04, 0],
      [1.17, 0.03],
      [1.22, 0.1],
      [1.22, 0.26],
      [1.17, 0.34],
      [1.08, 0.38],
    ],
    36,
  );
  addPart(root, band, GOLD, 0, 0.5, 0);
  addPart(root, band, GOLD, 0, -0.5, 0).rotation.x = Math.PI;
  const collar = new CylinderGeometry(0.3, 0.27, 0.26, 18).rotateZ(Math.PI / 2);
  addPart(root, collar, GOLD, -1.1, 0, 0);
  return mergeParts(root);
};

const createHead = () => {
  const root = new Group();
  const face = createLathe(
    [
      [1.09, 0.34],
      [1.09, 0.44],
      [1.02, 0.53],
      [0.9, 0.57],
      [0.62, 0.585],
      [0.6, 0.55],
      [0, 0.55],
    ],
    36,
  );
  addPart(root, face, RED, 0, 0.5, 0);
  addPart(root, face, RED, 0, -0.5, 0).rotation.x = Math.PI;

  const handle = createLathe(
    [
      [0, -ARM - 0.35],
      [0.16, -ARM - 0.33],
      [0.25, -ARM - 0.2],
      [0.24, -ARM + 0.05],
      [0.17, -ARM + 0.3],
      [0.16, -1.6],
      [0.19, -0.9],
    ],
    14,
  ).rotateZ(-Math.PI / 2);
  addPart(root, handle, "#c47a3a");
  const grip = new CylinderGeometry(0.235, 0.225, 0.9, 14).rotateZ(Math.PI / 2);
  addPart(root, grip, "#232b45", -ARM + 0.45, 0, 0);
  return mergeParts(root);
};

const BANDS_GEOMETRY = createBands();
const HEAD_GEOMETRY = createHead();

/** 납작한 전이 된다 */
const FLATTEN: Death = {
  face: "dead",
  ghostAt: 0.8,
  isOnKeycap: true,
  pose: (body, elapsed, remain) => {
    const flat = ramp(elapsed, 0, 0.05);
    const wobble = 1 + Math.exp(-elapsed * 7) * Math.sin(elapsed * 38) * 0.18;
    const width = MathUtils.lerp(1, 1.7, flat);
    body.position.set(0, 0.01, 0);
    body.rotation.set(0, 0, 0);
    body.scale.set(
      width * wobble * remain,
      MathUtils.lerp(1, 0.13, flat),
      (width / wobble) * remain,
    );
  },
};

/** 옆에서 내려치는 SIGKILL 뿅망치 */
export const createHammer: TrapFactory = (
  { center, keycap, victims },
  { effects },
) => {
  const size = keycap ? 1 : 0.45;
  const direction = getDirection(center);
  const group = new Group();
  const arm = new Group();
  const head = new Group();
  for (const mesh of [
    addMesh(head, SIDE_GEOMETRY, SIDE_MATERIAL),
    addMesh(head, BANDS_GEOMETRY, METAL),
    addMesh(head, HEAD_GEOMETRY, GLOSSY),
  ]) {
    mesh.castShadow = true;
  }
  head.position.x = ARM;
  arm.add(head);
  group.add(arm);
  group.position.set(center.x - direction * ARM * size, size, center.z - 0.1);
  group.rotation.y = direction === 1 ? 0 : Math.PI;

  return {
    group,
    shake: keycap ? 1 : 0.5,
    update: elapsed => {
      const appear = MathUtils.smoothstep(elapsed, 0, 0.3);
      const pull = MathUtils.smoothstep(elapsed, 0.15, 0.55) * 0.35;
      const swing = ramp(elapsed, STRIKE_DELAY - SWING_TIME, STRIKE_DELAY);
      const after = Math.max(0, elapsed - STRIKE_DELAY);
      const bounce = Math.exp(-after * 9) * Math.abs(Math.sin(after * 16));
      // 때린 뒤 바로 들어 올려 납작해진 모습을 보여준다
      const lift = MathUtils.smoothstep(after, 0.3, 0.6) * 0.95;
      const leave = MathUtils.smoothstep(elapsed, LEAVE_AT, TRAP_DURATION);

      arm.rotation.z =
        (RAISED_ANGLE + pull) * (1 - swing ** 3) +
        bounce * 0.16 +
        lift +
        leave * 0.6;
      group.scale.setScalar(Math.max(0.001, size * appear * (1 - leave)));
    },
    strike: () => {
      keycap?.push(-7);
      effects.shockwave(center, 5.8 * size);
      effects.dust(center, keycap ? 14 : 6, 1.25 * size, 4.2 * size);
      for (const victim of victims) {
        effects.splash(victim.destination, victim.color, 12);
        victim.die(FLATTEN);
      }
    },
  };
};
