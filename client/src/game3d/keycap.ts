import {
  CanvasTexture,
  Group,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector2,
} from "three";
import { KEY_DEPTH, KEY_HEIGHT, KEY_WIDTH, type Point } from "./layout";
import { addMesh, createLoft } from "./shapes";

export type KeyTone = "NEUTRAL" | "SELECTED" | "CORRECT" | "WRONG";

export const ZONE_COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#ec4899"];
const FONT = `"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`;
const PIXELS_PER_UNIT = 180;
const TEXT_AREA_HEIGHT = 190;
const CAP_COLORS = {
  NEUTRAL: "#fbf8f1",
  SELECTED: "#fbf8f1",
  CORRECT: "#e3fbe9",
  WRONG: "#fde4e2",
} as const;

// 옆면을 비스듬히 깎은 만큼 윗면이 작다
const TOP_WIDTH = KEY_WIDTH - 0.46;
const TOP_DEPTH = KEY_DEPTH - 0.46;
const STIFFNESS = 420;
const DAMPING = 24;

const SKIRT_GEOMETRY = createLoft([
  [KEY_WIDTH, KEY_DEPTH, 0.34, -KEY_HEIGHT],
  [KEY_WIDTH, KEY_DEPTH, 0.34, -0.52],
  [KEY_WIDTH - 0.16, KEY_DEPTH - 0.16, 0.4, -0.2],
  [KEY_WIDTH - 0.26, KEY_DEPTH - 0.26, 0.42, -0.07],
  [KEY_WIDTH - 0.34, KEY_DEPTH - 0.34, 0.42, -0.02],
  [TOP_WIDTH, TOP_DEPTH, 0.4, 0],
]);

/** 손끝이 닿는 자리처럼 가운데가 살짝 오목한 윗면 */
const createTopGeometry = () => {
  const steps = 6;
  const geometry = createLoft(
    Array.from({ length: steps + 1 }, (_, step) => {
      const size = 1 - step / steps;
      return [
        TOP_WIDTH * size,
        TOP_DEPTH * size,
        0.4 * size,
        -0.07 * (1 - size * size),
      ];
    }),
    TOP_WIDTH,
    TOP_DEPTH,
  );
  // 한 점으로 모이는 가운데는 법선 계산이 어긋나 얼룩이 생긴다
  const normal = geometry.attributes.normal;
  for (let i = normal.count - 56; i < normal.count; i++) {
    normal.setXYZ(i, 0, 1, 0);
  }
  return geometry;
};

const TOP_GEOMETRY = createTopGeometry();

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
  /** 함정이 키캡을 흔들거나 떨어뜨릴 때 더하는 위치 */
  readonly offset = new Vector2();
  private readonly canvas = document.createElement("canvas");
  private readonly texture = new CanvasTexture(this.canvas);
  private readonly skirtMaterial = new MeshStandardMaterial({ roughness: 0.3 });
  private readonly zone: number;
  private readonly center: Point;
  private height = 0;
  private velocity = 0;
  private glow = 0;
  private drawnKey = "";

  constructor(zone: number, center: Point) {
    this.zone = zone;
    this.center = center;
    this.canvas.width = TOP_WIDTH * PIXELS_PER_UNIT;
    this.canvas.height = TOP_DEPTH * PIXELS_PER_UNIT;
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;

    const skirt = addMesh(this.group, SKIRT_GEOMETRY, this.skirtMaterial);
    const top = addMesh(
      this.group,
      TOP_GEOMETRY,
      new MeshStandardMaterial({ map: this.texture, roughness: 0.42 }),
    );
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    top.receiveShadow = true;
    this.group.position.set(center.x, 0, center.z);
    this.draw("", "NEUTRAL");
  }

  /** 함정에 맞은 충격. 음수면 아래로, 양수면 위로 튄다 */
  push(velocity: number) {
    this.velocity += velocity;
  }

  update(delta: number, time: number) {
    // 프레임이 끊겨도 용수철이 발산하지 않도록 잘게 나눈다
    const steps = Math.ceil(delta / 0.017);
    for (let i = 0; i < steps; i++) {
      const force = (-this.press - this.height) * STIFFNESS;
      this.velocity += (force - this.velocity * DAMPING) * (delta / steps);
      this.height += this.velocity * (delta / steps);
    }
    this.group.position.x = this.center.x + this.offset.x;
    this.group.position.y = this.height + this.offset.y;
    // 구멍 아래로 완전히 떨어진 키캡이 케이스 밑으로 비치지 않게
    this.group.visible = this.offset.y > -0.8;
    this.skirtMaterial.emissiveIntensity =
      this.glow * (0.5 + Math.sin(time * 7) * 0.2);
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
    this.skirtMaterial.color.set(accent);
    this.skirtMaterial.emissive.set(accent);
    this.glow = tone === "CORRECT" ? 1 : 0;

    context.fillStyle = CAP_COLORS[tone];
    context.fillRect(0, 0, width, height);
    const tint = context.createRadialGradient(
      width / 2,
      height * 0.45,
      height * 0.2,
      width / 2,
      height / 2,
      width * 0.62,
    );
    tint.addColorStop(0, `${accent}00`);
    tint.addColorStop(1, `${accent}${tone === "NEUTRAL" ? "30" : "70"}`);
    context.fillStyle = tint;
    context.fillRect(0, 0, width, height);

    context.strokeStyle = accent;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (tone === "SELECTED") {
      context.lineWidth = 14;
      context.beginPath();
      context.roundRect(20, 20, width - 40, height - 40, 56);
      context.stroke();
    } else if (tone !== "NEUTRAL") {
      // 색을 구분하기 어려워도 알 수 있도록 모양으로도 표시한다
      const lines =
        tone === "CORRECT"
          ? [[-140, 86, -108, 118, -52, 52]]
          : [
              [-124, 54, -60, 118],
              [-60, 54, -124, 118],
            ];
      context.lineWidth = 20;
      context.beginPath();
      for (const line of lines) {
        for (let i = 0; i < line.length; i += 2) {
          if (i === 0) context.moveTo(width + line[i], line[i + 1]);
          else context.lineTo(width + line[i], line[i + 1]);
        }
      }
      context.stroke();
    }

    // 키캡 각인처럼 왼쪽 위에 번호
    context.fillStyle = accent;
    context.font = `900 104px ${FONT}`;
    context.textBaseline = "top";
    context.textAlign = "left";
    context.fillText(String(this.zone), 48, 42);

    // 선지는 아래쪽 영역에 들어갈 때까지 글자를 줄인다 (긴 선지는 세 줄)
    let fontSize = 90;
    let lines: string[];
    do {
      fontSize -= 6;
      context.font = `800 ${fontSize}px ${FONT}`;
      lines = wrapText(context, text, width - 90);
    } while (lines.length * fontSize > TEXT_AREA_HEIGHT && fontSize > 36);

    context.fillStyle = "#1b2440";
    context.textAlign = "center";
    context.textBaseline = "middle";
    const lineHeight = fontSize * 1.15;
    lines.forEach((line, index) => {
      const offset = (index - (lines.length - 1) / 2) * lineHeight;
      context.fillText(line, width / 2, height - 128 + offset);
    });

    this.texture.needsUpdate = true;
  }
}
