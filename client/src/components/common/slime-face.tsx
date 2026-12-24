import { SLIMES } from "@/game3d/palette";
import { cn } from "@/lib/utils";

const IMAGES = import.meta.glob<string>("/src/assets/slimes/*.webp", {
  eager: true,
  import: "default",
});

interface SlimeFaceProps {
  /** 색과 장신구를 정하는 번호. 3D 캐릭터와 같은 번호면 같은 모습이다 */
  look: number;
  isDead?: boolean;
  className?: string;
}

/** 3D 캐릭터를 미리 그려둔 그림 */
export default function SlimeFace({
  look,
  isDead = false,
  className,
}: SlimeFaceProps) {
  const name = `${look % SLIMES.length}-${isDead ? "dead" : "open"}`;

  return (
    <img
      src={IMAGES[`/src/assets/slimes/${name}.webp`]}
      alt=""
      draggable={false}
      className={cn("size-14 shrink-0", className)}
    />
  );
}
