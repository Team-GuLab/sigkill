import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  type ColorRepresentation,
  Float32BufferAttribute,
  LatheGeometry,
  type Material,
  Mesh,
  type Object3D,
  SRGBColorSpace,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** 둥근 사각형 단면 하나 */
type Ring = [width: number, depth: number, radius: number, y: number];

const CORNER_SEGMENTS = 6;
const RING_SIZE = 4 * (CORNER_SEGMENTS + 1);

/**
 * 둥근 사각형 단면을 아래에서 위로 이어 만든 입체 (키캡, 케이스)
 * - 텍스처는 위에서 내려다본 방향으로 textureWidth × textureDepth 크기에 맞춘다
 */
export const createLoft = (
  rings: Ring[],
  textureWidth = 1,
  textureDepth = 1,
) => {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (const [width, depth, radius, y] of rings) {
    for (let i = 0; i < RING_SIZE; i++) {
      const corner = Math.floor(i / (CORNER_SEGMENTS + 1));
      const step = (i % (CORNER_SEGMENTS + 1)) / CORNER_SEGMENTS;
      const angle = ((corner + step) * Math.PI) / 2;
      const sideX = corner === 0 || corner === 3 ? 1 : -1;
      const sideZ = corner < 2 ? 1 : -1;
      const x = sideX * (width / 2 - radius) + Math.cos(angle) * radius;
      const z = sideZ * (depth / 2 - radius) + Math.sin(angle) * radius;
      positions.push(x, y, z);
      uvs.push(x / textureWidth + 0.5, 0.5 - z / textureDepth);
    }
  }
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let i = 0; i < RING_SIZE; i++) {
      const a = ring * RING_SIZE + i;
      const b = ring * RING_SIZE + ((i + 1) % RING_SIZE);
      indices.push(a, a + RING_SIZE, b, b, a + RING_SIZE, b + RING_SIZE);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

/** 옆모습 선을 한 바퀴 돌려 만든 입체. 점은 아래에서 위로 적는다 */
export const createLathe = (points: [number, number][], segments = 32) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    segments,
  );

export const createCanvasTexture = (
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

/** 키캡 윗면. 가운데는 cap, 가장자리는 skirt를 옅게 섞는다. alpha는 두 자리 16진수 */
export const paintCap = (
  context: CanvasRenderingContext2D,
  cap: string,
  skirt: string,
  alpha: string,
) => {
  const { width, height } = context.canvas;
  context.fillStyle = cap;
  context.fillRect(0, 0, width, height);
  const tint = context.createRadialGradient(
    width / 2,
    height * 0.45,
    height * 0.2,
    width / 2,
    height / 2,
    width * 0.62,
  );
  tint.addColorStop(0, `${skirt}00`);
  tint.addColorStop(1, `${skirt}${alpha}`);
  context.fillStyle = tint;
  context.fillRect(0, 0, width, height);
};

export const disposeMeshes = (root: Object3D) => {
  root.traverse(object => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) {
      material.map?.dispose();
      material.dispose();
    }
  });
};

export const addMesh = (
  parent: Object3D,
  geometry: BufferGeometry,
  material: Material,
  x = 0,
  y = 0,
  z = 0,
) => {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};

/** mergeParts로 합칠 조각을 추가한다. 반환된 mesh로 크기와 각도를 조정한다 */
export const addPart = (
  parent: Object3D,
  geometry: BufferGeometry,
  color: ColorRepresentation,
  x = 0,
  y = 0,
  z = 0,
  alpha = 1,
) => {
  const mesh = new Mesh(geometry);
  mesh.position.set(x, y, z);
  mesh.userData = { color: new Color(color), alpha };
  parent.add(mesh);
  return mesh;
};

/** 색이 다른 조각들을 도형 하나로 합쳐 드로 콜을 줄인다 */
export const mergeParts = (root: Object3D) => {
  const parts: BufferGeometry[] = [];
  root.updateMatrixWorld(true);
  root.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const geometry: BufferGeometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    geometry.deleteAttribute("uv");

    const { count } = geometry.attributes.position;
    const { color, alpha } = object.userData;
    const colors = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      colors.set([color.r, color.g, color.b, alpha], i * 4);
    }
    geometry.setAttribute("color", new BufferAttribute(colors, 4));
    if (!geometry.index) {
      geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    }
    parts.push(geometry);
  });
  return mergeGeometries(parts);
};
