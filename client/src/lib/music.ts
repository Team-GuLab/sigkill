import type { Voice } from "@/lib/sound";

export type MusicName = "LOBBY" | "GAME";

interface Music {
  /** 한 바퀴의 길이(초). 끝나면 처음부터 이어진다 */
  length: number;
  voices: Voice[];
}

const BEATS_PER_BAR = 4;

/** 피아노 건반 번호(가운데 도가 60)를 주파수로 바꾼다 */
const toPitch = (key: number) => 440 * 2 ** ((key - 69) / 12);

/** 마디마다 다른 화음 위에 같은 반주를 깔고 가락을 얹는다 */
const compose = (
  bpm: number,
  bars: { chord: [number, number, number]; melody: (number | null)[] }[],
  accompany: (chord: [number, number, number], beat: number) => Voice[],
): Music => {
  const beat = 60 / bpm;
  const voices = bars.flatMap(({ chord, melody }, bar) => {
    const startsAt = bar * BEATS_PER_BAR * beat;
    const step = (BEATS_PER_BAR * beat) / melody.length;
    const tune = melody.flatMap((key, i): Voice[] =>
      key === null
        ? []
        : [
            {
              wave: "triangle",
              pitch: [toPitch(key)],
              length: step * 1.4,
              volume: 0.16,
              at: i * step,
            },
          ],
    );
    return [...tune, ...accompany(chord, beat)].map(voice => ({
      ...voice,
      at: startsAt + (voice.at ?? 0),
    }));
  });
  return { length: bars.length * BEATS_PER_BAR * beat, voices };
};

const C = [48, 52, 55] satisfies [number, number, number];
const AM = [45, 48, 52] satisfies [number, number, number];
const F = [41, 45, 48] satisfies [number, number, number];
const G = [43, 47, 50] satisfies [number, number, number];
const EM = [40, 43, 47] satisfies [number, number, number];

export const MUSIC: Record<MusicName, Music> = {
  // 느긋하게 통통 튀는 반주
  LOBBY: compose(
    100,
    [
      { chord: C, melody: [76, null, 79, 76, null, 74, 72, null] },
      { chord: AM, melody: [69, null, 72, 76, null, 74, 72, null] },
      { chord: F, melody: [69, null, 72, 77, null, 76, 72, null] },
      { chord: G, melody: [74, null, 71, 74, null, null, null, null] },
      { chord: C, melody: [76, null, 79, 84, null, 81, 79, null] },
      { chord: AM, melody: [76, null, 72, 76, null, 74, 72, null] },
      { chord: F, melody: [69, null, 72, 69, null, 72, 74, null] },
      { chord: G, melody: [74, null, 76, 74, null, null, null, null] },
    ],
    (chord, beat) => [
      ...[0, 2].map((at): Voice => ({
        wave: "sine",
        pitch: [toPitch(chord[0])],
        length: beat * 1.5,
        volume: 0.3,
        at: at * beat,
      })),
      ...[1, 3].flatMap(at =>
        chord.map((key): Voice => ({
          wave: "sine",
          pitch: [toPitch(key + 12)],
          length: beat * 0.6,
          volume: 0.08,
          at: at * beat,
        })),
      ),
    ],
  ),
  // 빠른 박자로 재촉하는 단조
  GAME: compose(
    132,
    [
      { chord: AM, melody: [69, null, 72, null, 76, null, 72, null] },
      { chord: F, melody: [69, null, 72, null, 77, null, 72, null] },
      { chord: G, melody: [71, null, 74, null, 79, null, 74, null] },
      { chord: EM, melody: [71, null, 67, null, 71, null, 76, null] },
      { chord: AM, melody: [81, null, 76, null, 72, null, 76, null] },
      { chord: F, melody: [77, null, 72, null, 69, null, 72, null] },
      { chord: G, melody: [74, null, 71, null, 67, null, 71, null] },
      { chord: EM, melody: [76, null, 71, null, 67, null, null, null] },
    ],
    (chord, beat) =>
      [0, 1, 2, 3].flatMap((at): Voice[] => [
        {
          wave: "sine",
          pitch: [130, 48],
          length: 0.14,
          volume: 0.4,
          at: at * beat,
        },
        {
          wave: "noise",
          pitch: [7000],
          length: 0.04,
          volume: 0.12,
          at: (at + 0.5) * beat,
        },
        ...[0, 0.5].map((half): Voice => ({
          wave: "triangle",
          pitch: [toPitch(chord[0])],
          length: beat * 0.45,
          volume: 0.26,
          at: (at + half) * beat,
        })),
      ]),
  ),
};
