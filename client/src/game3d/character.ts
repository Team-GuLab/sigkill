import {
  BackSide,
  Color,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Effects } from "./effects";
import { IS_PORTRAIT, type Point } from "./layout";
import type { Look } from "./look";
import { FLAT } from "./materials";
import { addMesh, addPart, createCanvasTexture, mergeParts } from "./shapes";
import { INK, SLIMES } from "./palette";
import { type Face, MINE_RING, Slime } from "./slime";

const X_AXIS = new Vector3(1, 0, 0);
const GHOST_HEIGHT = 0.8;
/** 유령의 고리 위로 이름표를 띄우는 높이 */
const GHOST_LABEL_HEIGHT = 1.5;
/** 세로 화면은 경기장이 작게 보여 캐릭터를 키운다 */
const SIZE = IS_PORTRAIT ? 1.02 : 0.95;
/** 여럿이 모여도 내 캐릭터가 먼저 보이게 키우는 배율 */
const MY_SIZE = SIZE * 1.17;
/** 높이 뜨면 뒷줄 키캡 위에 있는 것처럼 보여, 구역에 선 유령은 낮게 뜬다 */
const GHOST_ZONE_HEIGHT = 0.15;
const GHOST_RISE_TIME = 0.5;
const GHOST_WAIT_TIME = 0.15;
/** 날아가는 도중에 떠오르는 높이 */
const GHOST_ARC = 0.45;
/** 전원 탈락했을 때 유령들이 들썩이는 높이 */
const GHOST_DANCE = 0.7;
/** 속도 1마다 기우는 각도(rad)와 그 한계 */
const GHOST_LEAN = 0.13;
const GHOST_MAX_LEAN = 0.35;
const GHOST_STIFFNESS = 130;
const GHOST_DAMPING = 8;
const STRETCH_STIFFNESS = 260;
const STRETCH_DAMPING = 13;
const FALL_HEIGHT = 7;
export const FALL_TIME = 0.45;

/** 함정이 정하는 탈락 연출. 캐릭터는 유령으로 바뀌는 과정만 맡는다 */
export interface Death {
  face: Face;
  /** 유령이 나오기 시작하는 시각(초) */
  ghostAt: number;
  /** 유령이 나오는 자리. 없으면 탈락한 자리 */
  ghostFrom?: Point;
  /** 키캡과 함께 오르내리는지 여부 */
  isOnKeycap?: boolean;
  /** 닉네임이 몸을 따라가지 않아 숨겨야 하는지 여부 */
  isCarriedAway?: boolean;
  /**
   * 매 프레임 몸의 자세를 정한다
   * @param remain - 유령이 빠져나오는 동안 1에서 0으로 줄어드는 값
   */
  pose: (body: Group, elapsed: number, remain: number) => void;
}

const createGhostGeometry = () => {
  const profile = [
    new Vector2(0.36, 0),
    new Vector2(0.4, 0.12),
    new Vector2(0.41, 0.35),
  ];
  for (let i = 1; i <= 8; i++) {
    const angle = (i / 8) * (Math.PI / 2);
    profile.push(
      new Vector2(Math.cos(angle) * 0.41, 0.38 + Math.sin(angle) * 0.42),
    );
  }
  const geometry = new LatheGeometry(profile, 36);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0.1) continue;
    // 치맛자락 물결
    const angle = Math.atan2(position.getZ(i), position.getX(i));
    position.setY(i, position.getY(i) + Math.sin(angle * 6) * 0.07);
  }
  geometry.computeVertexNormals();
  return geometry;
};

const createGhostDetails = () => {
  const root = new Group();
  for (const side of [-1, 1]) {
    const eye = new SphereGeometry(1, 10, 8);
    addPart(root, eye, INK, side * 0.14, 0.46, 0.38).scale.set(
      0.05,
      0.075,
      0.03,
    );
  }
  const halo = new TorusGeometry(0.2, 0.025, 6, 24).rotateX(Math.PI / 2);
  addPart(root, halo, "#ffcf4a", 0, 1.04, 0);
  return mergeParts(root);
};

