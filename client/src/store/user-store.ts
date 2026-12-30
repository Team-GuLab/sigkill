import { create } from "zustand";
import {
  combine,
  devtools,
  persist,
  subscribeWithSelector,
} from "zustand/middleware";
import type { User } from "@/api/user/types";

const initialState = {
  user: null as User | null,
};

export const useUserStore = create(
  devtools(
    persist(
      subscribeWithSelector(
        combine(initialState, set => ({
          setUser: (user: User) => set({ user }),
        })),
      ),
      {
        name: "user-storage",
        // User의 모양이 바뀌면 올린다. 예전 정보는 버리고 다시 로그인한다
        version: 1,
      },
    ),
    {
      name: "UserStore",
    },
  ),
);

export const useUser = () => useUserStore(state => state.user);
export const useSetUser = () => useUserStore(state => state.setUser);
