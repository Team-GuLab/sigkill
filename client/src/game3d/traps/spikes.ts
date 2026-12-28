import {
  CircleGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
} from "three";
import type { Death } from "../character";
import { getFrontRow } from "../layout";
import { createLathe } from "../shapes";
import { getLeave, STRIKE_DELAY, type TrapFactory } from "./trap";

const SPIKE_GEOMETRY = createLathe(
  [
    [0.24, 0],
    [0.16, 0.3],
    [0.07, 0.72],
    [0.028, 1.06],
    [0, 1.12],
  ],
  10,
);
const SPIKE_MATERIAL = new MeshStandardMaterial({
  color: "#d3dcf0",
  metalness: 0.35,
  roughness: 0.55,
});
const HOLE_GEOMETRY = new CircleGeometry(0.27, 16).rotateX(-Math.PI / 2);
const HOLE_MATERIAL = new MeshBasicMaterial({ color: "#7a4252" });

/** 위로 튕겨 꽂힌 채 부르르 떤다 */
const IMPALE: Death = {
  face: "dead",
  ghostAt: 0.8,
  pose: (body, elapsed, remain) => {
    const lift = Math.min(1, elapsed / 0.08);
    const bounce = Math.exp(-elapsed * 8) * Math.sin(elapsed * 26) * 0.16;
    body.position.set(0, lift * 0.62 + bounce, 0);
    body.rotation.set(
      -0.35,
      0,
      Math.sin(elapsed * 42) * 0.28 * Math.exp(-elapsed * 4.5),
    );
    body.scale.setScalar(remain);
  },
};

const dummy = new Object3D();

/** 바닥에서 솟아오르는 가시 */
export const createSpikes: TrapFactory = (
  { center, keycap, victims },
  { effects },
) => {
  const [columns, rows] = keycap ? [5, 3] : [3, 3];
  const [gapX, gapZ] = keycap ? [0.74, 0.68] : [0.42, 0.42];
  // 정답을 확인할 때 선지가 읽히도록 캐릭터가 서는 줄에만 솟는다
  const centerZ = keycap ? getFrontRow(center) - 0.25 : center.z;
  const count = columns * rows;
  const spikes = new InstancedMesh(SPIKE_GEOMETRY, SPIKE_MATERIAL, count);
  const holes = new InstancedMesh(HOLE_GEOMETRY, HOLE_MATERIAL, count);
  spikes.castShadow = true;

  const points = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    // 줄마다 엇갈려 빽빽해 보이게
    const shift = keycap ? (row % 2 ? 0.12 : -0.12) : 0;
    const x = ((i % columns) - (columns - 1) / 2) * gapX + shift;
    const z = (row - (rows - 1) / 2) * gapZ;
    return {
      x,
      z,
      delay: Math.hypot(x, z) * 0.05,
      height: 0.8 + ((i * 7) % 5) * 0.1,
    };
  });

  const group = new Group();
  group.add(spikes, holes);
  group.position.set(center.x, 0.006, centerZ);

  return {
    group,
    shake: keycap ? 0.7 : 0.3,
    update: elapsed => {
      const open = MathUtils.smoothstep(elapsed, 0, 0.2);
      const leave = getLeave(elapsed);
      points.forEach(({ x, z, delay, height }, index) => {
        // 끝만 보이며 떨다가 가운데부터 차례로 솟는다
        const after = elapsed - STRIKE_DELAY - delay;
        const tremble = elapsed > 0.3 ? Math.sin(elapsed * 40 + index) : 0;
        const tall =
          after < 0
            ? MathUtils.smoothstep(elapsed, 0.1, 0.4) * 0.14 + tremble * 0.02
            : Math.min(1, after / 0.07) *
              (1 + Math.exp(-after * 14) * Math.cos(after * 40) * 0.25) *
              height;

        dummy.position.set(x, 0, z);
        dummy.scale.set(1, Math.max(0.001, tall * (1 - leave)), 1);
        dummy.updateMatrix();
        spikes.setMatrixAt(index, dummy.matrix);
        dummy.scale.setScalar(Math.max(0.001, open * (1 - leave)));
        dummy.updateMatrix();
        holes.setMatrixAt(index, dummy.matrix);
      });
      spikes.instanceMatrix.needsUpdate = true;
      holes.instanceMatrix.needsUpdate = true;
    },
    strike: () => {
      keycap?.push(2.5);
      effects.dust(center, keycap ? 8 : 3, 0.9, 2);
      for (const victim of victims) {
        effects.splash(victim.destination, victim.color, 12);
        victim.die(IMPALE);
      }
    },
  };
};
