import { useState } from "react";
import { UserX } from "lucide-react";
import type { Player } from "@/api/room/types";
import { publishMessage } from "@/app/config/web-socket-client";
import Modal from "@/components/common/modal";
import SlimeFace from "@/components/common/slime-face";
import { Button } from "@/ui/button";

interface KickButtonProps {
  roomId: string;
  guests: Player[];
}

/** 누르면 방장이 내보낼 사람을 고르는 창을 연다 */
export default function KickButton({ roomId, guests }: KickButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  const handleKick = (targetUserId: number) => {
    publishMessage("/app/room/kick", { roomId, targetUserId });
    // 목록이 당겨져 두 번 누를 때 다음 사람까지 내보내지 않게 닫는다
    setIsOpen(false);
  };

  return (
    <>
      <Button
        variant="secondary"
        size="icon"
        aria-label="참가자 내보내기"
        disabled={guests.length === 0}
        onClick={() => setIsOpen(true)}
      >
        <UserX />
      </Button>
      {isOpen && (
        <Modal title="참가자 내보내기" onClose={() => setIsOpen(false)}>
          <p className="text-muted-foreground text-sm break-keep">
            {guests.length > 0
              ? "내보낸 사람은 이 방에 다시 들어올 수 없어요."
              : "내보낼 참가자가 없어요."}
          </p>
          <ul className="flex flex-col gap-2">
            {guests.map(({ userId, nickname, look }) => (
              <li key={userId} className="flex items-center gap-3">
                <SlimeFace look={look} className="size-11 shrink-0" />
                <span className="font-display mr-auto min-w-0 truncate">
                  {nickname}
                </span>
                <Button
                  variant="ghost"
                  className="text-destructive h-11 px-4"
                  aria-label={`${nickname} 내보내기`}
                  onClick={() => handleKick(userId)}
                >
                  내보내기
                </Button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
