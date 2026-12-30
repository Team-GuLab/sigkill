import type { RoomItem } from "@/api/room/types";
import { MAX_CAPACITY } from "@/constants/room";

const TOPICS = ["JavaScript", "TypeScript", "React", "Node.js", "Python"];

/** 가짜 방 목록. 새로고침하면 처음으로 돌아간다 */
export const mockRooms: RoomItem[] = Array.from({ length: 23 }, (_, i) => {
  const isPlaying = Math.random() > 0.7;
  const playerCount = Math.floor(Math.random() * MAX_CAPACITY) + 1;

  return {
    roomId: `${i + 1}`,
    roomTitle: `${TOPICS[i % TOPICS.length]} 퀴즈 ${i + 1}`,
    playerCount,
    capacity: MAX_CAPACITY,
    status: isPlaying ? "INGAME" : "WAITING",
    canJoin: !isPlaying && playerCount < MAX_CAPACITY,
  };
});

export const findRoomById = (roomId: string) =>
  mockRooms.find(room => room.roomId === roomId);
