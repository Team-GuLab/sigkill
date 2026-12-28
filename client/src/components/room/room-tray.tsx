import { MAX_CAPACITY } from "@/constants/room";
import { cn } from "@/lib/utils";

const IMAGES = import.meta.glob<string>("/src/assets/rooms/*.avif", {
  eager: true,
  import: "default",
});

interface RoomTrayProps {
  playerCount: number;
  className?: string;
}

/** 참가자 수만큼 캐릭터가 서 있는 작은 경기장 그림 */
export default function RoomTray({ playerCount, className }: RoomTrayProps) {
  const count = Math.min(playerCount, MAX_CAPACITY);

  return (
    <img
      src={IMAGES[`/src/assets/rooms/${count}.avif`]}
      alt=""
      width={560}
      height={420}
      draggable={false}
      // 그림 둘레의 빈 여백만큼 칸보다 크게 그리되, 방 여섯 개가 스크롤 없이 들어가게 줄인다
      className={cn(
        "wide:w-[max(5.5rem,66cqh-7.5rem)] -my-1.5 h-auto w-[min(122%,max(4.5rem,44cqh-6.75rem))] max-w-72 shrink-0",
        className,
      )}
    />
  );
}
