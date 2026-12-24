import { MAX_CAPACITY } from "@/constants/room";
import { cn } from "@/lib/utils";

const IMAGES = import.meta.glob<string>("/src/assets/rooms/*.webp", {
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
      src={IMAGES[`/src/assets/rooms/${count}.webp`]}
      alt=""
      width={560}
      height={420}
      draggable={false}
      // 그림 둘레의 빈 여백만큼 칸보다 크게 그린다
      className={cn(
        "wide:w-[max(11rem,36vh)] -my-1.5 h-auto w-[122%] max-w-72 shrink-0",
        className,
      )}
    />
  );
}
