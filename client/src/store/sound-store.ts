import { create } from "zustand";
import {
  combine,
  devtools,
  persist,
  subscribeWithSelector,
} from "zustand/middleware";

const initialState = { isMuted: false };

export const useSoundStore = create(
  devtools(
    persist(
      subscribeWithSelector(
        combine(initialState, set => ({
          toggleMuted: () => set(state => ({ isMuted: !state.isMuted })),
        })),
      ),
      { name: "sound-storage" },
    ),
    { name: "SoundStore" },
  ),
);

export const useIsMuted = () => useSoundStore(state => state.isMuted);
export const useToggleMuted = () => useSoundStore(state => state.toggleMuted);
