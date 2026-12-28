import { useRoomStore } from "@/store/room-store";
import { handleRoomMessage } from "../handle-room-message";
import type { Player } from "../types";

const createPlayer = (userId: number): Player => ({
  userId,
  nickname: `사용자${userId}`,
  look: { color: "BLUE", accessory: "CAP" },
  status: "NOT_READY",
  role: "GUEST",
  choiceNumber: 1,
});

describe("handleRoomMessage", () => {
  it("한 사람이 움직이면 그 사람의 칸만 바뀐다", () => {
    useRoomStore.getState().setPlayers([createPlayer(1), createPlayer(2)]);

    handleRoomMessage({
      type: "PLAYER_MOVE",
      player: { ...createPlayer(2), choiceNumber: 3 },
    });

    expect(
      useRoomStore.getState().players.map(player => player.choiceNumber),
    ).toEqual([1, 3]);
  });
});
