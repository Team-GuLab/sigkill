import {
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Object3D,
  SRGBColorSpace,
} from "three";
import { getZoneCenter, KEY_DEPTH, KEY_WIDTH, type Point } from "./layout";

/** 함정이 등장한 뒤 실제로 타격하기까지 걸리는 시간(초) */
export const STRIKE_DELAY = 0.7;
const HOLD = 0.7;
const LEAVE = 0.35;
const TRAP_DURATION = STRIKE_DELAY + HOLD + LEAVE;

export interface Trap {
  group: Object3D;
  /** @returns 연출이 끝났는지 여부 */
  update: (delta: number) => boolean;
}

const ARM = 3.2;
const HEAD_RADIUS = 1.15;
const RAISED_ANGLE = 1.75;

const createHammerTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#dc2626";
    context.fillRect(0, 0, 1024, 256);
    context.fillStyle = "#fbbf24";
    context.fillRect(0, 0, 1024, 30);
    context.fillRect(0, 226, 1024, 30);
    context.fillStyle = "#ffffff";
    context.font = "900 84px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    // 좌우 어느 쪽에서 내려쳐도 글자가 정면에 보이도록 앞뒤로 배치
    for (const x of [0, 512, 1024]) context.fillText("SIGKILL", x, 134);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

const HAMMER = {
  handle: new CylinderGeometry(0.17, 0.2, ARM, 12)
    .rotateZ(Math.PI / 2)
    .translate(ARM / 2, 0, 0),
  head: new CylinderGeometry(HEAD_RADIUS, HEAD_RADIUS, 1.7, 32).translate(
    ARM,
    0,
    0,
  ),
  wood: new MeshLambertMaterial({ color: "#b45309" }),
  cap: new MeshPhongMaterial({ color: "#f87171", shininess: 40 }),
  side: new MeshLambertMaterial({ map: createHammerTexture() }),
};

/**
 * 옆에서 내려치는 SIGKILL 망치
 * @param target - 타격 지점
 * @param scale - 1이면 구역 전체, 작게 하면 캐릭터 한 명 크기
 */
export const createHammer = (target: Point, scale = 1): Trap => {
  const direction = target.x <= 0 ? 1 : -1;
  const group = new Group();
  const arm = new Group();
  const handle = new Mesh(HAMMER.handle, HAMMER.wood);
  const head = new Mesh(HAMMER.head, [HAMMER.side, HAMMER.cap, HAMMER.cap]);
  handle.castShadow = true;
  head.castShadow = true;
  arm.add(handle, head);
  group.add(arm);
  group.position.set(
    target.x - direction * ARM * scale,
    0.95 * scale,
    target.z,
  );
  group.rotation.y = direction === 1 ? 0 : Math.PI;

  let elapsed = 0;
  return {
    group,
    update: delta => {
      elapsed += delta;
      const windup = STRIKE_DELAY - 0.14;
      const appear = MathUtils.clamp(elapsed / 0.25, 0.001, 1);
      const leave = MathUtils.clamp(
        (elapsed - STRIKE_DELAY - HOLD) / LEAVE,
        0,
        0.999,
      );
      const swing = MathUtils.clamp((elapsed - windup) / 0.14, 0, 1);
      const pull = MathUtils.smoothstep(elapsed, 0.1, windup) * 0.3;
      arm.rotation.z =
        (RAISED_ANGLE - 0.3 + pull) * (1 - swing ** 3) + leave * 1.2;
      group.scale.setScalar(scale * appear * (1 - leave));
      return elapsed >= TRAP_DURATION;
    },
  };
};

const SPIKE_COLUMNS = 7;
const SPIKE_ROWS = 5;
const SPIKE = {
  geometry: new ConeGeometry(0.2, 1, 8).translate(0, 0.5, 0),
  material: new MeshPhongMaterial({ color: "#94a3b8", shininess: 80 }),
};

/** 구역 바닥에서 솟아오르는 가시 */
export const createSpikes = (zone: number): Trap => {
  const mesh = new InstancedMesh(
    SPIKE.geometry,
    SPIKE.material,
    SPIKE_COLUMNS * SPIKE_ROWS,
  );
  const dummy = new Object3D();
  for (let i = 0; i < mesh.count; i++) {
    const column = (i % SPIKE_COLUMNS) / (SPIKE_COLUMNS - 1) - 0.5;
    const row = Math.floor(i / SPIKE_COLUMNS) / (SPIKE_ROWS - 1) - 0.5;
    dummy.position.set(column * (KEY_WIDTH - 0.8), 0, row * (KEY_DEPTH - 0.8));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  const center = getZoneCenter(zone);
  mesh.position.set(center.x, 0, center.z);
  mesh.castShadow = true;

  let elapsed = 0;
  return {
    group: mesh,
    update: delta => {
      elapsed += delta;
      // 끝만 살짝 보여 예고한 뒤 한 번에 솟는다
      const peek = MathUtils.smoothstep(elapsed, 0, 0.25) * 0.15;
      const burst = MathUtils.clamp(
        (elapsed - STRIKE_DELAY + 0.05) / 0.08,
        0,
        1,
      );
      const leave = MathUtils.smoothstep(
        elapsed,
        STRIKE_DELAY + HOLD,
        TRAP_DURATION,
      );
      mesh.scale.y = Math.max(0.001, (peek + burst * 0.85) * (1 - leave));
      return elapsed >= TRAP_DURATION;
    },
  };
};
