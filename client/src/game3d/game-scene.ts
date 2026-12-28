import {
  Group,
  MathUtils,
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
import { Character, FALL_TIME } from "./character";
import { Effects } from "./effects";
import { Keycap, type KeyTone } from "./keycap";
import {
  ARENA_DEPTH,
  findZoneAt,
  getRandomSpot,
  getZoneCenter,
  getZoneSlot,
  isCrowded,
  SLOT_COUNT,
  type Point,
} from "./layout";
import { DROP_DELAYS, Podium, PODIUM_FIT_POINTS } from "./podium";
import { disposeMeshes } from "./shapes";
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
  type ArenaWinner,
  type SceneSound,
  TRAP_TYPES,
} from "./types";

/** 정답 공개 후 함정이 등장하기까지의 시간(초). 이동 중인 캐릭터가 도착할 여유 */
const TRAP_DELAY = 0.45;
/** 구역마다 함정이 차례로 떨어지는 간격(초) */
const TRAP_STAGGER = 0.12;
/** 타격 순간 화면을 멈춰 무게감을 주는 시간(초) */
const HIT_STOP = 0.1;
/** 남은 시간을 초마다 소리로 알리기 시작하는 시점(초) */
const TICK_FROM = 3;
/** 주인공에게 다가갈 때 줄이는 거리의 비율 */
const CLOSE_UP = 0.36;
/** 내가 탈락하는 장면을 비추는 시간(초) */
const CLOSE_UP_TIME = 2;
const PRESS_DEPTH = 0.22;
const SELECTED_DEPTH = 0.1;
const FRAME_INTERVAL = 1000 / 60;
/** 오래 머무는 대기방에서는 배터리를 아끼려고 절반만 그린다 */
const LOBBY_FRAME_INTERVAL = 1000 / 30;
/** 입장할 때 한 명씩 떨어지는 간격(초) */
const DROP_STAGGER = 0.09;
/** 새 문제가 나올 때 키캡이 차례로 튀는 간격(초) */
const KEY_STAGGER = 0.06;
/** 우승자에게 색종이를 뿌리는 간격(초)과 횟수 */
const CONFETTI_INTERVAL = 0.7;
const CONFETTI_COUNT = 3;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

// 화면 안에 항상 들어와야 하는 지점 (경기장 모서리 + 뒤편에 선 캐릭터의 이름표)
const FIT_POINTS = [-1, 1].flatMap(side => [
  new Vector3((side * CASE_WIDTH) / 2, DESK_Y, CASE_DEPTH / 2),
  new Vector3((side * CASE_WIDTH) / 2, 0, -CASE_DEPTH / 2),
  new Vector3(side * 3, 2.9, -ARENA_DEPTH / 2),
]);

const MAX_PIXEL_RATIO = 2;
const LOW_PIXEL_RATIO = 1.25;
const SLOW_FPS = 40;
const FPS_WINDOW = 2000;

const LABEL_GAP = 4;
/** 발과 그 아래 이름표 사이의 거리(px) */
const FEET_GAP = 10;
/** 이름표가 화면 옆으로 잘리지 않게 두는 여백(px) */
const LABEL_MARGIN = 10;
// 가로로 눕힌 휴대폰은 경기장이 작아 글자를 키우지 않는다
const LABEL_CLASS =
  "font-display shadow-label absolute top-0 left-0 flex max-w-34 not-data-mine:max-w-23 items-center gap-1 rounded-full px-2 py-0.5 text-xs data-mine:text-sm after:absolute after:top-full after:left-1/2 after:h-(--tail) after:w-0.5 after:bg-inherit [@media(min-width:40rem)_and_(min-height:37rem)]:max-w-52! [@media(min-width:40rem)_and_(min-height:37rem)]:text-sm";