const GHOST_SIZE = 1.2;
const GHOST_GEOMETRY = createGhostGeometry().scale(
  GHOST_SIZE,
  GHOST_SIZE,
  GHOST_SIZE,
);
const GHOST_DETAILS = createGhostDetails().scale(
  GHOST_SIZE,
  GHOST_SIZE,
  GHOST_SIZE,
);
/** 누구였는지 알 수 있게 유령에 남기는 몸 색의 비율 */
const GHOST_TINT = 0.45;
/** 구역에 떠 있는 유령의 그림자 진하기 */
const GHOST_SHADOW = 0.6;
const GHOST_OPACITY = 0.94;
/** 옅은 바닥에서도 몸이 보이게 두르는 테두리 */
const GHOST_OUTLINE_GEOMETRY = GHOST_GEOMETRY.clone().scale(1.07, 1.05, 1.07);
const GHOST_OUTLINE_MATERIAL = new MeshBasicMaterial({
  color: "#7f93c8",
  side: BackSide,
  transparent: true,
});
/** 생존자의 화면을 가리지 않도록 옅어진 유령 */
const FADED_OPACITY = 0.4;
const GHOST_MATERIAL = new MeshStandardMaterial({
  color: "#e6eeff",
  roughness: 0.8,
  emissive: "#9db8ff",
  emissiveIntensity: 0.12,
  transparent: true,
  opacity: GHOST_OPACITY,
});

const CONTACT_GEOMETRY = new PlaneGeometry(1.45, 1.45).rotateX(-Math.PI / 2);
const CONTACT_TEXTURE = createCanvasTexture(64, 64, context => {
  const blur = context.createRadialGradient(32, 32, 2, 32, 32, 31);
  blur.addColorStop(0, "rgba(20, 28, 60, 0.6)");
  blur.addColorStop(1, "rgba(20, 28, 60, 0)");
  context.fillStyle = blur;
  context.fillRect(0, 0, 64, 64);
});

/** 슬라임(생존)과 유령(탈락)을 오가는 플레이어 캐릭터 */
export class Character {
  readonly group = new Group();
  readonly color: string;
  readonly isMe: boolean;
  /** 서 있는 구역. null이면 구역 밖 */
  zone: number | null = null;
  /** 서 있거나 이동 중인 목적지 */
  destination: Point;
  isAlive = true;
  isScared = false;
  /** 생존자의 화면에서 옅게 보이는 유령인지 여부 */
  isFaded = false;
  cheerUntil = 0;

  private readonly slime: Slime;
  private readonly ghost = new Group();
  // 캐릭터마다 옅어지는 때가 달라 재질을 따로 둔다
  private readonly ghostMaterial = GHOST_MATERIAL.clone();
  private readonly ghostDetailMaterial = FLAT.clone();
  private readonly ghostOutlineMaterial = GHOST_OUTLINE_MATERIAL.clone();
  private ghostHeight = GHOST_HEIGHT;
  /** 유령이 기운 각도. x는 좌우, y는 앞뒤 */
  private readonly lean = new Vector2();
  private readonly leanVelocity = new Vector2();
  private readonly mine: Mesh;
  /** 발밑에 닿는 그림자. 뛰어오르면 옅어진다 */
  private readonly contact: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly effects: Effects;
  private readonly phase = Math.random() * Math.PI * 2;

  private move: {
    from: Point;
    to: Point;
    elapsed: number;
    duration: number;
    hops: number;
    landed: number;
  } | null = null;
  /** 하늘에서 떨어지기 시작한 뒤 지난 시간(초). 음수면 차례를 기다리는 중 */
  private fallElapsed: number | null = null;
  private height = 0;
  private stretch = 1;
  private stretchVelocity = 0;
  private death: (Death & { elapsed: number }) | null = null;

