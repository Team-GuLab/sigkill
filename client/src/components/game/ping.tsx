import { usePing } from "@/hooks/game/use-ping";

const SLOW_PING = 300;

/** 평소에는 숨기고 연결이 느리거나 끊겼을 때만 알린다 */
export default function Ping() {
  const ping = usePing();
  if (ping === undefined || (ping !== null && ping < SLOW_PING)) return null;

  return <span className="text-destructive text-sm">연결 불안정</span>;
}
