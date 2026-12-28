import { publishMessage } from "@/app/config/web-socket-client";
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
