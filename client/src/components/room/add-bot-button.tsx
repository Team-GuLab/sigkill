import { publishMessage } from "@/app/config/web-socket-client";
import { Button } from "@/ui/button";
import { Bot } from "lucide-react";

interface AddBotButtonProps {
  roomId: string | undefined;
  isFull: boolean;
}

export default function AddBotButton({ roomId, isFull }: AddBotButtonProps) {
  const handleAddBot = () => {
    if (!roomId) return;
    publishMessage("/app/room/bot", { roomId });
  };

  return (
    <Button
      variant="secondary"
      size="chip"
      aria-label="봇 생성"
      onClick={handleAddBot}
      disabled={isFull}
    >
      <Bot />봇
    </Button>
  );
}