/** 내 이름표는 파란 바탕이라 아이콘도 글자처럼 희게 둔다 */
const createLabelIcon = (path: string, color: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 shrink-0 ${color} in-data-mine:text-white"><path d="${path}"/></svg>`;
const HOST_ICON = createLabelIcon(
  "M3 7l4.5 5L12 5l4.5 7L21 7l-2 11H5z",
  "text-[#b98420]",
);
const READY_ICON = createLabelIcon("M20 6L9 17l-5-5", "text-success");
/** 시상대 아래에 이름과 점수를 적을 높이(px) */
const PODIUM_LABEL_HEIGHT = 68;

interface Player {
  character: Character;
  isReady: boolean;
  label: HTMLSpanElement;
  /** 바뀌었을 때만 다시 그리도록 기억해 둔 이름표 내용 */
  labelHtml: string;
  /** 매 프레임 레이아웃을 다시 계산하지 않도록 기억해 둔 크기 */
  labelSize: { width: number; height: number };
}

/** 카메라 거리와, 경기장을 자리에 맞추려고 화면을 미는 거리(px) */
interface View {
  distance: number;
  offsetX: number;
  offsetY: number;
}

/** 화면에서 경기장이 들어갈 자리(px) */
type Frame = Pick<DOMRect, "top" | "left" | "width" | "height">;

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
  /** 없으면 화면 전체 */
  private frame: Frame | null = null;
  /** 자리에 딱 맞는 시점. view가 이 값으로 부드럽게 따라간다 */
  private fit: View = { distance: 20, offsetX: 0, offsetY: 0 };
  private view: View = { distance: 20, offsetX: 0, offsetY: 0 };
  private onZoneClick: ((zone: number) => void) | null = null;
  private readonly resizeObserver: ResizeObserver;
  private readonly shouldReduceMotion = matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  private readonly keycaps = new Map<number, Keycap>();
  private readonly players = new Map<number, Player>();
  private readonly effects = new Effects();
  private readonly trapStage: TrapStage = {
    effects: this.effects,
    camera: this.camera,
  };
  private readonly board = new Board();
  /** 시상대를 보여주는 동안 숨기는 키캡과 캐릭터 */
  private readonly arena = new Group();
  private podium: { model: Podium; labels: HTMLElement[] } | null = null;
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
  /** 카메라가 다가가 비추는 캐릭터의 자리와 다가간 정도(0~1) */
  private closeUp = { target: null as Point | null, x: 0, z: 0, amount: 0 };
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

    this.scene.add(this.board.group, this.arena, this.effects.group);
    for (const zone of [1, 2, 3, 4]) {
      const keycap = new Keycap(zone, getZoneCenter(zone));
      this.keycaps.set(zone, keycap);
      this.arena.add(keycap.group);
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
  setFrame(frame: Frame) {
    this.frame = frame;
    this.fitCamera();
    if (!this.state || this.shouldReduceMotion) this.applyView(this.fit);
  }

  /** @param quizStartedAt - 문제를 받은 시각(Date.now 기준) */
  sync(state: ArenaState, quizStartedAt = 0) {
    const previous = this.state;
    this.state = state;
    this.quizStartedAt = quizStartedAt;

    // 탭이 백그라운드였거나 화면을 빨리 넘기면 이전 단계의 연출이 남아 있을 수 있어 버린다
    if (previous && previous.stage !== state.stage) {
      this.schedule = [];
      this.closeUp.target = null;
      this.traps.forEach(({ group }) => this.scene.remove(group));
      this.traps = [];
      this.keycaps.forEach(({ offset }) => offset.set(0, 0));
      this.players.forEach(({ character }) => {
        character.isScared = false;
      });
      if (state.stage === "LOBBY") this.returnToLobby();
      if (this.podium) this.hidePodium();
    }
    if (!previous) this.renderer.domElement.style.opacity = "1";

    if (state.stage === "PODIUM") {
      if (!this.podium) this.showPodium(state.winners ?? []);
      return;
    }

    this.syncKeycaps(state);
    this.syncPlayers(state, !previous);
    if (!previous) this.warmUp();

    if (state.stage === previous?.stage) return;
    if (previous?.stage === "LOBBY") this.cheerSurvivors(1.2);
    if (state.stage === "ANSWERING") this.popKeycaps();
    if (state.stage === "RESULT") this.playResult(state);
    if (state.stage === "FINISHED") this.playFinish();
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    disposeMeshes(this.scene);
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
        this.trapStage,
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

  private showPodium(winners: ArenaWinner[]) {
    const model = new Podium(winners, this.effects, this.shouldReduceMotion);
    const labels = winners.map(({ nickname, isMe, score }) => {
      const label = document.createElement("div");
      label.className = `font-display absolute top-0 left-0 text-center leading-tight ${isMe ? "text-primary" : "text-foreground"}`;
      const name = document.createElement("p");
      name.className =
        "line-clamp-2 text-sm leading-tight break-keep wrap-anywhere sm:text-base";
      name.textContent = nickname;
      const point = document.createElement("p");
      point.className = "text-muted-foreground text-sm";
      point.textContent = `${score}점`;
      label.append(name, point);
      this.container.append(label);
      return label;
    });
    this.podium = { model, labels };
    this.scene.add(model.group);
    this.setArenaVisible(false);
    this.playPodium(winners);
  }

  /** 북소리와 함께 한 명씩 내려오고, 1등이 단에 서는 순간 터뜨린다 */
  private playPodium(winners: ArenaWinner[]) {
    const dropTimes = winners.map((_, index) =>
      this.shouldReduceMotion ? 0 : DROP_DELAYS[index] + FALL_TIME,
    );
    if (!this.shouldReduceMotion) this.onSound("DRUM_ROLL");
    dropTimes.forEach(at => this.after(at, () => this.onSound("LAND")));

    // 모두 0점인 게임에는 우승자가 없다
    if (!winners[0]?.score) return;
    this.after(dropTimes[0], () => this.onSound("REVEAL"));
    this.repeatConfetti(dropTimes[0], [{ x: 0, z: 0 }], 60);
  }

  private repeatConfetti(delay: number, spots: Point[], count: number) {
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      this.after(delay + i * CONFETTI_INTERVAL, () => {
        spots.forEach(spot =>
          this.effects.confetti(spot, Math.floor(count / spots.length)),
        );
      });
    }
  }

  private hidePodium() {
    if (!this.podium) return;
    const { model, labels } = this.podium;
    this.scene.remove(model.group);
    model.dispose();
    labels.forEach(label => label.remove());
    this.podium = null;
    this.setArenaVisible(true);
  }

  /** 경기장과 시상대는 보는 각도가 달라 화면을 새로 띄우듯 바꾼다 */
  private setArenaVisible(isVisible: boolean) {
    this.arena.visible = isVisible;
    this.board.keyboard.visible = isVisible;
    this.fitCamera();
    this.applyView(this.fit);
    if (this.shouldReduceMotion) return;
    this.container.animate([{ opacity: 0 }, { opacity: 1 }], 350);
  }

  private removePlayer(userId: number) {
    const player = this.players.get(userId);
    if (!player) return;
    this.arena.remove(player.character.group);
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

    const hasSurvivor = actors.some(({ isAlive }) => isAlive);
    const isWatching = actors.some(({ isMe, isAlive }) => isMe && !isAlive);
    actors.forEach((actor, index) => {
      const player =
        this.players.get(actor.userId) ??
        this.addPlayer(actor, isFirst ? 0.2 + index * DROP_STAGGER : 0);
      const { character, label } = player;

      const isReady = Boolean(actor.isReady);
      if (isReady && !player.isReady) character.cheerUntil = this.time + 0.6;
      player.isReady = isReady;

      const name = document.createElement("span");
      name.className = "truncate";
      name.textContent = actor.nickname;
      let html = [
        actor.isHost && HOST_ICON,
        name.outerHTML,
        isReady && READY_ICON,
      ]
        .filter(Boolean)
        .join("");
      // 문제가 나와 있는 동안에는 이름이 선지와 다른 캐릭터를 가리므로 나만 짧게 알린다
      if (stage === "ANSWERING" || stage === "RESULT")
        html = actor.isMe ? "나" : "";
      // 마지막에는 우승자만 알린다
      if (stage === "FINISHED" && !actor.isAlive) html = "";
      if (player.labelHtml !== html) {
        player.labelHtml = html;
        label.innerHTML = html;
        player.labelSize = {
          width: label.offsetWidth,
          height: label.offsetHeight,
        };
      }

      if (!actor.isAlive) {
        // 결과 단계의 탈락은 playResult가 함정 연출과 함께 처리한다
        if (stage === "RESULT") return;
        if (character.isAlive || character.isDying) character.becomeGhost();
      }
      // 갓 탈락한 유령은 결과를 보는 동안 또렷하고, 다음 문제부터 생존자의 화면에서 옅어진다
      if (stage === "FINISHED")
        character.isFaded = !actor.isAlive && hasSurvivor;
      else if (isWatching) character.isFaded = false;
      else if (stage === "ANSWERING") character.isFaded = !actor.isAlive;
      if (actor.choiceNumber !== undefined) {
        this.sendTo(character, actor.choiceNumber);
      }
    });
  }

  private addPlayer(actor: ArenaActor, dropDelay: number) {
    const zone = actor.choiceNumber ?? null;
    const getStart = () => {
      if (zone === null) return getRandomSpot(this.getDestinations());
      return actor.isMe ? getZoneSlot(zone, 0) : this.findSlot(zone);
    };
    const { look, isMe } = actor;
    const character = new Character(look, isMe, getStart(), this.effects);
    character.zone = zone;
    if (!this.shouldReduceMotion) character.dropIn(dropDelay);

    const label = document.createElement("span");
    // 이름표가 겹쳐도 내 이름은 가려지지 않게
    label.className = `${LABEL_CLASS} ${actor.isMe ? "bg-primary z-10 text-white" : "text-foreground bg-white"}`;
    label.toggleAttribute("data-mine", actor.isMe);
    this.container.append(label);

    const player: Player = {
      character,
      isReady: false,
      label,
      labelHtml: "",
      labelSize: { width: 0, height: 0 },
    };
    this.players.set(actor.userId, player);
    if (isMe && zone !== null) this.clearFront(character, zone);
    this.arena.add(character.group);
    return player;
  }

  private getDestinations(except?: Character) {
    return [...this.players.values()]
      .filter(({ character }) => character !== except)
      .map(({ character }) => character.destination);
  }

  /** 구역의 빈자리로 보낸다 */
  private sendTo(character: Character, zone: number) {
    if (character.zone === zone) return;
    character.zone = zone;
    if (!character.isFaded) this.onSound("MOVE", character.isMe ? 1 : 0.35);
    character.moveTo(
      character.isMe ? getZoneSlot(zone, 0) : this.findSlot(zone, character),
    );
    if (character.isMe) this.clearFront(character, zone);
  }

  /** 내 캐릭터가 늘 맨 앞에 서도록 그 자리에 있던 사람이 비켜 준다 */
  private clearFront(me: Character, zone: number) {
    for (const { character } of this.players.values()) {
      if (character === me || character.zone !== zone) continue;
      if (isCrowded(character.destination, [me.destination], 0.8))
        character.moveTo(this.findSlot(zone, character));
    }
  }

  private findSlot(zone: number, except?: Character) {
    const others = this.getDestinations(except);
    // 이웃한 자리 사이의 거리보다 작아야 빈자리를 찬 자리로 오해하지 않는다
    const last = SLOT_COUNT - 1;
    let slot = 0;
    while (slot < last && isCrowded(getZoneSlot(zone, slot), others, 0.8))
      slot++;
    return getZoneSlot(zone, slot);
  }

  private playResult({ actors, correctChoiceNumber, trap }: ArenaState) {
    const victims: Character[] = [];
    let myGhost: Character | undefined;
    for (const actor of actors) {
      const character = this.players.get(actor.userId)?.character;
      if (!character) continue;
      if (!character.isAlive) {
        if (actor.isMe) myGhost = character;
        continue;
      }
      if (actor.isAlive && correctChoiceNumber !== null)
        this.sendTo(character, correctChoiceNumber);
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
      // 오답 구역 밖에 서 있는 탈락자(게임 중에 나간 사람)는 한 명씩 따로 처리한다
      for (const victim of victims) {
        if (findZoneAt(victim.destination, wrongZones) !== undefined) continue;
        targets.push({ center: victim.destination, victims: [victim] });
      }

      targets.forEach((target, index) => {
        this.addTrap(
          TRAP_FACTORIES[trap](
            { ...target, isFirst: index === 0 },
            this.trapStage,
          ),
          // 한 명만 노리는 함정은 마지막 구역과 함께 떨어진다
          Math.min(index, wrongZones.length - 1) * TRAP_STAGGER,
          target.victims.length > 0 ? 1 : 0.3,
        );
      });
      victims.forEach(victim => {
        victim.isScared = true;
      });
      const me = victims.find(({ isMe }) => isMe);
      if (!me) return;
      this.closeUp.target = me.destination;
      this.after(CLOSE_UP_TIME, () => {
        this.closeUp.target = null;
      });
    });

    this.after(TRAP_DELAY + STRIKE_DELAY + 0.35, () => {
      const survivors = this.cheerSurvivors(2.5);
      if (survivors.length > 0 && correctChoiceNumber !== null) {
        this.effects.confetti(getZoneCenter(correctChoiceNumber), 35);
      }
      const isCorrect =
        survivors.some(({ isMe }) => isMe) ||
        (myGhost && myGhost.zone === correctChoiceNumber);
      this.onSound(isCorrect ? "CORRECT" : "WRONG");
    });
  }

  private playFinish() {
    const survivors = this.getSurvivors();
    if (survivors.length === 0) {
      this.playGhostParty();
      return;
    }
    this.onSound("WIN");
    if (survivors.length === 1) {
      const [winner] = survivors;
      // 유령들 사이에서 걸어 나와 혼자 선다
      if (winner.zone !== null) winner.moveTo(getZoneCenter(winner.zone));
      this.closeUp.target = winner.destination;
    }
    survivors.forEach(survivor => {
      survivor.cheerUntil = Infinity;
      survivor.wearCrown();
    });
    this.repeatConfetti(
      0,
      survivors.map(({ destination }) => destination),
      60,
    );
  }

  /** 모두 탈락하면 유령들이 가운데로 모여 들썩인다 */
  private playGhostParty() {
    this.onSound("ALL_DEAD");
    const ghosts = [...this.players.values()].map(({ character }) => character);
    ghosts.forEach((ghost, index) => {
      const angle = (index / ghosts.length) * Math.PI * 2;
      ghost.zone = null;
      ghost.cheerUntil = Infinity;
      ghost.moveTo({ x: Math.cos(angle) * 1.6, z: Math.sin(angle) * 1.1 });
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

  private flushSchedule(until: number) {
    const due = this.schedule.filter(({ at }) => at <= until);
    this.schedule = this.schedule.filter(({ at }) => at > until);
    due.forEach(({ run }) => run());
  }

  /** 포인터 아래의 누를 수 있는 구역. 옮길 수 없는 단계면 undefined */
  private pickZone(event: MouseEvent) {
    const stage = this.state?.stage;
    if (stage !== "ANSWERING" && stage !== "LOBBY") return undefined;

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
    const { camera, cameraDirection, podium } = this;
    const frame = this.frame ?? { top: 0, left: 0, width, height };
    const frameHeight = frame.height - (podium ? PODIUM_LABEL_HEIGHT : 0);
    const fitPoints = podium ? PODIUM_FIT_POINTS : FIT_POINTS;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();

    // 세로로 긴 화면일수록 위에서 내려다봐 공간을 채운다
    let pitch = MathUtils.degToRad(camera.aspect < 1.05 ? 66 : 46);
    if (podium) pitch = MathUtils.degToRad(15);
    this.tilt = (pitch - 0.45) * 0.62;
    cameraDirection.set(0, Math.sin(pitch), Math.cos(pitch));
    for (let distance = 10; distance < 80; distance += 0.25) {
      camera.position.copy(cameraDirection).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();

      const points = fitPoints.map(point => point.clone().project(camera));
      const top = ((1 - Math.max(...points.map(({ y }) => y))) / 2) * height;
      const bottom = ((1 - Math.min(...points.map(({ y }) => y))) / 2) * height;
      const right = Math.max(...points.map(({ x }) => x));
      const spare = frameHeight * 0.97 - (bottom - top);
      if (right > (0.97 * frame.width) / width || spare < 0) continue;

      // 남는 공간은 결과 알림과 유령이 있는 위쪽에 더 많이 둔다
      const target = frame.top + frameHeight * 0.985 - spare * 0.1;
      this.fit = {
        distance,
        offsetX: width / 2 - (frame.left + frame.width / 2),
        offsetY: bottom - target,
      };
      break;
    }
    this.applyView(this.view);
  }

  private applyView({ distance, offsetX, offsetY }: View) {
    const { clientWidth: width, clientHeight: height } = this.container;
    this.view = { distance, offsetX, offsetY };
    this.camera.setViewOffset(width, height, offsetX, offsetY, width, height);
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
    if (this.podium) this.podium.model.update(delta, this.time);
    else this.updateArena(delta);

    this.updateMood(delta);
    this.updateCamera(elapsed);
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  };

  private updateArena(delta: number) {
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
  }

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
      Math.abs(fit.offsetX - view.offsetX) > 0.1 ||
      Math.abs(fit.offsetY - view.offsetY) > 0.1
    ) {
      this.applyView({
        distance: MathUtils.damp(view.distance, fit.distance, 6, delta),
        offsetX: MathUtils.damp(view.offsetX, fit.offsetX, 6, delta),
        offsetY: MathUtils.damp(view.offsetY, fit.offsetY, 6, delta),
      });
    }

    const { position } = this.camera;
    position.copy(this.cameraDirection).multiplyScalar(this.view.distance);
    if (this.shouldReduceMotion) return;

    const { closeUp } = this;
    const { target } = closeUp;
    if (target) Object.assign(closeUp, { x: target.x, z: target.z });
    closeUp.amount = MathUtils.damp(closeUp.amount, target ? 1 : 0, 7, delta);
    position.multiplyScalar(
      1 - this.tension * 0.05 - closeUp.amount * CLOSE_UP,
    );
    position.x += closeUp.x * closeUp.amount;
    position.z += closeUp.z * closeUp.amount;
    const amount = this.shake ** 2 * 0.36;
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

  /** 발밑에 이름표를 두면 앞사람의 얼굴을 가리는지 여부 */
  private hasSomeoneInFront({ destination: { x, z } }: Character) {
    return this.getDestinations().some(
      other => other.z > z + 0.1 && isCrowded(other, [{ x, z }], 1.6),
    );
  }

  private placeLabels() {
    const { clientWidth: width, clientHeight: height } = this.container;
    const point = new Vector3();
    const boxes: { x: number; y: number; width: number; height: number }[] = [];

    if (this.podium) {
      const feet = this.podium.model.feet.map(foot =>
        foot.clone().project(this.camera),
      );
      // 옆 사람의 이름과 겹치지 않게 단 사이 간격보다 좁게 둔다
      const maxWidth = (Math.abs(feet[1].x - feet[0].x) / 2) * width - 8;
      this.podium.labels.forEach((label, index) => {
        const x = ((feet[index].x + 1) / 2) * width;
        const y = ((1 - feet[index].y) / 2) * height;
        label.style.maxWidth = `${maxWidth}px`;
        label.style.transform = `translate(${x}px, ${y + 8}px) translate(-50%)`;
      });
    }

    for (const { character, label, labelHtml, labelSize } of [
      ...this.players.values(),
    ].sort((a, b) => Number(b.character.isMe) - Number(a.character.isMe))) {
      const { labelOffset } = character;
      const isHidden =
        labelOffset === null || !labelHtml || this.podium !== null;
      label.style.visibility = isHidden ? "hidden" : "visible";
      if (isHidden) continue;

      point
        .copy(labelOffset)
        .multiply(character.group.scale)
        .add(character.group.position);
      point.project(this.camera);
      const headY = ((1 - point.y) / 2) * height;
      const minX = labelSize.width / 2 + LABEL_MARGIN;
      const box = {
        x: MathUtils.clamp(((point.x + 1) / 2) * width, minX, width - minX),
        y: headY,
        ...labelSize,
      };
      // 이름이 겹치면 발밑에 두고, 거기도 자리가 없으면 한 줄씩 위로 올린다
      const findOverlap = () =>
        boxes.find(
          other =>
            Math.abs(other.x - box.x) < (other.width + box.width) / 2 &&
            Math.abs(other.y - box.y) < box.height,
        );
      if (findOverlap() && !this.hasSomeoneInFront(character)) {
        point.copy(character.group.position).project(this.camera);
        box.y = ((1 - point.y) / 2) * height + box.height + FEET_GAP;
        if (findOverlap()) box.y = headY;
      }
      for (let i = 0; i < boxes.length; i++) {
        const overlap = findOverlap();
        if (!overlap) break;
        box.y = overlap.y - box.height - LABEL_GAP;
      }
      boxes.push(box);
      // 밀려 올라간 이름표는 뒤로 보내고 주인에게 줄을 이어 준다
      const tail = Math.max(0, headY - box.y);
      label.style.setProperty("--tail", `${tail}px`);
      if (!character.isMe) label.style.zIndex = tail > 0 ? "0" : "1";

      label.style.transform = `translate(${box.x}px, ${box.y}px) translate(-50%, -100%)`;
      label.style.opacity = character.isAlive ? "1" : "0.6";
    }
  }
}
