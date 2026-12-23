import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  RingGeometry,
  SphereGeometry,
  Vector2,
} from "three";
import type { Point } from "./layout";
import type { TrapType } from "./types";

const SLIME_COLORS = [
  "#3b82f6",
  "#f472b6",
  "#34d399",
  "#a78bfa",
  "#fb923c",
  "#facc15",
];

const SLIME_CENTER = 0.25;
const GHOST_HEIGHT = 0.9;
const MARKER_HEIGHT = 1.6;
const GHOST_RISE_AT = 0.7;
const GHOST_LEAVE_AT = 1.4;

const createSlimeGeometry = () => {
  const geometry = new SphereGeometry(0.5, 28, 20);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    // 아래쪽을 눌러 바닥에 퍼진 물방울 모양으로
    const y = position.getY(i);
    position.setY(i, (y < 0 ? y * 0.5 : y) + SLIME_CENTER);
  }
  geometry.computeVertexNormals();
  return geometry;
};

const createGhostGeometry = () => {
  const profile = [new Vector2(0.4, 0), new Vector2(0.4, 0.35)];
  for (let i = 1; i <= 8; i++) {
    const angle = (i / 8) * (Math.PI / 2);
    profile.push(
      new Vector2(Math.cos(angle) * 0.4, 0.35 + Math.sin(angle) * 0.4),
    );
  }
  const geometry = new LatheGeometry(profile, 30);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0) continue;
    // 치맛자락 물결
    const angle = Math.atan2(position.getZ(i), position.getX(i));
    position.setY(i, Math.sin(angle * 6) * 0.08);
  }
  geometry.computeVertexNormals();
  return geometry;
};

const GEOMETRY = {
  slime: createSlimeGeometry(),
  ghost: createGhostGeometry(),
  eye: new SphereGeometry(0.12, 14, 10),
  pupil: new CircleGeometry(0.065, 14),
  glint: new CircleGeometry(0.024, 8),
  cross: new BoxGeometry(0.2, 0.05, 0.02),
  marker: new ConeGeometry(0.17, 0.26, 4).rotateX(Math.PI),
  ring: new RingGeometry(0.58, 0.68, 32).rotateX(-Math.PI / 2),
};

const MATERIAL = {
  white: new MeshBasicMaterial({ color: "#ffffff" }),
  dark: new MeshBasicMaterial({ color: "#1e293b" }),
  mine: new MeshBasicMaterial({ color: "#2563eb" }),
  ghost: new MeshLambertMaterial({
    color: "#ffffff",
    emissive: "#94a3b8",
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.85,
  }),
};

const addMesh = (
  parent: Group,
  geometry: BufferGeometry,
  material: Mesh["material"],
  x: number,
  y: number,
  z: number,
) => {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};

/** 슬라임(생존)과 유령(탈락)을 오가는 플레이어 캐릭터 */
export class Character {
  readonly group = new Group();
  /** 선택한 구역. null이면 아직 고르지 않은 상태 */
  zone: number | null = null;
  /** 서 있거나 이동 중인 목적지 */
  destination: Point;
  isAlive = true;
  cheerUntil = 0;

  private readonly body = new Group();
  private readonly openEyes = new Group();
  private readonly crossEyes = new Group();
  private readonly ghost = new Group();
  private readonly mine = new Group();
  private readonly phase = Math.random() * Math.PI * 2;
  private readonly ghostSlot: Point;

  private move: {
    from: Point;
    to: Point;
    elapsed: number;
    duration: number;
    hops: number;
  } | null = null;
  private jiggle = 0;
  private death: { cause: TrapType; elapsed: number } | null = null;

  constructor(
    colorIndex: number,
    isMe: boolean,
    start: Point,
    ghostSlot: Point,
  ) {
    this.destination = start;
    this.ghostSlot = ghostSlot;

    const slime = addMesh(
      this.body,
      GEOMETRY.slime,
      new MeshPhongMaterial({
        color: SLIME_COLORS[colorIndex % SLIME_COLORS.length],
        shininess: 90,
        specular: "#8899aa",
      }),
      0,
      0,
      0,
    );
    slime.castShadow = true;

    for (const side of [-1, 1]) {
      const x = side * 0.17;
      const eye = addMesh(
        this.openEyes,
        GEOMETRY.eye,
        MATERIAL.white,
        x,
        0.11,
        0.42,
      );
      eye.scale.z = 0.7;
      addMesh(this.openEyes, GEOMETRY.pupil, MATERIAL.dark, x, 0.11, 0.51);
      addMesh(
        this.openEyes,
        GEOMETRY.glint,
        MATERIAL.white,
        x + 0.025,
        0.14,
        0.515,
      );
      for (const angle of [-1, 1]) {
        addMesh(
          this.crossEyes,
          GEOMETRY.cross,
          MATERIAL.dark,
          x,
          0.13,
          0.52,
        ).rotation.z = (angle * Math.PI) / 4;
      }
      addMesh(this.ghost, GEOMETRY.pupil, MATERIAL.dark, x * 0.8, 0.42, 0.41);
    }
    this.crossEyes.visible = false;
    for (const eyes of [this.openEyes, this.crossEyes]) {
      // 내려다보는 카메라에서도 표정이 보이도록 얼굴을 위로 든다
      eyes.position.y = SLIME_CENTER;
      eyes.rotation.x = -0.5;
    }
    this.body.add(this.openEyes, this.crossEyes);

    addMesh(this.ghost, GEOMETRY.ghost, MATERIAL.ghost, 0, 0, 0);
    this.ghost.visible = false;

    addMesh(this.mine, GEOMETRY.marker, MATERIAL.mine, 0, MARKER_HEIGHT, 0);
    addMesh(this.mine, GEOMETRY.ring, MATERIAL.mine, 0, 0.02, 0);
    this.mine.visible = isMe;

    this.group.add(this.body, this.ghost, this.mine);
    this.group.position.set(start.x, 0, start.z);
  }

