import { useEffect } from "react";
import type { MusicName } from "@/lib/music";
import { playMusic } from "@/lib/sound";

/** 이 화면에 있는 동안 들려줄 배경음악 */
export const useMusic = (name: MusicName) => {
  useEffect(() => playMusic(name), [name]);
};
