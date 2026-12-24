import { publishMessage } from "@/app/config/web-socket-client";
import { enableSound } from "@/lib/sound";
import { Button } from "@/ui/button";
import { Play } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Player } from "@/api/room/types";

/** 시작 요청의 응답을 기다리며 버튼을 잠그는 시간(ms) */
const START_LOCK = 2000;

interface GameStartButtonProps {
  roomId: string | undefined;
  players: Player[];
  canStart: boolean;
}

export default function GameStartButton({
  roomId,
  players,
  canStart,
}: GameStartButtonProps) {
  const [isStarting, setIsStarting] = useState(false);

  const handleGameStart = () => {
    if (!roomId) return;

    // 게스트가 없는 경우
    const guests = players.filter(p => p.role === "GUEST");
    if (guests.length === 0) {
      toast.error("게임을 시작하려면 최소 1명의 참가자가 필요합니다.");
      return;
    }

    // 모든 게스트가 READY 상태가 아닌 경우
    if (!canStart) {
      toast.error(`모든 참가자가 준비되어야 합니다.`);
      return;
    }

    enableSound();
    if (!publishMessage("/app/room/start", { roomId })) return;
    setIsStarting(true);
    setTimeout(() => setIsStarting(false), START_LOCK);
  };

  return (
    <Button
      size="lg"
      className="min-w-0 flex-1 px-3"
      onClick={handleGameStart}
      disabled={!canStart || isStarting}
    >
      <Play className="fill-current" />
      게임 시작
    </Button>
  );
}
