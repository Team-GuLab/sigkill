import {
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { Character } from "./character";
import { createBlockGeometry, Keycap, type KeyTone } from "./keycap";
import {
  ARENA_DEPTH,
  ARENA_WIDTH,
  findZoneAt,
  getCenterSlot,
  getGhostSlot,
  getRandomSpot,
  getZoneCenter,
  getZoneSlot,
  isCrowded,
  KEY_HEIGHT,
  START_DEPTH,
} from "./layout";
import { createHammer, createSpikes, STRIKE_DELAY, type Trap } from "./traps";
import type { ArenaActor, ArenaState } from "./types";

/** 정답 공개 후 함정이 등장하기까지의 시간(초). 이동 중인 캐릭터가 도착할 여유 */
const TRAP_DELAY = 0.45;
/** 치켜든 망치가 잘리지 않도록 캔버스를 위쪽 UI 뒤까지 넓히는 높이(px) */
const TOP_BLEED = 140;
const BASE_WIDTH = ARENA_WIDTH + 0.7;
const BASE_DEPTH = ARENA_DEPTH + 0.7;
const PRESS_DEPTH = 0.22;
const SELECTED_DEPTH = 0.1;
const FRAME_INTERVAL = 1000 / 60;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

// 화면 안에 항상 들어와야 하는 지점 (경기장 모서리 + 뒤편 유령 머리)
const FIT_POINTS = [-1, 1].flatMap(side => [
  new Vector3((side * BASE_WIDTH) / 2, -KEY_HEIGHT, BASE_DEPTH / 2),
  new Vector3((side * BASE_WIDTH) / 2, 0, -BASE_DEPTH / 2),
  new Vector3(side * 3, 2.1, -ARENA_DEPTH / 2 - 0.6),
]);

const LABEL_CLASS =
  "absolute top-0 left-0 max-w-14 rounded bg-white/75 px-1 text-center text-[10px] leading-tight font-medium break-keep text-slate-700 sm:max-w-18 sm:text-xs";

interface Player {
  character: Character;
  label: HTMLSpanElement;
}

/**
 * 3D 경기장
 * - sync()로 받은 상태와 화면의 차이를 애니메이션으로 채운다
 * - React·스토어·서버 통신을 모르는 순수 렌더링 계층
 */
export class GameScene {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 1, 100);
  private readonly cameraHome = new Vector3();
  private readonly resizeObserver: ResizeObserver;
  private readonly shouldReduceMotion = matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  private readonly keycaps = new Map<number, Keycap>();
  private readonly players = new Map<number, Player>();
  private traps: Trap[] = [];
  private schedule: { at: number; run: () => void }[] = [];

  private state: ArenaState | null = null;
  private pressedZone: number | undefined;
  private selectedZone: number | null = null;
  private time = 0;
  private lastFrameAt = 0;
  private shake = 0;

  /** @throws WebGL을 사용할 수 없는 환경이면 예외가 발생한다 */
  constructor(container: HTMLElement, onZoneClick: (zone: number) => void) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const canvas = this.renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = `position: absolute; top: ${-TOP_BLEED}px; left: 0; touch-action: manipulation; -webkit-tap-highlight-color: transparent`;
    canvas.addEventListener("click", event => {
      const zone = this.pickZone(event);
      if (zone !== undefined) onZoneClick(zone);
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

    this.buildStage();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(this.render);
  }

  sync(state: ArenaState) {
    const previous = this.state;
    this.state = state;

    // 탭이 백그라운드였다면 이전 단계의 연출이 남아 있을 수 있어 먼저 끝낸다
    if (previous && previous.stage !== state.stage) {
      this.flushSchedule();
      this.traps.forEach(({ group }) => this.scene.remove(group));
      this.traps = [];
    }

    this.syncKeycaps(state);
    this.syncPlayers(state);

    if (state.stage === previous?.stage) return;
    if (state.stage === "RESULT") this.playResult(state);
    if (state.stage === "FINISHED") this.playFinish(state);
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
    this.renderer.dispose();
    this.container.replaceChildren();
  }

  private buildStage() {
    const sun = new DirectionalLight("#ffffff", 2.2);
    sun.position.set(-5, 11, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, {
      left: -7.5,
      right: 7.5,
      top: 7.5,
      bottom: -7.5,
      near: 1,
      far: 28,
    });

    const base = new Mesh(
      createBlockGeometry(BASE_WIDTH, BASE_DEPTH, KEY_HEIGHT, 0.6),
      new MeshLambertMaterial({ color: "#64748b" }),
    );
    base.position.y = -KEY_HEIGHT + 0.2;

    const startLine = new Mesh(
      createBlockGeometry(ARENA_WIDTH, START_DEPTH, KEY_HEIGHT),
      new MeshLambertMaterial({ color: "#f8fafc" }),
    );
    base.receiveShadow = true;
    startLine.receiveShadow = true;

    this.scene.add(
      new HemisphereLight("#ffffff", "#93c5fd", 1.9),
      sun,
      base,
      startLine,
    );

    for (const zone of [1, 2, 3, 4]) {
      const keycap = new Keycap(zone);
      const { x, z } = getZoneCenter(zone);
      keycap.group.position.set(x, 0, z);
      keycap.draw("", "NEUTRAL");
      this.keycaps.set(zone, keycap);
      this.scene.add(keycap.group);
    }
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

  private syncPlayers(state: ArenaState) {
    const { actors, stage } = state;

    for (const [userId, { character, label }] of this.players) {
      if (actors.some(actor => actor.userId === userId)) continue;
      this.scene.remove(character.group);
      label.remove();
      this.players.delete(userId);
    }

    actors.forEach((actor, index) => {
      const { character, label } =
        this.players.get(actor.userId) ??
        this.addPlayer(actor, index, actors.length);

      // 구역 위에 서 있어도 아직 고르지 않은 상태임을 알 수 있게 표시
      const isThinking =
        stage === "ANSWERING" && actor.isAlive && !actor.choiceNumber;
      label.textContent = isThinking ? `${actor.nickname} 💭` : actor.nickname;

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

  private addPlayer(actor: ArenaActor, index: number, count: number) {
    const character = new Character(
      index,
      actor.isMe,
      getRandomSpot(this.getDestinations()),
      getGhostSlot(index, count),
    );

    const label = document.createElement("span");
    label.className = LABEL_CLASS;
    if (actor.isMe) label.classList.add("ring-2", "ring-primary", "font-bold");
    this.container.append(label);

    const player = { character, label };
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
    let slot = 0;
    while (slot < 5 && isCrowded(getZoneSlot(zone, slot), others, 0.9)) slot++;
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
    const isHammer = trap === "HAMMER";

    this.after(TRAP_DELAY, () => {
      for (const zone of wrongZones) {
        const center = getZoneCenter(zone);
        this.addTrap(isHammer ? createHammer(center) : createSpikes(center));
      }
      // 오답 구역 밖에 서 있는 탈락자(미제출)는 한 명씩 따로 처리한다
      for (const { destination } of victims) {
        if (findZoneAt(destination, wrongZones) !== undefined) continue;
        this.addTrap(
          isHammer
            ? createHammer(destination, 0.45)
            : createSpikes(destination, 3, 3),
        );
      }
    });

    this.after(TRAP_DELAY + STRIKE_DELAY, () => {
      this.shake = 1;
      victims.forEach(victim => victim.die(trap));
      for (const { character } of this.players.values()) {
        if (character.isAlive) character.cheerUntil = this.time + 2.5;
      }
    });
  }

  private playFinish({ actors }: ArenaState) {
    const survivors = actors
      .map(actor => this.players.get(actor.userId)?.character)
      .filter(character => character?.isAlive);

    survivors.forEach((character, index) => {
      if (!character) return;
      character.zone = null;
      character.moveTo(getCenterSlot(index, survivors.length));
      character.cheerUntil = Infinity;
    });
  }

  private addTrap(trap: Trap) {
    trap.update(0);
    this.traps.push(trap);
    this.scene.add(trap.group);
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

  /** 경기장 전체가 들어오는 가장 가까운 거리에 카메라를 둔다 */
  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.renderer.setSize(width, height + TOP_BLEED);

    const { camera } = this;
    camera.clearViewOffset();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    // 세로로 긴 화면일수록 위에서 내려다봐 공간을 채운다
    const pitch = MathUtils.degToRad(camera.aspect < 1.2 ? 66 : 46);
    for (let distance = 10; distance < 60; distance += 0.25) {
      this.cameraHome.set(
        0,
        Math.sin(pitch) * distance,
        Math.cos(pitch) * distance,
      );
      camera.position.copy(this.cameraHome);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();

      const points = FIT_POINTS.map(point => point.clone().project(camera));
      const top = Math.max(...points.map(({ y }) => y));
      const bottom = Math.min(...points.map(({ y }) => y));
      const right = Math.max(...points.map(({ x }) => x));
      if (right > 0.97 || top - bottom > 1.94) continue;

      // 남는 공간은 결과 알림이 뜨는 위쪽에 더 많이 둔다
      const spare = 1.94 - (top - bottom);
      const offsetY = ((spare * 0.3 - 0.97 - bottom) / 2) * height;
      camera.setViewOffset(
        width,
        height,
        0,
        offsetY - TOP_BLEED,
        width,
        height + TOP_BLEED,
      );
      break;
    }
  }

  private readonly render = (now: number) => {
    // 120Hz 이상 화면에서도 60fps까지만 그린다
    if (now - this.lastFrameAt < FRAME_INTERVAL - 2) return;
    const delta = Math.min(0.1, (now - this.lastFrameAt) / 1000);
    this.lastFrameAt = now;
    this.time += delta;

    this.flushSchedule(this.time);
    this.traps = this.traps.filter(trap => {
      const isDone = trap.update(delta);
      if (isDone) this.scene.remove(trap.group);
      return !isDone;
    });
    for (const [zone, keycap] of this.keycaps) {
      if (zone === this.pressedZone) keycap.press = PRESS_DEPTH;
      else keycap.press = zone === this.selectedZone ? SELECTED_DEPTH : 0;
      keycap.update(delta);
    }
    for (const { character } of this.players.values()) {
      character.update(delta, this.time);
      // 키캡이 눌리면 위에 선 캐릭터도 함께 내려간다
      const { position } = character.group;
      const zone = findZoneAt(position, [...this.keycaps.keys()]);
      const keycap = zone && this.keycaps.get(zone);
      position.y = character.isAlive && keycap ? keycap.group.position.y : 0;
    }

    this.shake = Math.max(0, this.shake - delta * 2.5);
    this.camera.position.copy(this.cameraHome);
    if (this.shake > 0 && !this.shouldReduceMotion) {
      const amount = this.shake ** 2 * 0.25;
      this.camera.position.x += Math.sin(this.time * 70) * amount;
      this.camera.position.y += Math.cos(this.time * 90) * amount;
    }

    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  };

  private placeLabels() {
    const { clientWidth: width, clientHeight: height } = this.container;
    const point = new Vector3();
    for (const { character, label } of this.players.values()) {
      point.copy(character.group.position);
      point.y += character.labelHeight;
      point.project(this.camera);
      const x = ((point.x + 1) / 2) * width;
      const y = ((1 - point.y) / 2) * (height + TOP_BLEED) - TOP_BLEED;
      label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      label.style.opacity = character.isAlive ? "1" : "0.6";
    }
  }
}
