import {
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
} from "three";
import { DESK_Y } from "./board";
import { Character, FALL_TIME } from "./character";
import type { Effects } from "./effects";
import { createKeyBlock } from "./key-block";
import type { Look } from "./look";
import { PODIUM_COLORS } from "./palette";
import { createCanvasTexture, disposeMeshes } from "./shapes";

/** 1등은 가운데, 2등은 왼쪽, 3등은 오른쪽 */
const SLOTS = [0, -2.3, 2.3];
/** 등수별 단 높이. 동점이면 같은 높이에 선다 */
const HEIGHTS = [2.2, 1.25, 0.75];
const BLOCK_WIDTH = 2.1;
const RAY_COUNT = 12;
const CHARACTER_SCALE = 1.4;
/** 단이 올라오는 시간(초) */
const RISE_TIME = 0.45;
/** 3등부터 차례로 떨어지는 시각(초) */
export const DROP_DELAYS = [1.6, 0.95, 0.4];
/** 1등이 단에 서면 햇살이 퍼진다 */
const SUNRISE_AT = DROP_DELAYS[0] + FALL_TIME;

/** 화면 안에 항상 들어와야 하는 지점. 위쪽은 왕관을 쓰고 뛰는 높이 */
export const PODIUM_FIT_POINTS = [-1, 1].flatMap(side => [
  new Vector3(side * 3.35, DESK_Y, BLOCK_WIDTH / 2),
  new Vector3(side * 0.8, 3.8, 0),
]);

export interface PodiumPlace {
  look: Look;
  rank: number;
  score: number;
}

const createNumber = (rank: number, color: string) => {
  const texture = createCanvasTexture(128, 128, context => {
    context.fillStyle = color;
    context.font = `400 112px Jua, "Apple SD Gothic Neo", sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(rank), 64, 70);
  });
  return new Mesh(
    new PlaneGeometry(0.85, 0.85),
    new MeshBasicMaterial({ map: texture, transparent: true }),
  );
};

/** 우승자 뒤에서 천천히 도는 햇살 */
const createSunburst = () => {
  const texture = createCanvasTexture(512, 512, context => {
    const light = context.createRadialGradient(256, 256, 20, 256, 256, 250);
    light.addColorStop(0, "rgba(255, 226, 130, 1)");
    light.addColorStop(0.45, "rgba(255, 238, 180, 0.7)");
    light.addColorStop(1, "rgba(255, 246, 214, 0)");
    context.fillStyle = light;
    context.beginPath();
    context.arc(256, 256, 120, 0, Math.PI * 2);
    for (let i = 0; i < RAY_COUNT; i++) {
      const angle = (i / RAY_COUNT) * Math.PI * 2;
      context.moveTo(256, 256);
      context.arc(256, 256, 250, angle, angle + Math.PI / RAY_COUNT);
    }
    context.fill();
  });
  const mesh = new Mesh(
    new PlaneGeometry(10, 10),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.position.set(0, 1.6, -2.5);
  return mesh;
};

/** 게임이 끝나고 1~3등이 올라서는 키캡 시상대 */
export class Podium {
  readonly group = new Group();
  /** 이름을 적을 자리 (단의 앞쪽 바닥) */
  readonly feet = SLOTS.map(x => new Vector3(x, DESK_Y, BLOCK_WIDTH / 2));
  private readonly steps: {
    block: Group;
    height: number;
    character: Character;
  }[];
  private readonly sunburst = createSunburst();
  private elapsed: number;

  constructor(places: PodiumPlace[], effects: Effects, isStill: boolean) {
    this.elapsed = isStill ? RISE_TIME : 0;
    // 모두 0점인 게임에는 우승자가 없다
    const hasWinner = places[0]?.score > 0;
    if (hasWinner) this.group.add(this.sunburst);
    this.steps = places.slice(0, SLOTS.length).map((place, index) => {
      const { look, rank } = place;
      const x = SLOTS[index];
      const height = HEIGHTS[rank - 1];
      const { skirt, number } = PODIUM_COLORS[rank - 1];

      const block = createKeyBlock({
        width: BLOCK_WIDTH,
        depth: BLOCK_WIDTH,
        height,
        skirt,
      });
      block.position.set(x, DESK_Y, 0);
      const label = createNumber(rank, number);
      label.position.set(
        0,
        Math.max(height - 0.72, height / 2 - 0.04),
        BLOCK_WIDTH / 2 + 0.01,
      );
      block.add(label);

      const character = new Character(look, false, { x, z: 0 }, effects);
      character.group.scale.setScalar(CHARACTER_SCALE);
      character.group.position.y = DESK_Y + height;
      if (rank === 1 && hasWinner) {
        character.cheerUntil = Infinity;
        character.wearCrown();
      }
      if (!isStill) character.dropIn(DROP_DELAYS[index]);

      this.group.add(block, character.group);
      return { block, height, character };
    });
  }

  update(delta: number, time: number) {
    this.elapsed += delta;
    this.sunburst.rotation.z = -this.elapsed * 0.2;
    this.sunburst.scale.setScalar(
      MathUtils.smoothstep(this.elapsed, SUNRISE_AT, SUNRISE_AT + 0.5) || 0.001,
    );
    const progress = MathUtils.clamp(this.elapsed / RISE_TIME, 0.001, 1);
    for (const { block, character } of this.steps) {
      block.scale.y = 1 - (1 - progress) ** 3;
      character.update(delta, time, 0);
    }
  }

  dispose() {
    disposeMeshes(this.sunburst);
    for (const { block, character } of this.steps) {
      character.dispose();
      disposeMeshes(block);
    }
  }
}
