import { useEffect } from "react";
import type { MusicName } from "@/lib/music";
import { playMusic } from "@/lib/sound";

/** 이 화면에 있는 동안 들려줄 배경음악. null이면 조용하다 */
export const useMusic = (name: MusicName | null) => {
  useEffect(() => playMusic(name), [name]);
};
