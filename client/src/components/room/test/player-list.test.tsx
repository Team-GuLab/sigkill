import { render } from "@testing-library/react";
import PlayerList from "../player-list";
import type { Player } from "@/api/room/types";

const createPlayer = (userId: number): Player => ({
  userId,
  nickname: `손님${userId}`,
  look: { color: "BLUE", accessory: "CAP" },
  status: "NOT_READY",
  role: "GUEST",
  choiceNumber: 1,
});

const [A, B, C] = [1, 2, 3].map(createPlayer);

describe("대기방 자리", () => {
  it("누가 나가도 남은 사람의 자리는 그대로이고, 새로 온 사람은 앞쪽 빈자리에 앉는다", () => {
    const { container, rerender } = render(
      <PlayerList players={[A, B]} capacity={3} />,
    );
    const seats = () =>
      [...container.firstElementChild!.children].map(
        seat => seat.textContent!.match(/손님\d|빈 자리/)?.[0],
      );
    expect(seats()).toEqual(["손님1", "손님2", "빈 자리"]);

    rerender(<PlayerList players={[B]} capacity={3} />);
    expect(seats()).toEqual(["빈 자리", "손님2", "빈 자리"]);

    rerender(<PlayerList players={[B, C]} capacity={3} />);
    expect(seats()).toEqual(["손님3", "손님2", "빈 자리"]);
  });
});
