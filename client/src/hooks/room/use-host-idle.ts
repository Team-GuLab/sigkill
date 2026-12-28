import { useEffect } from "react";
import { toast } from "sonner";
import { useLeaveRoom } from "./use-leave-room";

const IDLE_LIMIT = 3 * 60_000;
const WARNING_BEFORE = 30_000;
const CHECK_INTERVAL = 1_000;
const WARNING_TOAST_ID = "host-idle";
const ACTIVITIES = ["pointerdown", "pointermove", "keydown"];

/** 방장이 자리를 비워 다른 사람이 게임을 못 하는 일이 없게, 3분 동안 아무 입력이 없으면 방에서 내보낸다 */
export const useHostIdle = (roomId: string, isHost: boolean) => {
  const leaveRoom = useLeaveRoom(roomId);

  useEffect(() => {
    if (!isHost) return;
    let lastActiveAt = Date.now();
    let isWarned = false;

    const dismissWarning = () => {
      isWarned = false;
      toast.dismiss(WARNING_TOAST_ID);
    };
    const handleActivity = () => {
      lastActiveAt = Date.now();
      if (isWarned) dismissWarning();
    };

    // 보이지 않는 탭은 타이머가 늦게 돌아 횟수가 아니라 시각으로 잰다
    const timer = setInterval(() => {
      const idleTime = Date.now() - lastActiveAt;
      if (idleTime >= IDLE_LIMIT) {
        clearInterval(timer);
        toast.info("3분 동안 움직임이 없어 방에서 나왔습니다.", {
          duration: Infinity,
          closeButton: true,
        });
        leaveRoom();
      } else if (!isWarned && idleTime >= IDLE_LIMIT - WARNING_BEFORE) {
        isWarned = true;
        toast.warning(
          "곧 방에서 나가요. 계속 있으려면 화면을 한 번 눌러주세요.",
          { id: WARNING_TOAST_ID, duration: Infinity },
        );
      }
    }, CHECK_INTERVAL);

    ACTIVITIES.forEach(type => window.addEventListener(type, handleActivity));
    return () => {
      clearInterval(timer);
      dismissWarning();
      ACTIVITIES.forEach(type =>
        window.removeEventListener(type, handleActivity),
      );
    };
  }, [isHost, leaveRoom]);
};