  /** 닉네임을 띄울 높이 */
  get labelHeight() {
    return this.ghost.visible ? this.ghost.position.y + 0.95 : 0.95;
  }

  moveTo(to: Point) {
    this.destination = to;
    const from = { x: this.group.position.x, z: this.group.position.z };
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    if (distance < 0.01) return;
    this.move = {
      from,
      to,
      elapsed: 0,
      duration: MathUtils.clamp(distance / 6, 0.35, 0.95),
      hops: Math.max(1, Math.round(distance / 1.2)),
    };
  }

  /** 함정이 떨어지기 전에 도착하도록 남은 이동을 줄인다 */
  hurry() {
    if (!this.move) return;
    const { to } = this.move;
    this.moveTo(to);
    if (this.move) this.move.duration = Math.min(this.move.duration, 0.45);
  }

  die(cause: TrapType) {
    if (!this.isAlive) return;
    this.isAlive = false;
    this.move = null;
    this.death = { cause, elapsed: 0 };
    this.openEyes.visible = false;
    this.crossEyes.visible = true;
    // 납작해지면 얼굴이 윗면을 향하도록
    if (cause === "HAMMER") this.crossEyes.rotation.x = -1.3;
    this.mine.visible = false;
  }

  /** 연출 없이 바로 유령으로 전환 */
  becomeGhost() {
    this.isAlive = false;
    this.death = null;
    this.body.visible = false;
    this.mine.visible = false;
    this.ghost.visible = true;
    this.ghost.scale.setScalar(1);
    this.moveTo(this.ghostSlot);
  }

  update(delta: number, time: number) {
    let height = 0;
    let stretch = 1 + Math.sin(time * 3 + this.phase) * 0.03;
    let turn = 0;

    if (this.move) {
      const { from, to, duration, hops } = this.move;
      this.move.elapsed += delta;
      const progress = Math.min(1, this.move.elapsed / duration);
      this.group.position.x = MathUtils.lerp(from.x, to.x, progress);
      this.group.position.z = MathUtils.lerp(from.z, to.z, progress);
      const hop = Math.abs(Math.sin(progress * hops * Math.PI));
      height = hop * 0.45;
      stretch = 0.85 + hop * 0.35;
      // 얼굴이 계속 보이도록 진행 방향으로 살짝만 돌린다
      turn = MathUtils.clamp(
        Math.atan2(to.x - from.x, Math.abs(to.z - from.z)),
        -0.8,
        0.8,
      );
      if (progress === 1) {
        this.move = null;
        this.jiggle = 1;
      }
    } else if (this.isAlive && time < this.cheerUntil) {
      const hop = Math.abs(Math.sin(time * 6 + this.phase));
      height = hop * 0.55;
      stretch = 0.85 + hop * 0.3;
    }

    this.jiggle = Math.max(0, this.jiggle - delta * 2.5);
    stretch -= Math.sin(this.jiggle * 14) * this.jiggle * 0.22;

    this.body.rotation.y = MathUtils.damp(
      this.body.rotation.y,
      turn,
      12,
      delta,
    );

    if (this.death) {
      this.updateDeath(delta);
    } else if (this.isAlive) {
      const width = 1 / Math.sqrt(stretch);
      this.body.scale.set(width, stretch, width);
      this.body.position.y = height;
      this.mine.children[0].position.y =
        MARKER_HEIGHT + Math.sin(time * 5) * 0.08;
    } else {
      this.ghost.position.y =
        GHOST_HEIGHT + Math.sin(time * 2 + this.phase) * 0.12;
    }
  }

  private updateDeath(delta: number) {
    if (!this.death) return;
    const t = (this.death.elapsed += delta);

    // 유령이 빠져나오는 동안 몸은 사라진다
    const rise = MathUtils.clamp((t - GHOST_RISE_AT) / 0.5, 0, 1);
    const remain = 1 - rise;

    if (this.death.cause === "HAMMER") {
      const flat = Math.min(1, t / 0.06);
      const width = MathUtils.lerp(1, 1.6, flat) * remain;
      this.body.scale.set(width, MathUtils.lerp(1, 0.1, flat), width);
      this.body.position.y = 0.02;
    } else {
      const lift = Math.min(1, t / 0.1);
      this.body.scale.setScalar(Math.max(0.001, remain));
      this.body.position.y = lift * 0.6;
      this.body.rotation.z = Math.sin(t * 45) * 0.25 * Math.exp(-t * 4);
    }

    this.ghost.visible = rise > 0;
    this.ghost.scale.setScalar(Math.max(0.001, rise));
    this.ghost.position.y = rise * GHOST_HEIGHT;

    if (t >= GHOST_LEAVE_AT) this.becomeGhost();
  }
}
