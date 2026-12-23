import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { GameScene } from "@/game3d/game-scene";
import { playSound } from "@/lib/sound";

interface ArenaContextValue {
  /** 아직 불러오는 중이거나 쓸 수 없으면 null */
  scene: GameScene | null;
  /** WebGL을 쓸 수 없어 2D 화면으로 대신해야 하는지 여부 */
  isUnavailable: boolean;
}

const ArenaContext = createContext<ArenaContextValue>({
  scene: null,
  isUnavailable: false,
});

/**
 * 대기방과 게임이 함께 쓰는 3D 경기장
 * - 화면을 옮겨도 캐릭터가 그 자리에서 이어지도록 두 화면의 바깥에서 한 번만 만든다
 * - 무엇을 그릴지는 각 화면이 scene.sync()로 알려준다
 */
export function ArenaProvider({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<GameScene | null>(null);
  const [isUnavailable, setIsUnavailable] = useState(false);

  useEffect(() => {
    let isUnmounted = false;
    let created: GameScene | undefined;

    // three.js는 방에 들어온 뒤에만 필요하므로 별도 청크로 지연 로딩
    import("@/game3d/game-scene")
      .then(({ GameScene }) => {
        if (isUnmounted || !containerRef.current) return;
        created = new GameScene(containerRef.current, { onSound: playSound });
        setScene(created);
      })
      .catch(error => {
        console.error("3D 경기장을 불러오지 못해 2D로 표시합니다.", error);
        if (!isUnmounted) setIsUnavailable(true);
      });

    return () => {
      isUnmounted = true;
      created?.dispose();
    };
  }, []);

  return (
    <ArenaContext value={{ scene, isUnavailable }}>
      {/* 같은 내용을 각 화면이 글자로도 담고 있어 스크린리더에는 숨긴다 */}
      <div
        ref={containerRef}
        aria-hidden="true"
        className="absolute inset-0 -z-10"
      />
      {children}
    </ArenaContext>
  );
}

export const useArena = () => useContext(ArenaContext);
