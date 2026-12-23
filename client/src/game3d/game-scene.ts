import {
  MathUtils,
  Mesh,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import {
  Board,
  CASE_DEPTH,
  CASE_WIDTH,
  createEnvironment,
  DESK_Y,
} from "./board";
import { Character } from "./character";
import { Effects } from "./effects";
import { Keycap, type KeyTone } from "./keycap";
import {
  ARENA_DEPTH,
  findZoneAt,
  getGhostSlot,
  getRandomSpot,
  getZoneCenter,
  getZoneSlot,
  isCrowded,
} from "./layout";
import { SLIMES } from "./palette";
import { TRAP_FACTORIES } from "./traps";
import {
  STRIKE_DELAY,
  type Trap,
  TRAP_DURATION,
  type TrapStage,
  type TrapTarget,
} from "./traps/trap";
import {
  type ArenaActor,
  type ArenaState,
  type SceneSound,
  TRAP_TYPES,
} from "./types";

/** 정답 공개 후 함정이 등장하기까지의 시간(초). 이동 중인 캐릭터가 도착할 여유 */
const TRAP_DELAY = 0.45;
/** 구역마다 함정이 차례로 떨어지는 간격(초) */
const TRAP_STAGGER = 0.12;
/** 타격 순간 화면을 멈춰 무게감을 주는 시간(초) */
const HIT_STOP = 0.05;
/** 남은 시간을 초마다 소리로 알리기 시작하는 시점(초) */
const TICK_FROM = 3;
const PRESS_DEPTH = 0.22;
const SELECTED_DEPTH = 0.1;
const FRAME_INTERVAL = 1000 / 60;
/** 오래 머무는 대기방에서는 배터리를 아끼려고 절반만 그린다 */
const LOBBY_FRAME_INTERVAL = 1000 / 30;
/** 입장할 때 한 명씩 떨어지는 간격(초) */
const DROP_STAGGER = 0.09;
/** 새 문제가 나올 때 키캡이 차례로 튀는 간격(초) */
const KEY_STAGGER = 0.06;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

// 화면 안에 항상 들어와야 하는 지점 (경기장 모서리 + 뒤편 유령 머리)
const FIT_POINTS = [-1, 1].flatMap(side => [
  new Vector3((side * CASE_WIDTH) / 2, DESK_Y, CASE_DEPTH / 2),
  new Vector3((side * CASE_WIDTH) / 2, 0, -CASE_DEPTH / 2),
  new Vector3(side * 3, 3.2, -ARENA_DEPTH / 2 - 0.6),
]);

const MAX_PIXEL_RATIO = 2;
const LOW_PIXEL_RATIO = 1.25;
const SLOW_FPS = 40;
const FPS_WINDOW = 2000;

const LABEL_GAP = 2;
const LABEL_CLASS =
  "absolute top-0 left-0 max-w-32 truncate rounded-full border-2 px-2 text-[10px] leading-4 font-semibold data-ready:bg-[#2f7d50] data-ready:text-white sm:text-xs sm:leading-5";

interface Player {
  character: Character;
  look: number;
  isReady: boolean;
  label: HTMLSpanElement;
  /** 매 프레임 레이아웃을 다시 계산하지 않도록 기억해 둔 크기 */
  labelSize: { width: number; height: number };
}

/** 카메라 거리와, 경기장을 자리에 맞추려고 화면을 위아래로 미는 거리(px) */
interface View {
  distance: number;
  offsetY: number;
}

interface GameSceneOptions {
  /** @param volume - 0~1. 기본값 1 */
  onSound: (sound: SceneSound, volume?: number) => void;
}

interface ActiveTrap extends Trap {
  volume: number;
  elapsed: number;
  hasStruck: boolean;
}

/**
 * 3D 경기장
 * - sync()로 받은 상태와 화면의 차이를 애니메이션으로 채운다
 * - React·스토어·서버 통신을 모르는 순수 렌더링 계층
 */
export class GameScene {
  private readonly container: HTMLElement;
  private readonly onSound: GameSceneOptions["onSound"];
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 1, 100);
  private readonly cameraDirection = new Vector3();
  /** 화면에서 경기장이 들어갈 자리(px). 없으면 전체 */
  private frame: { top: number; height: number } | null = null;
  /** 자리에 딱 맞는 시점. view가 이 값으로 부드럽게 따라간다 */
  private fit: View = { distance: 20, offsetY: 0 };
  private view: View = { distance: 20, offsetY: 0 };
  private onZoneClick: ((zone: number) => void) | null = null;
  private readonly resizeObserver: ResizeObserver;
  private readonly shouldReduceMotion = matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  private readonly keycaps = new Map<number, Keycap>();
  private readonly players = new Map<number, Player>();
  /** 게임이 끝나고 돌아와도 같은 색을 쓰도록 기억한다 (userId별) */
  private readonly looks = new Map<number, number>();
  private readonly effects = new Effects();
  private readonly board = new Board();
  private readonly environment: ReturnType<typeof createEnvironment>;
  private traps: ActiveTrap[] = [];
  private schedule: { at: number; run: () => void }[] = [];

  private state: ArenaState | null = null;
  private pressedZone: number | undefined;
  private selectedZone: number | null = null;
  private quizStartedAt = 0;
  private secondsLeft = 0;
  private time = 0;
  private lastFrameAt = 0;
  private shake = 0;
  private hitStop = 0;
  private tension = 0;
  private tilt = 0;
  private fpsWindow = { startedAt: 0, frames: 0 };

  /** @throws WebGL을 사용할 수 없는 환경이면 예외가 발생한다 */
  constructor(container: HTMLElement, { onSound }: GameSceneOptions) {
    this.container = container;
    this.onSound = onSound;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.environment = createEnvironment(this.renderer);
    this.scene.environment = this.environment.texture;

    const canvas = this.renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position: absolute; inset: 0; opacity: 0; transition: opacity 0.4s; touch-action: manipulation; -webkit-tap-highlight-color: transparent";
    canvas.addEventListener("click", event => {
      const zone = this.pickZone(event);
      if (zone !== undefined) this.onZoneClick?.(zone);
    });
    canvas.addEventListener("pointerdown", event => {
      this.pressedZone = this.pickZone(event);
    });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
      canvas.addEventListener(type, () => {
        this.pressedZone = undefined;
      });
    }
    canvas.addEventListener("pointermove", event => {
      canvas.style.cursor = this.pickZone(event) === undefined ? "" : "pointer";
    });
    container.append(canvas);

    this.scene.add(this.board.group, this.effects.group);
    for (const zone of [1, 2, 3, 4]) {
      const keycap = new Keycap(zone, getZoneCenter(zone));
      this.keycaps.set(zone, keycap);
      this.scene.add(keycap.group);
    }

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      // 크기를 바꾸면 캔버스가 지워지므로 깜빡이지 않게 바로 다시 그린다
      this.renderer.render(this.scene, this.camera);
    });
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(this.render);
  }

  setZoneClickHandler(handler: ((zone: number) => void) | null) {
    this.onZoneClick = handler;
  }

  /** 경기장이 들어갈 자리를 정한다. 화면 구성이 바뀌면 카메라가 부드럽게 따라간다 */
  setFrame(top: number, height: number) {
    this.frame = { top, height };
    this.fitCamera();
    if (!this.state || this.shouldReduceMotion) this.applyView(this.fit);
  }

  /** @param quizStartedAt - 문제를 받은 시각(Date.now 기준) */
  sync(state: ArenaState, quizStartedAt = 0) {
    const previous = this.state;
    this.state = state;
    this.quizStartedAt = quizStartedAt;

    // 탭이 백그라운드였다면 이전 단계의 연출이 남아 있을 수 있어 먼저 끝낸다
    if (previous && previous.stage !== state.stage) {
      this.flushSchedule();
      this.traps.forEach(({ group }) => this.scene.remove(group));
      this.traps = [];
      this.keycaps.forEach(({ offset }) => offset.set(0, 0));
      this.players.forEach(({ character }) => {
        character.isScared = false;
      });
      if (state.stage === "LOBBY") this.returnToLobby();
    }

    this.syncKeycaps(state);
    this.syncPlayers(state, !previous);
    if (!previous) {
      this.warmUp();
      this.renderer.domElement.style.opacity = "1";
    }

    if (state.stage === previous?.stage) return;
    if (previous?.stage === "LOBBY") this.cheerSurvivors(1.2);
    if (state.stage === "ANSWERING") this.popKeycaps();
    if (state.stage === "RESULT") this.playResult(state);
    if (state.stage === "FINISHED") this.playFinish();
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.scene.traverse(object => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      for (const material of [object.material].flat()) {
        material.map?.dispose();
        material.dispose();
      }
    });
    this.environment.dispose();
    this.renderer.dispose();
    // 방을 여러 번 드나들어도 브라우저의 WebGL 개수 제한에 걸리지 않게 바로 반납한다
    this.renderer.forceContextLoss();
    this.container.replaceChildren();
  }

  /**
   * 처음 등장하는 재질은 그리는 순간 준비하느라 화면이 끊긴다.
   * 숨겨둔 물체와 모든 함정을 한 번 미리 그려 게임 시작과 타격 순간의 끊김을 막는다
   */
  private warmUp() {
    const traps = TRAP_TYPES.map(type => {
      const trap = TRAP_FACTORIES[type](
        {
          center: getZoneCenter(1),
          keycap: this.keycaps.get(1),
          victims: [...this.players.values()].map(({ character }) => character),
          isFirst: true,
        },
        this.getTrapStage(),
      );
      trap.update(STRIKE_DELAY / 2);
      this.scene.add(trap.group);
      return trap;
    });

    const hidden: Object3D[] = [];
    this.scene.traverse(object => {
      if (object.visible) return;
      hidden.push(object);
      object.visible = true;
    });
    this.renderer.render(this.scene, this.camera);
    hidden.forEach(object => {
      object.visible = false;
    });
    traps.forEach(({ group }) => this.scene.remove(group));
    this.keycaps.forEach(({ offset }) => offset.set(0, 0));
    this.renderer.render(this.scene, this.camera);
  }

  private getTrapStage(splatVictim?: Character): TrapStage {
    const { effects, camera } = this;
    return { effects, camera, splatVictim };
  }

  private syncKeycaps(state: ArenaState) {
    this.selectedZone =
      state.actors.find(actor => actor.isMe)?.choiceNumber ?? null;

    for (const [zone, keycap] of this.keycaps) {
      let tone: KeyTone = "NEUTRAL";
      if (state.correctChoiceNumber !== null) {
        tone = zone === state.correctChoiceNumber ? "CORRECT" : "WRONG";
      } else if (zone === this.selectedZone) {
        tone = "SELECTED";
      }
      const choice = state.choices.find(({ number }) => number === zone);
      keycap.draw(choice?.text ?? "", tone);
    }
  }

  /** 탈락한 사람은 새 몸으로 다시 떨어지고, 살아남은 사람은 그 자리에서 이어진다 */
  private returnToLobby() {
    for (const [userId, { character }] of this.players) {
      if (character.isAlive) character.calmDown();
      else this.removePlayer(userId);
    }
  }

  private removePlayer(userId: number) {
    const player = this.players.get(userId);
    if (!player) return;
    this.scene.remove(player.character.group);
    player.character.dispose();
    player.label.remove();
    this.players.delete(userId);
  }

  private syncPlayers(state: ArenaState, isFirst: boolean) {
    const { actors, stage } = state;

    for (const [userId, { character }] of this.players) {
      if (actors.some(actor => actor.userId === userId)) continue;
      if (character.isAlive) {
        this.effects.splash(character.destination, character.color, 10);
      }
      this.removePlayer(userId);
    }

    actors.forEach((actor, index) => {
      const player =
        this.players.get(actor.userId) ??
        this.addPlayer(actor, isFirst ? 0.2 + index * DROP_STAGGER : 0);
      const { character, label } = player;
      character.ghostSlot = getGhostSlot(index, actors.length);

      const isReady = Boolean(actor.isReady);
      if (isReady && !player.isReady) character.cheerUntil = this.time + 0.6;
      player.isReady = isReady;
      label.toggleAttribute("data-ready", isReady);

      // 구역 위에 서 있어도 아직 고르지 않은 상태임을 알 수 있게 표시
      const isThinking =
        stage === "ANSWERING" && actor.isAlive && !actor.choiceNumber;
      const text = [
        actor.isHost && "👑",
        actor.nickname,
        isReady && "✓",
        isThinking && "💭",
      ]
        .filter(Boolean)
        .join(" ");
      if (label.textContent !== text) {
        label.textContent = text;
        player.labelSize = {
          width: label.offsetWidth,
          height: label.offsetHeight,
        };
      }

      if (!character.isAlive) return;
      // 결과 단계의 탈락은 playResult가 함정 연출과 함께 처리한다
      if (!actor.isAlive) {
        if (stage !== "RESULT") character.becomeGhost();
        return;
      }
      if (stage !== "FINISHED" && actor.choiceNumber !== undefined) {
        this.sendTo(character, actor.choiceNumber);
      }
    });
  }

  /**
   * 다른 사람과 겹치지 않는 색을 고른다
   * - 여러 화면에서 같은 사람이 되도록 같은 색으로 보이게 userId에서 시작한다
   */
  private pickLook(userId: number) {
    const used = new Set([...this.players.values()].map(({ look }) => look));
    let look = this.looks.get(userId) ?? userId % SLIMES.length;
    for (let i = 0; i < SLIMES.length && used.has(look); i++) {
      look = (look + 1) % SLIMES.length;
    }
    this.looks.set(userId, look);
    return look;
  }

  private addPlayer(actor: ArenaActor, dropDelay: number) {
    const look = this.pickLook(actor.userId);
    const character = new Character(
      look,
      actor.isMe,
      getRandomSpot(this.getDestinations()),
      this.effects,
    );
    if (!this.shouldReduceMotion) character.dropIn(dropDelay);

    const label = document.createElement("span");
    // 이름표가 겹쳐도 내 이름은 가려지지 않게
    label.className = `${LABEL_CLASS} ${actor.isMe ? "z-10 bg-[#3f6fc4] text-white" : "bg-white/90 text-slate-700"}`;
    label.style.borderColor = character.color;
    this.container.append(label);

    const player: Player = {
      character,
      look,
      isReady: false,
      label,
      labelSize: { width: 0, height: 0 },
    };
    this.players.set(actor.userId, player);
    this.scene.add(character.group);
    return player;
  }

  private getDestinations(except?: Character) {
    return [...this.players.values()]
      .filter(({ character }) => character !== except && character.isAlive)
      .map(({ character }) => character.destination);
  }

  /** 선택한 구역의 빈자리로 보낸다. 선택이 없으면 아무 데나 흩어진다 */
  private sendTo(character: Character, zone: number | null) {
    if (character.zone === zone) return;
    if (zone !== null && !this.keycaps.has(zone)) return;

    character.zone = zone;
    const others = this.getDestinations(character);
    if (zone === null) {
      character.moveTo(getRandomSpot(others));
      return;
    }
    this.onSound("MOVE", character.isMe ? 1 : 0.35);
    // 앞뒤 줄 간격(0.9)보다 작아야 뒷줄이 비어 있을 때 찬 자리로 오해하지 않는다
    let slot = 0;
    while (slot < 5 && isCrowded(getZoneSlot(zone, slot), others, 0.8)) slot++;
    character.moveTo(getZoneSlot(zone, slot));
  }

  private playResult({ actors, correctChoiceNumber, trap }: ArenaState) {
    const victims: Character[] = [];
    for (const actor of actors) {
      const character = this.players.get(actor.userId)?.character;
      if (!character?.isAlive) continue;
      if (actor.isAlive) this.sendTo(character, correctChoiceNumber);
      else victims.push(character);
      character.hurry();
    }

    const wrongZones = [...this.keycaps.keys()].filter(
      zone => zone !== correctChoiceNumber,
    );

    this.after(TRAP_DELAY, () => {
      const targets: Omit<TrapTarget, "isFirst">[] = wrongZones.map(zone => ({
        center: getZoneCenter(zone),
        keycap: this.keycaps.get(zone),
        victims: victims.filter(
          ({ destination }) => findZoneAt(destination, [zone]) !== undefined,
        ),
      }));
      // 오답 구역 밖에 서 있는 탈락자(미제출)는 한 명씩 따로 처리한다
      for (const victim of victims) {
        if (findZoneAt(victim.destination, wrongZones) !== undefined) continue;
        targets.push({ center: victim.destination, victims: [victim] });
      }

      const stage = this.getTrapStage(
        this.shouldReduceMotion
          ? undefined
          : (victims.find(({ isMe }) => isMe) ?? victims[0]),
      );
      targets.forEach((target, index) => {
        this.addTrap(
          TRAP_FACTORIES[trap]({ ...target, isFirst: index === 0 }, stage),
          // 한 명만 노리는 함정은 마지막 구역과 함께 떨어진다
          Math.min(index, wrongZones.length - 1) * TRAP_STAGGER,
          target.victims.length > 0 ? 1 : 0.3,
        );
      });
      victims.forEach(victim => {
        victim.isScared = true;
      });
    });

    this.after(TRAP_DELAY + STRIKE_DELAY + 0.35, () => {
      const survivors = this.cheerSurvivors(2.5);
      if (survivors.length > 0 && correctChoiceNumber !== null) {
        this.effects.confetti(getZoneCenter(correctChoiceNumber), 35);
      }
      if (survivors.some(({ isMe }) => isMe)) this.onSound("CORRECT");
      else if (victims.some(({ isMe }) => isMe)) this.onSound("WRONG");
    });
  }

  private playFinish() {
    const survivors = this.getSurvivors();
    if (survivors.length > 0) this.onSound("WIN");
    survivors.forEach(survivor => {
      survivor.cheerUntil = Infinity;
      survivor.wearCrown();
      this.effects.confetti(
        survivor.destination,
        Math.floor(85 / survivors.length),
      );
    });
  }

  private cheerSurvivors(duration: number) {
    const survivors = this.getSurvivors();
    survivors.forEach(survivor => {
      survivor.cheerUntil = this.time + duration;
    });
    return survivors;
  }

  /** 새 문제가 적힌 키캡이 차례로 눌렸다 올라온다 */
  private popKeycaps() {
    [...this.keycaps.values()].forEach((keycap, index) => {
      this.after(index * KEY_STAGGER, () => keycap.push(-2.5));
    });
  }

  private getSurvivors() {
    return [...this.players.values()]
      .map(({ character }) => character)
      .filter(({ isAlive }) => isAlive);
  }

  private addTrap(trap: Trap, delay: number, volume: number) {
    trap.update(0);
    this.traps.push({ ...trap, volume, elapsed: -delay, hasStruck: false });
    this.scene.add(trap.group);
  }

  private updateTraps(delta: number) {
    this.traps = this.traps.filter(trap => {
      trap.elapsed += delta;
      trap.update(Math.max(0, trap.elapsed));
      if (!trap.hasStruck && trap.elapsed >= STRIKE_DELAY) {
        trap.hasStruck = true;
        trap.strike();
        if (this.state) this.onSound(this.state.trap, trap.volume);
        this.shake = Math.max(this.shake, trap.shake);
        if (!this.shouldReduceMotion) this.hitStop = HIT_STOP;
      }
      if (trap.elapsed < TRAP_DURATION) return true;
      this.scene.remove(trap.group);
      return false;
    });
  }

  private after(delay: number, run: () => void) {
    this.schedule.push({ at: this.time + delay, run });
  }

  private flushSchedule(until = Infinity) {
    const due = this.schedule.filter(({ at }) => at <= until);
    this.schedule = this.schedule.filter(({ at }) => at > until);
    due.forEach(({ run }) => run());
  }

  /** 포인터 아래의 누를 수 있는 구역. 답할 수 없는 상태면 undefined */
  private pickZone(event: MouseEvent) {
    const isMeAlive = this.state?.actors.some(a => a.isMe && a.isAlive);
    if (this.state?.stage !== "ANSWERING" || !isMeAlive) return undefined;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const raycaster = new Raycaster();
    raycaster.setFromCamera(
      new Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((event.clientY - rect.top) / rect.height) * 2,
      ),
      this.camera,
    );
    const point = raycaster.ray.intersectPlane(GROUND, new Vector3());
    return point ? findZoneAt(point, [...this.keycaps.keys()]) : undefined;
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.fitCamera();
    this.applyView(this.fit);
  }

  /** 자리 안에 경기장 전체가 들어오는 가장 가까운 시점을 구한다 */
  private fitCamera() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    const { camera, cameraDirection } = this;
    const frame = this.frame ?? { top: 0, height };
    camera.clearViewOffset();
    camera.updateProjectionMatrix();

    // 세로로 긴 화면일수록 위에서 내려다봐 공간을 채운다
    const pitch = MathUtils.degToRad(camera.aspect < 1.05 ? 66 : 46);
    this.tilt = (pitch - 0.45) * 0.62;
    cameraDirection.set(0, Math.sin(pitch), Math.cos(pitch));
    for (let distance = 10; distance < 80; distance += 0.25) {
      camera.position.copy(cameraDirection).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();

      const points = FIT_POINTS.map(point => point.clone().project(camera));
      const top = ((1 - Math.max(...points.map(({ y }) => y))) / 2) * height;
      const bottom = ((1 - Math.min(...points.map(({ y }) => y))) / 2) * height;
      const right = Math.max(...points.map(({ x }) => x));
      const spare = frame.height * 0.97 - (bottom - top);
      if (right > 0.97 || spare < 0) continue;

      // 남는 공간은 결과 알림이 뜨는 위쪽에 더 많이 둔다
      const target = frame.top + frame.height * 0.985 - spare * 0.3;
      this.fit = { distance, offsetY: bottom - target };
      break;
    }
    this.applyView(this.view);
  }

  private applyView({ distance, offsetY }: View) {
    const { clientWidth: width, clientHeight: height } = this.container;
    this.view = { distance, offsetY };
    this.camera.setViewOffset(width, height, 0, offsetY, width, height);
  }

  private readonly render = (now: number) => {
    // 120Hz 이상 화면에서도 60fps까지만 그린다
    const isLobby = this.state?.stage === "LOBBY";
    const interval = isLobby ? LOBBY_FRAME_INTERVAL : FRAME_INTERVAL;
    if (now - this.lastFrameAt < interval - 2) return;
    this.watchFrameRate(now);
    const elapsed = Math.min(0.1, (now - this.lastFrameAt) / 1000);
    this.lastFrameAt = now;
    // 멈춘 동안에도 흔들림은 이어져야 충격이 느껴진다
    const delta = this.hitStop > 0 ? 0 : elapsed;
    this.hitStop = Math.max(0, this.hitStop - elapsed);
    this.time += delta;

    this.flushSchedule(this.time);
    this.updateTraps(delta);
    this.effects.update(delta);
    for (const [zone, keycap] of this.keycaps) {
      if (zone === this.pressedZone) keycap.press = PRESS_DEPTH;
      else keycap.press = zone === this.selectedZone ? SELECTED_DEPTH : 0;
      keycap.update(delta);
    }
    for (const { character } of this.players.values()) {
      character.update(delta, this.time, this.tilt);
      // 키캡이 눌리면 위에 선 캐릭터도 함께 내려간다
      const { position } = character.group;
      const zone = findZoneAt(position, [...this.keycaps.keys()]);
      const keycap = zone && this.keycaps.get(zone);
      position.y = character.isOnKeycap && keycap ? keycap.group.position.y : 0;
    }

    this.updateMood(delta);
    this.updateCamera(elapsed);
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  };

  /** 함정이 떨어지기 직전 주변을 어둡게 해 시선을 모은다 */
  private updateMood(delta: number) {
    const isTense = this.traps.some(({ hasStruck }) => !hasStruck);
    this.tension = MathUtils.damp(this.tension, isTense ? 1 : 0, 6, delta);
    this.scene.environmentIntensity = MathUtils.lerp(0.62, 0.41, this.tension);
    this.renderer.domElement.style.background = `rgb(50 60 110 / ${(this.tension * 0.22).toFixed(3)})`;

    const { state } = this;
    const quizDuration = state?.stage === "ANSWERING" ? state.quizDuration : 0;
    const remaining = Math.max(
      0,
      this.quizStartedAt + quizDuration - Date.now(),
    );
    this.board.update(this.tension);

    const secondsLeft = Math.ceil(remaining / 1000);
    if (secondsLeft === this.secondsLeft) return;
    this.secondsLeft = secondsLeft;
    if (secondsLeft > 0 && secondsLeft <= TICK_FROM) this.onSound("TICK");
  }

  private updateCamera(delta: number) {
    this.shake = Math.max(0, this.shake - delta * 2.5);
    const { fit, view } = this;
    if (
      Math.abs(fit.distance - view.distance) > 0.01 ||
      Math.abs(fit.offsetY - view.offsetY) > 0.1
    ) {
      this.applyView({
        distance: MathUtils.damp(view.distance, fit.distance, 6, delta),
        offsetY: MathUtils.damp(view.offsetY, fit.offsetY, 6, delta),
      });
    }

    const { position } = this.camera;
    position.copy(this.cameraDirection).multiplyScalar(this.view.distance);
    if (this.shouldReduceMotion) return;

    position.multiplyScalar(1 - this.tension * 0.05);
    const amount = this.shake ** 2 * 0.25;
    const now = this.lastFrameAt / 1000;
    position.x += Math.sin(now * 70) * amount;
    position.y += Math.cos(now * 90) * amount;
  }

  /** 느린 기기에서는 해상도를 한 번만 낮춘다 */
  private watchFrameRate(now: number) {
    const { fpsWindow, renderer } = this;
    // 일부러 적게 그리는 대기방과 다른 탭에 다녀온 시간은 재지 않는다
    if (this.state?.stage === "LOBBY" || now - this.lastFrameAt > 500) {
      fpsWindow.startedAt = now;
      fpsWindow.frames = 0;
      return;
    }
    fpsWindow.frames++;
    const elapsed = now - fpsWindow.startedAt;
    if (elapsed < FPS_WINDOW) return;

    const fps = (fpsWindow.frames * 1000) / elapsed;
    if (fps < SLOW_FPS && renderer.getPixelRatio() > LOW_PIXEL_RATIO) {
      renderer.setPixelRatio(LOW_PIXEL_RATIO);
    }
    fpsWindow.startedAt = now;
    fpsWindow.frames = 0;
  }

  private placeLabels() {
    const { clientWidth: width, clientHeight: height } = this.container;
    const point = new Vector3();
    const boxes: { x: number; y: number; width: number; height: number }[] = [];

    for (const { character, label, labelSize } of this.players.values()) {
      const { labelHeight } = character;
      label.style.visibility = labelHeight === null ? "hidden" : "visible";
      if (labelHeight === null) continue;

      point.copy(character.group.position);
      point.y += labelHeight;
      point.project(this.camera);
      const box = {
        x: ((point.x + 1) / 2) * width,
        y: ((1 - point.y) / 2) * height,
        ...labelSize,
      };
      // 이름이 겹치면 한 줄 위로 올린다
      const findOverlap = () =>
        boxes.find(
          other =>
            Math.abs(other.x - box.x) < (other.width + box.width) / 2 &&
            Math.abs(other.y - box.y) < box.height,
        );
      for (let i = 0; i < boxes.length; i++) {
        const overlap = findOverlap();
        if (!overlap) break;
        box.y = overlap.y - box.height - LABEL_GAP;
      }
      boxes.push(box);

      label.style.transform = `translate(${box.x}px, ${box.y}px) translate(-50%, -100%)`;
      label.style.opacity = character.isAlive ? "1" : "0.6";
    }
  }
}
