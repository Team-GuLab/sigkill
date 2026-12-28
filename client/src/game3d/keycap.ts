import {
  CanvasTexture,
  Group,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector2,
} from "three";
import {
  IS_PORTRAIT,
  KEY_DEPTH,
  KEY_HEIGHT,
  KEY_WIDTH,
  type Point,
} from "./layout";
import { CAP, CAP_TEXT, CORRECT, MINE, WRONG, ZONES } from "./palette";
import { addMesh, createLoft, paintCap } from "./shapes";

export type KeyTone = "NEUTRAL" | "SELECTED" | "CORRECT" | "WRONG";

const FONT = `Jua, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`;
const PIXELS_PER_UNIT = 180;
/** 비스듬히 보여 납작해지는 만큼 글자를 세로로 늘이는 배율 */
const TEXT_STRETCH = IS_PORTRAIT ? 1 : 1.2;
/** 색을 구분하기 어려워도 알 수 있게, 정답을 공개하면 번호를 대신하는 표시 */
const MARKS: Partial<Record<KeyTone, string>> = { CORRECT: "✓", WRONG: "×" };

// 옆면을 비스듬히 깎은 만큼 윗면이 작다
const TOP_WIDTH = KEY_WIDTH - 0.46;
const TOP_DEPTH = KEY_DEPTH - 0.46;
/** 캐릭터가 서는 뒤쪽을 뺀, 선지가 들어가는 앞쪽의 높이(px) */
const TEXT_AREA_HEIGHT =
  TOP_DEPTH * PIXELS_PER_UNIT - (IS_PORTRAIT ? 420 : 350);
const MAX_FONT_SIZE = Math.min(150, Math.floor(TEXT_AREA_HEIGHT / 2));
/** 이 크기로 한 줄에 들어가면 줄을 나누지 않는다 */
const ONE_LINE_FONT_SIZE = 104;
const LINE_HEIGHT = 1.15;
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
    line = ((breakAt > 0 ? line.slice(breakAt + 1) : "") + char).trimStart();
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
  private readonly skirtMaterial = new MeshStandardMaterial({
    roughness: 0.75,
  });
  private readonly zone: number;
  private readonly center: Point;
  private height = 0;
  private velocity = 0;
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
      new MeshStandardMaterial({ map: this.texture, roughness: 0.85 }),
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

  update(delta: number) {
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
  }

  /** 내용이 바뀐 경우에만 텍스처를 다시 그린다 */
  draw(text: string, tone: KeyTone) {
    this.paint(text, tone);
    // 글꼴이 늦게 오면 기기 글꼴로 먼저 그리고, 받은 뒤 다시 그린다
    const font = `16px ${FONT}`;
    if (document.fonts.check(font, text)) return;
    void document.fonts.load(font, text).then(() => {
      if (this.drawnKey !== `${tone}:${text}`) return;
      this.drawnKey = "";
      this.paint(text, tone);
    });
  }

  private paint(text: string, tone: KeyTone) {
    const key = `${tone}:${text}`;
    const context = this.canvas.getContext("2d");
    if (key === this.drawnKey || !context) return;
    this.drawnKey = key;

    const { width, height } = this.canvas;
    const zone = ZONES[(this.zone - 1) % ZONES.length];
    const neutral = { skirt: zone.skirt, cap: CAP };
    const { skirt, cap } = {
      NEUTRAL: neutral,
      SELECTED: neutral,
      CORRECT,
      WRONG,
    }[tone];
    this.skirtMaterial.color.set(skirt);
    this.skirtMaterial.emissive.set(skirt);
    this.skirtMaterial.emissiveIntensity = tone === "CORRECT" ? 0.15 : 0;

    paintCap(context, cap, skirt, tone === "NEUTRAL" ? "30" : "70");

    if (tone === "SELECTED") {
      context.strokeStyle = MINE;
      context.lineWidth = 14;
      context.beginPath();
      context.roundRect(20, 20, width - 40, height - 40, 56);
      context.stroke();
    }

    // 캐릭터에 가리지 않도록 번호도 선지와 함께 앞쪽에 적는다
    const mark = MARKS[tone] ?? `${this.zone}.`;
    this.drawText(
      context,
      text ? `${mark}\u00a0${text}` : String(this.zone),
      tone in MARKS,
    );
    this.texture.needsUpdate = true;
  }

  /** 캐릭터가 서지 않는 앞쪽에 선지를 적는다 */
  private drawText(
    context: CanvasRenderingContext2D,
    text: string,
    isMarked: boolean,
  ) {
    const { width, height } = this.canvas;
    const maxWidth = width - 80;
    const isTooLong = (word: string) =>
      context.measureText(word).width > maxWidth;
    context.font = `${ONE_LINE_FONT_SIZE}px ${FONT}`;
    const canBeOneLine = !isTooLong(text);
    let fontSize = MAX_FONT_SIZE;
    let lines: string[];
    // 단어가 잘리지 않고 영역에 들어갈 때까지 줄인다. 짧은 선지는 한 줄, 긴 선지는 세 줄까지 된다
    do {
      fontSize -= 6;
      context.font = `${fontSize}px ${FONT}`;
      lines = wrapText(context, text, maxWidth);
    } while (
      fontSize > 36 &&
      ((canBeOneLine && lines.length > 1) ||
        lines.length * fontSize * LINE_HEIGHT * TEXT_STRETCH >
          TEXT_AREA_HEIGHT ||
        text.split(" ").some(isTooLong))
    );

    context.fillStyle = CAP_TEXT;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.save();
    context.translate(width / 2, height - 30 - TEXT_AREA_HEIGHT / 2);
    context.scale(1, TEXT_STRETCH);
    lines.forEach((line, index) => {
      const offset = (index - (lines.length - 1) / 2) * fontSize * LINE_HEIGHT;
      context.fillText(line, 0, offset);
    });
    if (isMarked) {
      // 표시는 글꼴이 가늘어 테두리를 그려 굵게 한다
      const x = -context.measureText(lines[0]).width / 2;
      const y = -((lines.length - 1) / 2) * fontSize * LINE_HEIGHT;
      context.textAlign = "left";
      context.lineWidth = fontSize * 0.09;
      context.lineJoin = "round";
      context.strokeStyle = CAP_TEXT;
      context.strokeText(lines[0][0], x, y);
    }
    context.restore();
  }
}
