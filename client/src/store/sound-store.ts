import { create } from "zustand";
import {
  combine,
  devtools,
  persist,
  subscribeWithSelector,
} from "zustand/middleware";

/** 음량은 0~1 */
const initialState = { musicVolume: 0.5, effectVolume: 1 };

export const useSoundStore = create(
  devtools(
    persist(
      subscribeWithSelector(
        combine(initialState, set => ({
          setMusicVolume: (musicVolume: number) => set({ musicVolume }),
          setEffectVolume: (effectVolume: number) => set({ effectVolume }),
        })),
      ),
      {
        name: "sound-storage",
        version: 1,
        // 음소거만 있던 때에 소리를 꺼 둔 사람에게 갑자기 소리가 나지 않게 한다
        migrate: old =>
          (old as { isMuted?: boolean }).isMuted
            ? { musicVolume: 0, effectVolume: 0 }
            : initialState,
      },
    ),
    { name: "SoundStore" },
  ),
);

export const useMusicVolume = () => useSoundStore(state => state.musicVolume);
export const useEffectVolume = () => useSoundStore(state => state.effectVolume);
export const useSetMusicVolume = () =>
  useSoundStore(state => state.setMusicVolume);
export const useSetEffectVolume = () =>
  useSoundStore(state => state.setEffectVolume);
