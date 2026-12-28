import { publishMessage } from "@/app/config/web-socket-client";
import { Button } from "@/ui/button";
import { Play } from "lucide-react";
import { useState } from "react";

/** 시작 요청의 응답을 기다리며 버튼을 잠그는 시간(ms) */
const START_LOCK = 2000;

interface GameStartButtonProps {
  roomId: string;
  canStart: boolean;
}

export default function GameStartButton({
  roomId,
  canStart,
}: GameStartButtonProps) {
  const [isStarting, setIsStarting] = useState(false);

  const handleGameStart = () => {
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
