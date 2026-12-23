import { publishMessage } from "@/app/config/web-socket-client";
import { enableSound } from "@/lib/sound";
import { Button } from "@/ui/button";

export default function ReadyButton({
  roomId,
  myReadyStatus,
}: {
  roomId: string | undefined;
  myReadyStatus: boolean;
}) {
  return (
    <Button
      className="text-md h-full flex-1"
      onClick={() => {
        if (!roomId) return;
        // 게임이 시작될 때는 누르는 동작이 없으므로 여기서 미리 켜둔다
        enableSound();

        if (myReadyStatus) {
          publishMessage("/app/room/unready", { roomId });
        } else {
          publishMessage("/app/room/ready", { roomId });
        }
      }}
    >
      {myReadyStatus ? "준비 취소" : "준비"}
    </Button>
  );
}
