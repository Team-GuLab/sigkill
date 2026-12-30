import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { publishMessage } from "@/app/config/web-socket-client";
import { useGameStore } from "@/store/game-store";
import { useChoiceSubmission } from "../use-choice-submission";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/store/user-store", () => ({
  useUser: () => ({ userId: 1, nickname: "나" }),
}));

const startQuiz = () => {
  const { reset, transition } = useGameStore.getState();
  reset();
  transition({ type: "GAME_START", roomId: "1234", gameId: 1, players: [] });
  transition({ type: "GAME_LOADED", allLoaded: true });
  transition({
    type: "QUIZ_START",
    quiz: {
      quizId: 7,
      currentQuizIndex: 1,
      totalQuizCount: 5,
      startTime: 0,
      endTime: 10_000,
      question: "",
      choices: [],
    },
    choices: { 1: 4 },
  });
};

describe("useChoiceSubmission", () => {
  beforeEach(startQuiz);

  it("고르기 전에는 서 있던 칸이 선택되어 있다", () => {
    const { result } = renderHook(() => useChoiceSubmission());

    expect(result.current.selectedChoiceNumber).toBe(4);
  });

  it("전송에 성공하면 선택을 표시한다", () => {
    vi.mocked(publishMessage).mockReturnValue(true);
    const { result } = renderHook(() => useChoiceSubmission());

    act(() => result.current.submitChoice(2));

    expect(publishMessage).toHaveBeenCalledWith("/app/game/submit", {
      gameId: 1,
      quizId: 7,
      choiceNumber: 2,
    });
    expect(result.current.selectedChoiceNumber).toBe(2);
  });

  it("탈락한 뒤에도 답을 고를 수 있다", () => {
    vi.mocked(publishMessage).mockReturnValue(true);
    useGameStore.getState().transition({
      type: "PLAYER_STATUS_UPDATED",
      players: [
        {
          userId: 1,
          nickname: "나",
          look: { color: "BLUE", accessory: "CAP" },
          status: "DEAD",
          quizResult: "WRONG",
          score: 0,
        },
      ],
    });
    const { result } = renderHook(() => useChoiceSubmission());

    act(() => result.current.submitChoice(2));

    expect(result.current.isLocked).toBe(false);
    expect(result.current.selectedChoiceNumber).toBe(2);
  });

  it("전송하지 못하면 이전 선택을 유지하고 알린다", () => {
    vi.mocked(publishMessage).mockReturnValueOnce(true);
    const { result } = renderHook(() => useChoiceSubmission());
    act(() => result.current.submitChoice(2));

    vi.mocked(publishMessage).mockReturnValueOnce(false);
    act(() => result.current.submitChoice(3));

    expect(result.current.selectedChoiceNumber).toBe(2);
    expect(toast.error).toHaveBeenCalledOnce();
  });
});
