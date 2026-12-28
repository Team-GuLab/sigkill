import { LogOut } from "lucide-react";
import { useLeaveRoom } from "@/hooks/room/use-leave-room";
import { Button } from "@/ui/button";

interface LeaveButtonProps {
  roomId: string;
}

export default function LeaveButton({ roomId }: LeaveButtonProps) {
  const leaveRoom = useLeaveRoom(roomId);

  return (
    <Button
      variant="secondary"
      size="icon"
      aria-label="나가기"
      onClick={leaveRoom}
    >
      <LogOut />
    </Button>
  );
}
