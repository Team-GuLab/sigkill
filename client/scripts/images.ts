import {
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
} from "three";
import { createEnvironment } from "../src/game3d/board";
import { createKeyBlock } from "../src/game3d/key-block";
import { ACCESSORIES, type Look, SLIME_COLORS } from "../src/game3d/look";
import { FLAT, SATIN } from "../src/game3d/materials";
import { CASE, DESK_SHADOW, ZONES } from "../src/game3d/palette";
import { addMesh, createLoft } from "../src/game3d/shapes";
import { type Face, Slime } from "../src/game3d/slime";

const ROOM_CAPACITY = 6;
/** 로고와 방 그림에 나오는 캐릭터. 색마다 다른 장신구를 쓴다 */
const CAST: Look[] = [
  { color: "BLUE", accessory: "HEADPHONES" },
  { color: "PINK", accessory: "RIBBON" },
  { color: "GREEN", accessory: "SPROUT" },
  { color: "PURPLE", accessory: "GLASSES" },
  { color: "ORANGE", accessory: "CAP" },
  { color: "YELLOW", accessory: "PROPELLER" },
];

type Build = (scene: Group, camera: PerspectiveCamera) => void;

const shoot = (
  width: number,
  height: number,
  range: number,
  build: Build,
  type = "image/png",
) => {
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  const environment = createEnvironment(renderer);
  scene.environment = environment.texture;
  const sun = new DirectionalLight("#fff3dc", 2.25);
  sun.position.set(-5, 11, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, {
    left: -range,
    right: range,
    top: range,
    bottom: -range,
    near: 1,
    far: 40,
  });
  scene.add(sun, new HemisphereLight("#dcecff", "#8fa3d8", 0.55));

  const camera = new PerspectiveCamera(28, width / height, 0.5, 100);
  const root = new Group();
  scene.add(root);
  build(root, camera);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL(type, 0.86);

  environment.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
};

const addFloor = (parent: Object3D, y: number) => {
  addMesh(
    parent,
    new PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new ShadowMaterial({ color: DESK_SHADOW, opacity: 0.24 }),
    0,
    y,
    0,
  ).receiveShadow = true;
};

const addSlime = (
  parent: Object3D,
  look: Look,
  face: Face,
  [x, y, z]: [number, number, number],
  scale = 1,
  turn = 0,
) => {
  const slime = new Slime(look);
  slime.setFace(face);
  slime.update(0.13);
  slime.group.position.set(x, y, z);
  slime.group.rotation.y = turn;
  slime.group.scale.setScalar(scale);
  parent.add(slime.group);
};

/** 윗면이 y=0에 오는 키캡 */
const addKey = (
  parent: Object3D,
  zone: number,
  x: number,
  z: number,
  size: number,
  height: number,
  options: { text?: string; cap?: string } = {},
) => {
  const block = createKeyBlock({
    width: size,
    depth: size,
    height,
    skirt: ZONES[zone].skirt,
    ...options,
  });
  block.position.set(x, -height, z);
  parent.add(block);
};

const addTray = (parent: Object3D, w: number, d: number, y: number) => {
  const tray = addMesh(
    parent,
    createLoft([
      [w - 0.3, d - 0.3, 0.45, y - 0.35],
      [w, d, 0.6, y - 0.2],
      [w, d, 0.6, y + 0.55],
      [w - 0.1, d - 0.1, 0.56, y + 0.62],
      [w - 0.34, d - 0.34, 0.45, y + 0.62],
      [w - 0.42, d - 0.42, 0.42, y + 0.55],
      [w - 0.44, d - 0.44, 0.42, y],
      [0.01, 0.01, 0.004, y],
    ]),
    new MeshStandardMaterial({ color: CASE, roughness: 0.8 }),
  );
  tray.castShadow = true;
  tray.receiveShadow = true;
};

