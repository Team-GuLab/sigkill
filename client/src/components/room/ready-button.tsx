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
      size="lg"
      variant={myReadyStatus ? "secondary" : "default"}
      className="min-w-0 flex-1 px-3"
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