  constructor(look: Look, isMe: boolean, start: Point, effects: Effects) {
    this.color = SLIMES[look.color];
    this.isMe = isMe;
    this.destination = start;
    this.effects = effects;
    this.slime = new Slime(look);
    this.ghostMaterial.color.lerp(new Color(this.color), GHOST_TINT);

    addMesh(this.ghost, GHOST_GEOMETRY, this.ghostMaterial);
    addMesh(this.ghost, GHOST_OUTLINE_GEOMETRY, this.ghostOutlineMaterial);
    addMesh(this.ghost, GHOST_DETAILS, this.ghostDetailMaterial);
    this.ghost.visible = false;

    this.mine = addMesh(this.group, MINE_RING, FLAT, 0, 0.02, 0);
    this.mine.visible = isMe;

    this.contact = new Mesh(
      CONTACT_GEOMETRY,
      new MeshBasicMaterial({
        map: CONTACT_TEXTURE,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.contact.position.y = 0.012;

    this.group.add(this.slime.group, this.ghost, this.contact);
    this.group.scale.setScalar(isMe ? MY_SIZE : SIZE);
    this.group.position.set(start.x, 0, start.z);
  }

  /** 닉네임을 띄울 자리. 캐릭터의 발밑에서 얼마나 떨어졌는지이며, 숨겨야 하면 null */
  get labelOffset() {
    if (!this.group.visible || this.isFaded) return null;
    if (this.ghost.visible) {
      return new Vector3(0, GHOST_LABEL_HEIGHT, 0)
        .applyAxisAngle(X_AXIS, this.ghost.rotation.x)
        .add(this.ghost.position);
    }
    if (this.death) {
      return this.death.isCarriedAway ? null : new Vector3(0, 0.7, 0);
    }
    // 카메라 쪽으로 몸을 젖힌 만큼 머리 끝도 뒤로 간다
    const offset = new Vector3(0, this.slime.height + 0.08, 0);
    offset.applyAxisAngle(X_AXIS, this.slime.group.rotation.x);
    offset.y += this.height * 0.9;
    return offset;
  }

  get isOnKeycap() {
    return this.isAlive || Boolean(this.death?.isOnKeycap);
  }

  /** 탈락 연출이 끝나지 않아 아직 유령이 되지 않은 상태 */
  get isDying() {
    return this.death !== null;
  }

  /** 함정이 붙잡아야 하는 몸 */
  get body() {
    return this.slime.group;
  }

  /** 하늘에서 떨어지며 등장한다 */
  dropIn(delay: number) {
    this.fallElapsed = -delay;
    this.group.visible = false;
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
      duration: MathUtils.clamp(distance / 5.5, 0.38, 1),
      hops: Math.max(1, Math.round(distance / 1.4)),
      landed: 0,
    };
  }

  /** 함정이 떨어지기 전에 도착하도록 남은 이동을 줄인다 */
  hurry() {
    if (!this.move) return;
    const { to } = this.move;
    this.moveTo(to);
    if (this.move) this.move.duration = Math.min(this.move.duration, 0.45);
  }

  die(death: Death) {
    if (!this.isAlive) return;
    this.isAlive = false;
    this.move = null;
    this.death = { ...death, elapsed: 0 };
    this.slime.setFace(death.face);
    this.mine.visible = false;
  }

  /** 연출 없이 바로 유령으로 전환 */
  becomeGhost() {
    this.isAlive = false;
    this.death = null;
    // 등장하기 전에 탈락한 상태를 받아도 유령이 보이게 한다
    this.fallElapsed = null;
    this.group.visible = true;
    this.slime.group.visible = false;
    this.mine.visible = this.isMe;
    this.contact.material.opacity = 0;
    this.contact.scale.setScalar(1);
    this.ghost.visible = true;
    this.ghost.scale.setScalar(1);
    // 함정이 멀리 데려갔어도 서 있던 자리로 돌아온다
    this.moveTo(this.destination);
  }

  wearCrown() {
    this.slime.wearCrown(true);
  }

  /** 게임이 끝나 대기방으로 돌아갈 때 우승 연출을 거둔다 */
  calmDown() {
    this.cheerUntil = 0;
    this.slime.wearCrown(false);
  }

  dispose() {
    this.slime.dispose();
    this.ghostMaterial.dispose();
    this.ghostDetailMaterial.dispose();
    this.ghostOutlineMaterial.dispose();
    this.contact.material.dispose();
  }

  /** @param tilt - 내려다보는 카메라에 얼굴이 보이도록 몸을 젖히는 각도 */
  update(delta: number, time: number, tilt: number) {
    this.updateMove(delta);
    if (this.death) this.updateDeath(delta);
    else if (this.isAlive) this.updateBody(delta, time, tilt);
    else this.updateGhost(delta, time, tilt);
  }

  /** 머리부터 기울여 날아가고, 멈추면 반대로 출렁이다가 바로 선다 */
  private updateGhost(delta: number, time: number, tilt: number) {
    const opacity = MathUtils.damp(
      this.ghostMaterial.opacity,
      this.isFaded ? FADED_OPACITY : GHOST_OPACITY,
      6,
      delta,
    );
    this.ghostMaterial.opacity = opacity;
    this.ghostDetailMaterial.opacity = opacity / GHOST_OPACITY;
    this.ghostOutlineMaterial.opacity = opacity / GHOST_OPACITY;

    this.contact.material.opacity = MathUtils.damp(
      this.contact.material.opacity,
      this.zone === null || this.isFaded ? 0 : GHOST_SHADOW,
      6,
      delta,
    );

    let arc = 0;
    let speedX = 0;
    let speedZ = 0;
    if (this.move) {
      const { from, to, elapsed, duration } = this.move;
      const wave = Math.sin((elapsed / duration) * Math.PI);
      arc = wave * GHOST_ARC;
      speedX = ((to.x - from.x) / duration) * wave;
      // 내려다보는 카메라에 얼굴이 가려지지 않게 앞뒤로는 덜 기운다
      speedZ = ((to.z - from.z) / duration) * wave * 0.35;
    }

    const target = new Vector2(speedX, speedZ)
      .multiplyScalar(GHOST_LEAN)
      .clampLength(0, GHOST_MAX_LEAN);
    // 프레임이 끊겨도 용수철이 발산하지 않도록 잘게 나눈다
    const steps = Math.ceil(delta / 0.017);
    const step = delta / steps;
    for (let i = 0; i < steps; i++) {
      this.leanVelocity
        .addScaledVector(target, GHOST_STIFFNESS * step)
        .addScaledVector(this.lean, -GHOST_STIFFNESS * step)
        .multiplyScalar(Math.exp(-GHOST_DAMPING * step));
      this.lean.addScaledVector(this.leanVelocity, step);
    }

    this.ghostHeight = MathUtils.damp(
      this.ghostHeight,
      this.zone === null ? GHOST_HEIGHT : GHOST_ZONE_HEIGHT,
      6,
      delta,
    );
    const { x, y } = this.lean;
    const sway = time * 2 + this.phase;
    const tall = 1 + this.lean.length() * 0.35 + Math.sin(sway) * 0.02;
    const wide = 1 / Math.sqrt(tall);
    this.ghost.scale.set(wide, tall, wide);
    this.ghost.rotation.set(y - tilt, x, -x + Math.sin(sway * 0.6) * 0.05);
    this.ghost.position.y = this.ghostHeight + arc + Math.sin(sway) * 0.12;
    if (time < this.cheerUntil) {
      const beat = time * 5 + this.phase;
      this.ghost.position.y += Math.abs(Math.sin(beat)) * GHOST_DANCE;
      this.ghost.rotation.z += Math.sin(beat) * 0.3;
    }
  }

  private updateMove(delta: number) {
    if (!this.move) return;
    const { from, to, duration, hops, landed } = this.move;
    this.move.elapsed += delta;
    const progress = Math.min(1, this.move.elapsed / duration);
    // 유령은 천천히 떠나고 천천히 멈춘다
    const eased = this.isAlive
      ? progress
      : MathUtils.smoothstep(progress, 0, 1);
    this.group.position.x = MathUtils.lerp(from.x, to.x, eased);
    this.group.position.z = MathUtils.lerp(from.z, to.z, eased);

    const steps = Math.floor(progress * hops);
    if (steps > landed) {
      this.move.landed = steps;
      if (this.isAlive) {
        const { x, z } = this.group.position;
        this.effects.dust({ x, z }, steps === hops ? 5 : 3, 0.32, 1.2);
      }
    }
    if (progress === 1) {
      this.move = null;
      this.stretchVelocity = -6;
    }
  }

  /** @returns 떨어지는 중이면 현재 높이, 아니면 null */
  private updateFall(delta: number) {
    if (this.fallElapsed === null) return null;
    this.fallElapsed += delta;
    this.group.visible = this.fallElapsed >= 0;
    const progress = Math.max(0, this.fallElapsed) / FALL_TIME;
    if (progress < 1) return FALL_HEIGHT * (1 - progress ** 2);

    this.fallElapsed = null;
    this.stretchVelocity = -14;
    const { x, z } = this.group.position;
    this.effects.dust({ x, z }, 8, 0.4, 1.8);
    return null;
  }

  private updateBody(delta: number, time: number, tilt: number) {
    const fallHeight = this.updateFall(delta);
    const isCheering = time < this.cheerUntil;
    let height = 0;
    let stretch = 1 + Math.sin(time * 2.6 + this.phase) * 0.025;
    let turn = Math.sin(time * 0.7 + this.phase) * 0.12;

    if (fallHeight !== null) {
      height = fallHeight;
      stretch = 1.25;
    } else if (this.move) {
      const { from, to, elapsed, duration, hops } = this.move;
      const hop = ((elapsed / duration) * hops) % 1;
      height = Math.sin(hop * Math.PI) * 0.6;
      // 땅에 닿은 순간 웅크렸다가 공중에서 늘어난다
      stretch = hop < 0.12 ? 0.72 : 0.86 + Math.sin(hop * Math.PI) * 0.38;
      // 얼굴이 계속 보이도록 진행 방향으로 살짝만 돌린다
      turn = MathUtils.clamp(
        Math.atan2(to.x - from.x, Math.abs(to.z - from.z)),
        -0.9,
        0.9,
      );
    } else if (isCheering) {
      const beat = (time * 1.75 + this.phase) % 1;
      const hop = Math.min(1, beat / 0.72);
      height = Math.sin(hop * Math.PI) * 0.7;
      stretch = hop === 1 ? 0.74 : 0.9 + Math.sin(hop * Math.PI) * 0.3;
      turn = Math.sin(time * 3) * 0.25;
    }

    // 프레임이 끊겨도 용수철이 발산하지 않도록 잘게 나눈다
    const steps = Math.ceil(delta / 0.017);
    for (let i = 0; i < steps; i++) {
      const force = (stretch - this.stretch) * STRETCH_STIFFNESS;
      this.stretchVelocity +=
        (force - this.stretchVelocity * STRETCH_DAMPING) * (delta / steps);
      this.stretch += this.stretchVelocity * (delta / steps);
    }

    const { group } = this.slime;
    const tall = MathUtils.clamp(this.stretch, 0.45, 1.6);
    const wide = 1 / Math.sqrt(tall);
    group.scale.set(wide, tall, wide);
    group.position.set(
      this.isScared ? Math.sin(time * 60) * 0.018 : 0,
      height,
      0,
    );
    group.rotation.x = -tilt;
    group.rotation.y = MathUtils.damp(group.rotation.y, turn, 10, delta);
    this.height = height;

    this.contact.scale.setScalar(Math.max(0.001, 1 - height * 0.35));
    this.contact.material.opacity = Math.max(0, 1 - height * 0.6);
    this.mine.scale.setScalar(1 + Math.sin(time * 4) * 0.04);

    const isBlinking = (time * 0.31 + this.phase) % 1 < 0.04;
    if (this.isScared) this.slime.setFace("scared");
    else if (isCheering) this.slime.setFace("happy");
    else this.slime.setFace(isBlinking ? "blink" : "open");
    this.slime.update(time);
  }

  private updateDeath(delta: number) {
    if (!this.death) return;
    const { ghostAt, ghostFrom, isOnKeycap, pose } = this.death;
    const elapsed = (this.death.elapsed += delta);

    // 유령이 빠져나오는 동안 몸은 사라진다
    const rise = MathUtils.clamp((elapsed - ghostAt) / GHOST_RISE_TIME, 0, 1);
    pose(this.slime.group, elapsed, Math.max(0.001, 1 - rise));
    this.contact.material.opacity = isOnKeycap
      ? 1 - rise
      : Math.max(0, 1 - elapsed * 5);

    if (rise > 0 && !this.ghost.visible) {
      this.ghost.visible = true;
      if (ghostFrom) {
        this.slime.group.visible = false;
        this.group.position.set(ghostFrom.x, 0, ghostFrom.z);
      }
    }
    this.ghost.scale.setScalar(Math.max(0.001, rise));
    this.ghost.position.y = rise * GHOST_HEIGHT;

    if (elapsed >= ghostAt + GHOST_RISE_TIME + GHOST_WAIT_TIME) {
      this.becomeGhost();
    }
  }
}
