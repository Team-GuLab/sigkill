import {
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  Shape,
  SRGBColorSpace,
} from "three";
import { KEY_DEPTH, KEY_HEIGHT, KEY_WIDTH } from "./layout";

export type KeyTone = "NEUTRAL" | "SELECTED" | "CORRECT" | "WRONG";

const ZONE_COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#ec4899"];
const FONT = `"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`;
const PIXELS_PER_UNIT = 160;
const TEXT_AREA_HEIGHT = 190;

/** 윗면이 y=0에 오는 둥근 블록 */
export const createBlockGeometry = (
  width: number,
  depth: number,
  height: number,
  radius = 0.35,
) => {
  const bevel = 0.08;
  const x = width / 2 - bevel;
  const y = depth / 2 - bevel;
  const shape = new Shape()
    .moveTo(-x + radius, -y)
    .lineTo(x - radius, -y)
    .quadraticCurveTo(x, -y, x, -y + radius)
    .lineTo(x, y - radius)
    .quadraticCurveTo(x, y, x - radius, y)
    .lineTo(-x + radius, y)
    .quadraticCurveTo(-x, y, -x, y - radius)
    .lineTo(-x, -y + radius)
    .quadraticCurveTo(-x, -y, -x + radius, -y);

  return new ExtrudeGeometry(shape, {
    depth: height - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 6,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, bevel - height, 0);
};

/** 폭에 맞춰 줄바꿈. 공백이 없는 긴 단어도 잘리지 않게 글자 단위로 나눈다 */
const wrapText = (
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) => {
  const lines: string[] = [];
  let line = "";
  for (const char of text) {
    if (context.measureText(line + char).width <= maxWidth) {
      line += char;
      continue;
    }
    const breakAt = line.lastIndexOf(" ");
    lines.push(breakAt > 0 ? line.slice(0, breakAt) : line);
    line = (breakAt > 0 ? line.slice(breakAt + 1) : "") + char;
  }
  return [...lines, line.trim()].filter(Boolean);
};

/** 선지 하나에 해당하는 키캡 모양 구역 */
export class Keycap {
  readonly group = new Group();
  /** 눌린 깊이 */
  press = 0;
  private readonly canvas = document.createElement("canvas");
  private readonly texture = new CanvasTexture(this.canvas);
  private readonly bodyMaterial = new MeshLambertMaterial();
  private readonly zone: number;
  private drawnKey = "";

  constructor(zone: number) {
    this.zone = zone;
    this.canvas.width = KEY_WIDTH * PIXELS_PER_UNIT;
    this.canvas.height = KEY_DEPTH * PIXELS_PER_UNIT;
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;

    const body = new Mesh(
      createBlockGeometry(KEY_WIDTH, KEY_DEPTH, KEY_HEIGHT),
      this.bodyMaterial,
    );
    const top = new Mesh(
      new PlaneGeometry(KEY_WIDTH, KEY_DEPTH).rotateX(-Math.PI / 2),
      new MeshLambertMaterial({ map: this.texture, transparent: true }),
    );
    top.position.y = 0.005;
    body.receiveShadow = true;
    top.receiveShadow = true;
    this.group.add(body, top);
  }

  update(delta: number) {
    const { position } = this.group;
    position.y = MathUtils.damp(position.y, -this.press, 22, delta);
  }

  /** 내용이 바뀐 경우에만 텍스처를 다시 그린다 */
  draw(text: string, tone: KeyTone) {
    const key = `${tone}:${text}`;
    const context = this.canvas.getContext("2d");
    if (key === this.drawnKey || !context) return;
    this.drawnKey = key;

    const { width, height } = this.canvas;
    const accent = {
      NEUTRAL: ZONE_COLORS[(this.zone - 1) % ZONE_COLORS.length],
      SELECTED: ZONE_COLORS[(this.zone - 1) % ZONE_COLORS.length],
      CORRECT: "#22c55e",
      WRONG: "#ef4444",
    }[tone];
    this.bodyMaterial.color.set(accent);

    context.clearRect(0, 0, width, height);
    context.beginPath();
    context.roundRect(26, 26, width - 52, height - 52, 48);
    context.fillStyle = "#ffffff";
    context.fill();
    context.globalAlpha = tone === "NEUTRAL" ? 0.1 : 0.32;
    context.fillStyle = accent;
    context.fill();
    context.globalAlpha = 1;
    if (tone !== "NEUTRAL") {
      context.strokeStyle = accent;
      context.lineWidth = 12;
      context.stroke();
    }

    // 키캡 각인처럼 왼쪽 위에 번호
    context.fillStyle = accent;
    context.font = `800 104px ${FONT}`;
    context.textBaseline = "top";
    context.textAlign = "left";
    context.fillText(String(this.zone), 62, 58);

    // 선지는 아래쪽 영역에 들어갈 때까지 글자를 줄인다 (긴 선지는 세 줄)
    let fontSize = 90;
    let lines: string[];
    do {
      fontSize -= 6;
      context.font = `700 ${fontSize}px ${FONT}`;
      lines = wrapText(context, text, width - 90);
    } while (lines.length * fontSize > TEXT_AREA_HEIGHT && fontSize > 36);

    context.fillStyle = "#1e293b";
    context.textAlign = "center";
    context.textBaseline = "middle";
    const lineHeight = fontSize * 1.15;
    lines.forEach((line, index) => {
      const offset = (index - (lines.length - 1) / 2) * lineHeight;
      context.fillText(line, width / 2, height - 138 + offset);
    });

    this.texture.needsUpdate = true;
  }
}
