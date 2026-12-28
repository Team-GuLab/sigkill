import type { Look } from "@/game3d/look";
import { cn } from "@/lib/utils";

const IMAGES = import.meta.glob<string>("/src/assets/slimes/*.webp", {
  eager: true,
  import: "default",
});

interface SlimeFaceProps {
  look: Look;
  isDead?: boolean;
  className?: string;
}

/** 3D 캐릭터를 미리 그려둔 그림. 같은 각도로 그린 몸 위에 장신구를 겹친다 */
export default function SlimeFace({
  look: { color, accessory },
  isDead = false,
  className,
}: SlimeFaceProps) {
  const layers = [`${color}-${isDead ? "dead" : "open"}`];
  if (accessory !== "NONE") layers.push(accessory);

  return (
    <span className={cn("relative block size-14 shrink-0", className)}>
      {layers.map(name => (
        <img
          key={name}
          src={IMAGES[`/src/assets/slimes/${name}.webp`]}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full"
        />
      ))}
    </span>
  );
}
