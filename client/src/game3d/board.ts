import {
  CatmullRomCurve3,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  ShadowMaterial,
  TubeGeometry,
  Vector3,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { ARENA_DEPTH, ARENA_WIDTH } from "./layout";
import { CASE, DESK_SHADOW, ZONES } from "./palette";
import { addMesh, createCanvasTexture, createLoft } from "./shapes";

export const CASE_WIDTH = ARENA_WIDTH + 1.1;
export const CASE_DEPTH = ARENA_DEPTH + 1.1;
export const DESK_Y = -1.26;
/** 케이스 안쪽 바닥 높이 */
export const CASE_FLOOR_Y = -0.585;

/** 금속과 젤리에 비칠 주변 환경. 외부 이미지 없이 코드로 만든다 */
export const createEnvironment = (renderer: WebGLRenderer) => {
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(new RoomEnvironment(), 0.03);
  generator.dispose();
  return target;
};

const createCaseGeometry = () =>
  createLoft([
    [CASE_WIDTH - 0.5, CASE_DEPTH - 0.5, 0.6, -1.25],
    [CASE_WIDTH - 0.1, CASE_DEPTH - 0.1, 0.8, -1.15],
    [CASE_WIDTH, CASE_DEPTH, 0.85, -0.95],
    [CASE_WIDTH, CASE_DEPTH, 0.85, -0.3],
    [CASE_WIDTH - 0.06, CASE_DEPTH - 0.06, 0.82, -0.2],
    [CASE_WIDTH - 0.2, CASE_DEPTH - 0.2, 0.76, -0.15],
    [CASE_WIDTH - 0.5, CASE_DEPTH - 0.5, 0.62, -0.15],
    [CASE_WIDTH - 0.62, CASE_DEPTH - 0.62, 0.56, -0.22],
    [CASE_WIDTH - 0.64, CASE_DEPTH - 0.64, 0.55, -0.6],
    [0.01, 0.01, 0.004, -0.6],
  ]);

const createCableGeometry = () => {
  const back = -CASE_DEPTH / 2;
  const curve = new CatmullRomCurve3([
    new Vector3(2.6, -0.75, back + 0.1),
    new Vector3(2.7, -0.8, back - 0.8),
    new Vector3(3.4, -1.1, back - 1.9),
    new Vector3(2.6, -1.12, back - 3.4),
    new Vector3(3.8, -1.12, back - 6),
    new Vector3(2.4, -1.12, back - 14),
  ]);
  return new TubeGeometry(curve, 48, 0.11, 8);
};

/** 캐릭터가 서 있는 키보드 본체와 조명 */
export class Board {
  readonly group = new Group();
  private readonly sun = new DirectionalLight("#fff3dc", 2.6);
  private readonly sky = new HemisphereLight("#dcecff", "#8fa3d8", 0.55);
  private readonly glowMaterial: MeshBasicMaterial;

  constructor() {
    const { sun } = this;
    sun.position.set(-5, 11, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 3;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, {
      left: -7.5,
      right: 7.5,
      top: 7.5,
      bottom: -7.5,
      near: 1,
      far: 28,
    });

    const caseMaterial = new MeshStandardMaterial({
      color: CASE,
      metalness: 0.3,
      roughness: 0.45,
    });
    const body = addMesh(this.group, createCaseGeometry(), caseMaterial);
    const cable = addMesh(this.group, createCableGeometry(), caseMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    cable.castShadow = true;

    // 아주 작은 그림을 늘리면 색이 번져 키 사이로 새는 불빛처럼 보인다
    const glow = createCanvasTexture(8, 6, context => {
      ZONES.forEach(({ glow }, index) => {
        context.fillStyle = glow;
        context.fillRect((index % 2) * 4, Math.floor(index / 2) * 3, 4, 3);
      });
    });
    this.glowMaterial = new MeshBasicMaterial({ map: glow, toneMapped: false });
    addMesh(
      this.group,
      new PlaneGeometry(ARENA_WIDTH + 0.44, ARENA_DEPTH + 0.44).rotateX(
        -Math.PI / 2,
      ),
      this.glowMaterial,
      0,
      CASE_FLOOR_Y,
      0,
    );

    const desk = addMesh(
      this.group,
      new PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
      new ShadowMaterial({ color: DESK_SHADOW, opacity: 0.24 }),
      0,
      DESK_Y,
      0,
    );
    desk.receiveShadow = true;

    this.group.add(sun, this.sky);
  }

  /** @param tension - 함정이 떨어지기 직전의 긴장감(0~1). 주변이 어두워지고 불빛이 강해진다 */
  update(time: number, tension: number) {
    this.sun.intensity = MathUtils.lerp(2.6, 1.6, tension);
    this.sky.intensity = MathUtils.lerp(0.55, 0.34, tension);
    this.glowMaterial.color.setScalar(
      0.9 + tension * 0.25 + Math.sin(time * 2) * 0.03,
    );
  }
}