const drawLogo: Build = (root, camera) => {
  const board = new Group();
  root.add(board);
  addTray(board, 8.7, 4.75, -0.95);
  addFloor(root, -1.31);

  [..."SIG"].forEach((text, i) =>
    addKey(board, [0, 1, 3][i], i * 2 - 3, -1, 1.9, 0.9, { text }),
  );
  addKey(board, 2, 3, -1, 1.9, 0.9, { cap: "#f7e9c9" });
  [..."KILL"].forEach((text, i) =>
    addKey(board, [2, 0, 1, 3][i], i * 2 - 3, 1, 1.9, 0.9, { text }),
  );

  addSlime(board, CAST[2], "happy", [3, 0, -1], 1.3, -0.2);
  addSlime(board, CAST[0], "open", [-3.1, -0.33, -2.75], 1.15, 0.3);
  addSlime(board, CAST[1], "happy", [0.6, -0.33, -2.85], 1.1, -0.1);
  addSlime(board, CAST[4], "scared", [3.35, -1.3, 3.75], 1.15, -0.35);
  addSlime(board, CAST[3], "open", [-3.3, -1.3, 3.75], 1.15, 0.35);
  addSlime(board, CAST[5], "open", [0.1, -1.3, 4.3], 1.1);

  board.rotation.y = -0.14;
  camera.position.set(0, 16.2, 17.4);
  camera.lookAt(0, -0.5, 0.35);
};

/** 인원수만큼 자리가 찬 작은 경기장 */
const drawRoom =
  (playerCount: number): Build =>
  (root, camera) => {
    addTray(root, 5.5, 3.95, -0.8);
    addFloor(root, -1.16);
    for (let i = 0; i < ROOM_CAPACITY; i++) {
      const x = ((i % 3) - 1) * 1.62;
      const z = (i < 3 ? -1 : 1) * 0.82;
      addKey(root, i % ZONES.length, x, z, 1.5, 0.75);
      if (i >= playerCount) continue;
      addSlime(
        root,
        // 방마다 다른 캐릭터가 앞에 서도록 돌려 쓴다
        CAST[(i * 5 + playerCount * 2) % CAST.length],
        i % 2 ? "happy" : "open",
        [x, 0, z + 0.05],
        1.12,
        ((i % 3) - 1) * -0.18,
      );
    }
    camera.position.set(0, 8.2, 9.4);
    camera.lookAt(0, -0.05, -0.05);
  };

/**
 * 화면에서 겹쳐 쓰도록 몸, 또는 표정과 장신구만 같은 각도로 그린다
 * - 나머지는 색 없이 그려, 뒤에 가려지는 부분이 비치지 않게 한다
 */
const drawSlime =
  (look: Look, face: Face, layer: "body" | "outfit"): Build =>
  (root, camera) => {
    addSlime(root, look, face, [0, 0, 0], 1, 0.12);
    camera.position.set(0, 1.25, 3.6);
    camera.lookAt(0, 0.5, 0);

    const hidden = new MeshStandardMaterial({ colorWrite: false });
    root.traverse(object => {
      if (!(object instanceof Mesh)) return;
      const isOutfit = object.material === SATIN || object.material === FLAT;
      if (layer === "body" && isOutfit) object.visible = false;
      if (layer === "outfit" && !isOutfit) {
        object.material = hidden;
        object.renderOrder = -1;
      }
    });
  };

/** 파일 이름과 그림(data URL). avif는 브라우저가 만들 수 없어 png로 넘긴다 */
export const render = () => {
  const images: Record<string, string> = {
    "logo.avif": shoot(1170, 1260, 9, drawLogo),
    "logo-small.avif": shoot(900, 969, 9, drawLogo),
  };
  for (let count = 0; count <= ROOM_CAPACITY; count++) {
    images[`rooms/${count}.avif`] = shoot(560, 420, 5, drawRoom(count));
  }
  const drawFace = (build: Build) => shoot(384, 384, 2, build, "image/webp");
  for (const color of SLIME_COLORS) {
    const body = drawSlime({ color, accessory: "NONE" }, "open", "body");
    images[`slimes/${color}.webp`] = drawFace(body);
  }
  for (const accessory of [...ACCESSORIES, "ANTENNA"] as const) {
    for (const face of ["open", "dead"] as const) {
      const outfit = drawSlime({ color: "BLUE", accessory }, face, "outfit");
      images[`slimes/${accessory}-${face}.webp`] = drawFace(outfit);
    }
  }
  return images;
};
