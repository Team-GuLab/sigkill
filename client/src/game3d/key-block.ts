import { Group, MeshStandardMaterial } from "three";
import { CAP, CAP_TEXT } from "./palette";
import { addMesh, createCanvasTexture, createLoft } from "./shapes";

const PIXELS_PER_UNIT = 220;
/** 옆면을 비스듬히 깎은 만큼 윗면이 작다 */
const BEVEL = 0.36;

interface KeyBlockOptions {
  width: number;
  depth: number;
  height: number;
  skirt: string;
  cap?: string;
  /** 윗면에 적는 글자 */
  text?: string;
}

/** 키캡 모양 블록 하나. 바닥이 y=0이다 */
export const createKeyBlock = ({
  width,
  depth,
  height,
  skirt,
  cap = CAP,
  text = "",
}: KeyBlockOptions) => {
  const group = new Group();
  const side = addMesh(
    group,
    createLoft([
      [width, depth, 0.24, 0],
      [width, depth, 0.24, 0.12],
      [width - 0.12, depth - 0.12, 0.27, height - 0.2],
      [width - 0.2, depth - 0.2, 0.28, height - 0.06],
      [width - 0.26, depth - 0.26, 0.28, height - 0.015],
      [width - BEVEL, depth - BEVEL, 0.26, height],
    ]),
    new MeshStandardMaterial({ color: skirt, roughness: 0.75 }),
  );

  const topWidth = width - BEVEL;
  const topDepth = depth - BEVEL;
  const texture = createCanvasTexture(
    Math.round(topWidth * PIXELS_PER_UNIT),
    Math.round(topDepth * PIXELS_PER_UNIT),
    context => {
      const { width: w, height: h } = context.canvas;
      context.fillStyle = cap;
      context.fillRect(0, 0, w, h);
      const tint = context.createRadialGradient(
        w / 2,
        h * 0.45,
        h * 0.2,
        w / 2,
        h / 2,
        w * 0.62,
      );
      tint.addColorStop(0, `${skirt}00`);
      tint.addColorStop(1, `${skirt}38`);
      context.fillStyle = tint;
      context.fillRect(0, 0, w, h);
      context.fillStyle = CAP_TEXT;
      context.font = `700 ${h * 0.62}px "Avenir Next", sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(text, w / 2, h * 0.54);
    },
  );
  texture.anisotropy = 8;
  const top = addMesh(
    group,
    createLoft(
      [
        [topWidth, topDepth, 0.26, height],
        [topWidth * 0.6, topDepth * 0.6, 0.2, height - 0.035],
        [0.01, 0.01, 0.004, height - 0.05],
      ],
      topWidth,
      topDepth,
    ),
    new MeshStandardMaterial({ map: texture, roughness: 0.8 }),
  );

  side.castShadow = true;
  side.receiveShadow = true;
  top.receiveShadow = true;
  return group;
};
