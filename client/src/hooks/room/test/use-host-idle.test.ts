import { renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { useHostIdle } from "../use-host-idle";

const leaveRoom = vi.hoisted(() => vi.fn());
vi.mock("../use-leave-room", () => ({ useLeaveRoom: () => leaveRoom }));
vi.mock("sonner", () => ({
  toast: { info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() },
}));

describe("방장 자리 비움", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => vi.useRealTimers());

  it("3분 동안 입력이 없으면 미리 알리고 방에서 나간다", () => {
    renderHook(() => useHostIdle("1234", true));

    vi.advanceTimersByTime(150_000);
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(leaveRoom).not.toHaveBeenCalled();

    vi.advanceTimersByTime(60_000);
    expect(leaveRoom).toHaveBeenCalledTimes(1);
  });

  it("입력이 있으면 처음부터 다시 잰다", () => {
    renderHook(() => useHostIdle("1234", true));

    vi.advanceTimersByTime(170_000);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(170_000);

    expect(leaveRoom).not.toHaveBeenCalled();
  });

  it("방장이 아니면 나가지 않고, 방장이 되면 그때부터 잰다", () => {
    const { rerender } = renderHook(
      ({ isHost }) => useHostIdle("1234", isHost),
      { initialProps: { isHost: false } },
    );
    vi.advanceTimersByTime(600_000);
    rerender({ isHost: true });
    vi.advanceTimersByTime(170_000);
    expect(leaveRoom).not.toHaveBeenCalled();

    vi.advanceTimersByTime(10_000);
    expect(leaveRoom).toHaveBeenCalledTimes(1);
  });
});
