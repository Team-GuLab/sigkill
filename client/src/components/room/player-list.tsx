import type { Player } from "@/api/room/types";
import { MAX_CAPACITY } from "@/constants/room";
import { useUser } from "@/store/user-store";
import { Avatar, AvatarBadge, AvatarFallback } from "@/ui/avatar";
import { Badge } from "@/ui/badge";
import { Bot, Crown, User } from "lucide-react";
import { useState } from "react";

const isBot = (player: Player) => player.nickname.startsWith("[봇]");

interface PlayerSlotProps {
  player: Player | undefined;
  isMe: boolean;
}

function PlayerSlot({ player, isMe }: PlayerSlotProps) {
  if (!player) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-gray-300 bg-gray-50 px-3 py-2">
        <div className="flex items-center gap-3">
          <Avatar>
            <AvatarFallback className="bg-gray-200 text-gray-400">
              <User className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>
          <span className="text-sm text-gray-400">빈 자리</span>
        </div>
      </div>
    );
  }

  const bot = isBot(player);

  return (
    <div
      className={`flex items-center justify-between rounded-lg border px-3 py-2 ${isMe ? "bg-primary/10" : "bg-white"}`}
    >
      <div className="flex items-center gap-3">
        <Avatar className="overflow-visible">
          <AvatarFallback
            className={`bg-accent text-primary border ${isMe ? "font-bold" : "font-semibold"}`}
          >
            {bot ? "봇" : player.nickname.charAt(0).toUpperCase()}
          </AvatarFallback>
          {player.role === "HOST" && (
            <AvatarBadge className="flex items-center justify-center border-0">
              <Crown className="fill-yellow-500 text-yellow-500" />
            </AvatarBadge>
          )}
          {bot && (
            <AvatarBadge className="top-0 right-0 bottom-auto flex items-center justify-center border-0">
              <Bot />
            </AvatarBadge>
          )}
        </Avatar>
        <span className="flex items-center gap-1 text-sm font-medium">
          {player.nickname}
        </span>
      </div>
      {player.role === "GUEST" && player.status === "READY" && (
        <Badge>READY</Badge>
      )}
    </div>
  );
}

type Seats = (number | null)[];

/** 남아 있는 사람의 자리는 그대로 두고, 새로 온 사람은 앞쪽 빈자리에 앉힌다 */
const assignSeats = (
  seats: Seats,
  players: Player[],
  capacity: number,
): Seats => {
  const userIds = new Set(players.map(player => player.userId));
  const next = Array.from({ length: capacity }, (_, i) => {
    const userId = seats[i] ?? null;
    return userId !== null && userIds.has(userId) ? userId : null;
  });

  for (const { userId } of players) {
    const emptySeat = next.indexOf(null);
    if (emptySeat === -1) break;
    if (!next.includes(userId)) next[emptySeat] = userId;
  }
  return next;
};

/**
 * 대기방의 플레이어 목록
 * @param players 플레이어 목록
 * @param capacity 방 정원
 */
interface PlayerListProps {
  players: Player[];
  capacity: number;
}

export default function PlayerList({
  players,
  capacity = MAX_CAPACITY,
}: PlayerListProps) {
  const user = useUser();
  const [seats, setSeats] = useState<Seats>([]);

  // effect로 미루면 새로 온 사람이 한 박자 늦게 보이므로 렌더링 중에 맞춘다
  const nextSeats = assignSeats(seats, players, capacity);
  if (nextSeats.some((userId, i) => userId !== seats[i])) setSeats(nextSeats);

  return (
    <div className="space-y-2" style={{ minHeight: `${capacity * 64}px` }}>
      {nextSeats.map((userId, i) => (
        <PlayerSlot
          key={`${i}-${userId}`}
          player={players.find(player => player.userId === userId)}
          isMe={userId !== null && userId === user?.userId}
        />
      ))}
    </div>
  );
}
