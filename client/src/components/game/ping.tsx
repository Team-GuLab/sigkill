import { usePing } from "@/hooks/game/use-ping";
import { cn } from "@/lib/utils";

const getColorClassName = (ping: number | null) => {
  if (ping === null || ping >= 300) return "text-red-500";
  return ping >= 120 ? "text-amber-600" : "text-slate-500";
};

export default function Ping() {
  const ping = usePing();
  if (ping === undefined) return null;

  return (
    <span
      className={cn(
        "text-xs font-normal tabular-nums",
        getColorClassName(ping),
      )}
    >
      {ping === null ? "연결 불안정" : `${ping}ms`}
    </span>
  );
}
