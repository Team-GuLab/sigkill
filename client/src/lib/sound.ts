import type { SceneSound } from "@/game3d/types";
import { useSoundStore } from "@/store/sound-store";

export type SoundName = SceneSound | "SELECT";

interface Voice {
  /** noise는 바람·타격·금속처럼 음정이 없는 소리 */
  wave: OscillatorType | "noise";
  /** 길이를 똑같이 나눠 차례로 지나가는 주파수(Hz). noise는 들려줄 대역 */
  pitch: number[];
  /** 길이(초) */
  length: number;
  volume: number;
  /** 시작 시각(초) */
  at?: number;
  /** 치는 소리처럼 바로 줄어들지 않고 끝까지 이어지는 소리 */
  isSustained?: boolean;
}

const note = (pitch: number, at: number, length = 0.35): Voice => ({
  wave: "triangle",
  pitch: [pitch],
  length,
  volume: 0.32,
  at,
});

const thud = (volume = 0.9): Voice[] => [
  { wave: "sine", pitch: [170, 45], length: 0.32, volume },
  { wave: "noise", pitch: [500, 150], length: 0.16, volume: volume * 0.8 },
];

/** 함정 소리의 0초는 타격 순간이다 (game3d/traps의 연출 시각과 맞춘다) */
const SOUNDS: Record<SoundName, Voice[]> = {
  // 키보드 누르는 소리
  SELECT: [
    { wave: "noise", pitch: [3200], length: 0.03, volume: 0.5 },
    { wave: "square", pitch: [210, 120], length: 0.06, volume: 0.16 },
  ],
  MOVE: [{ wave: "sine", pitch: [300, 640], length: 0.14, volume: 0.45 }],
  TICK: [{ wave: "sine", pitch: [980], length: 0.09, volume: 0.32 }],

  // 뿅
  HAMMER: [
    ...thud(),
    { wave: "square", pitch: [620, 1500, 760], length: 0.2, volume: 0.16 },
  ],
  // 챙
  SPIKE: [
    { wave: "noise", pitch: [2500, 7500], length: 0.2, volume: 0.7 },
    { wave: "triangle", pitch: [2350], length: 0.45, volume: 0.12 },
    { wave: "triangle", pitch: [3520], length: 0.35, volume: 0.08 },
  ],
  // 쿵, 야옹
  CAT: [
    ...thud(0.8),
    {
      wave: "sawtooth",
      pitch: [520, 880, 780, 430],
      length: 0.42,
      volume: 0.13,
      at: 0.16,
      isSustained: true,
    },
  ],
  // 띠용, 슈웅
  LAUNCH: [
    {
      wave: "triangle",
      pitch: [130, 420, 190, 360, 230],
      length: 0.4,
      volume: 0.5,
    },
    {
      wave: "sine",
      pitch: [420, 1900],
      length: 0.55,
      volume: 0.16,
      at: 0.05,
      isSustained: true,
    },
  ],
  // 덜컹, 0.4초 떠 있다가 추락
  DROP: [
    { wave: "noise", pitch: [900, 250], length: 0.12, volume: 0.6 },
    {
      wave: "sine",
      pitch: [1350, 190],
      length: 0.6,
      volume: 0.24,
      at: 0.4,
      isSustained: true,
    },
  ],
  // 딸깍, 휴지통에 텅
  CURSOR: [
    { wave: "noise", pitch: [3800], length: 0.025, volume: 0.7 },
    { wave: "noise", pitch: [2800], length: 0.025, volume: 0.5, at: 0.09 },
    { wave: "noise", pitch: [1800, 700], length: 0.16, volume: 0.7, at: 0.85 },
    { wave: "triangle", pitch: [330, 290], length: 0.3, volume: 0.3, at: 0.85 },
  ],

  CORRECT: [note(659, 0), note(784, 0.09), note(1047, 0.18, 0.5)],
  WRONG: [
    { wave: "triangle", pitch: [330], length: 0.25, volume: 0.32 },
    { wave: "triangle", pitch: [247, 220], length: 0.5, volume: 0.32, at: 0.2 },
  ],
  WIN: [
    note(523, 0),
    note(659, 0.13),
    note(784, 0.26),
    note(1047, 0.4, 0.9),
    note(1319, 0.4, 0.9),
    note(1568, 0.62, 1.1),
  ],
};

const ATTACK = 0.005;
const SILENCE = 0.001;

const createNoise = (context: BaseAudioContext) => {
  const buffer = context.createBuffer(
    1,
    context.sampleRate,
    context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
};

/** 소리 하나를 지금부터 울리도록 예약한다 */
export const scheduleSound = (
  context: BaseAudioContext,
  output: AudioNode,
  noise: AudioBuffer,
  name: SoundName,
  volume: number,
) => {
  for (const voice of SOUNDS[name]) {
    const startsAt = context.currentTime + (voice.at ?? 0);
    const endsAt = startsAt + voice.length;

    const envelope = context.createGain();
    const { gain } = envelope;
    gain.setValueAtTime(SILENCE, startsAt);
    gain.linearRampToValueAtTime(voice.volume * volume, startsAt + ATTACK);
    if (voice.isSustained) gain.linearRampToValueAtTime(SILENCE, endsAt);
    else gain.exponentialRampToValueAtTime(SILENCE, endsAt);
    envelope.connect(output);

    let source: AudioScheduledSourceNode;
    let frequency: AudioParam;
    if (voice.wave === "noise") {
      const filter = context.createBiquadFilter();
      filter.type = "bandpass";
      filter.connect(envelope);
      source = new AudioBufferSourceNode(context, { buffer: noise });
      source.connect(filter);
      frequency = filter.frequency;
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = voice.wave;
      oscillator.connect(envelope);
      source = oscillator;
      frequency = oscillator.frequency;
    }

    const [first, ...rest] = voice.pitch;
    frequency.setValueAtTime(first, startsAt);
    rest.forEach((pitch, i) => {
      const at = startsAt + (voice.length * (i + 1)) / rest.length;
      frequency.exponentialRampToValueAtTime(pitch, at);
    });
    source.start(startsAt);
    source.stop(endsAt);
  }
};

let audio:
  | { context: AudioContext; output: AudioNode; noise: AudioBuffer }
  | undefined;

/**
 * 소리를 낼 수 있게 준비한다
 * - 브라우저는 사용자가 누른 순간에만 소리를 허용하므로 클릭 처리 안에서 불러야 한다
 */
export const enableSound = () => {
  if (!window.AudioContext) return;
  if (!audio) {
    const context = new AudioContext();
    // 함정이 한꺼번에 떨어져도 소리가 찢어지지 않게 한다
    const output = context.createDynamicsCompressor();
    output.connect(context.destination);
    audio = { context, output, noise: createNoise(context) };
  }
  if (audio.context.state !== "running") void audio.context.resume();
};

export const playSound = (name: SoundName, volume = 1) => {
  // 멈춘 동안 예약하면 다시 켜지는 순간 한꺼번에 울리므로 버린다
  if (audio?.context.state !== "running") return;
  if (useSoundStore.getState().isMuted) return;
  scheduleSound(audio.context, audio.output, audio.noise, name, volume);
};
