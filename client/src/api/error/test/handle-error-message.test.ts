import { handleErrorMessage } from "../handle-error-message";
import { router } from "@/routes";
import { useRoomStore } from "@/store/room-store";

vi.mock("@/routes", () => ({ router: { navigate: vi.fn() } }));
vi.mock("@/store/user-store", () => ({
  useUserStore: { getState: () => ({ user: { userId: 1, nickname: "나" } }) },
}));

const ROOM_IN_GAME = {
  type: "ERROR",
  code: "ROOM_IN_GAME",
  message: "이미 게임이 진행 중인 방입니다",
} as const;

describe("게임 중인 방 에러", () => {
  beforeEach(() => {
    useRoomStore.getState().reset();
  });

  it("방 참가자는 대기방에 남는다", () => {
    useRoomStore.getState().setPlayers([
      {
        userId: 1,
        nickname: "나",
        look: { color: "BLUE", accessory: "CAP" },
        role: "HOST",
        status: "NOT_READY",
        choiceNumber: 1,
      },
    ]);

    handleErrorMessage(ROOM_IN_GAME);

    expect(router.navigate).not.toHaveBeenCalled();
    expect(useRoomStore.getState().players).toHaveLength(1);
  });

  it("입장이 확정되지 않았으면 방 목록으로 보낸다", () => {
    handleErrorMessage(ROOM_IN_GAME);

    expect(router.navigate).toHaveBeenCalledWith("/rooms", { replace: true });
  });
});

describe("방이 가득 찼을 때", () => {
  it("봇을 더 부른 방장은 방에 남는다", () => {
    useRoomStore.getState().setPlayers([
      {
        userId: 1,
        nickname: "나",
        look: { color: "BLUE", accessory: "CAP" },
        role: "HOST",
        status: "NOT_READY",
        choiceNumber: 1,
      },
    ]);

    handleErrorMessage({
      type: "ERROR",
      code: "ROOM_FULL",
      message: "방이 가득 찼습니다",
    });

    expect(router.navigate).not.toHaveBeenCalled();
  });
});
