import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TanstackQueryClientProvider from "@/app/provider/tanstack-query-client-provider";
import { createMemoryRouter, RouterProvider } from "react-router";
import { toast } from "sonner";
import { AppError } from "@/api/http";
import { joinRoom } from "@/api/room";
import { ROUTE_PATHS } from "@/routes/paths";
import EnterPage from "../enter-page";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/api/room", () => ({ joinRoom: vi.fn() }));
vi.mock("@/api/user", () => ({
  guestLogin: vi.fn().mockResolvedValue({ userId: 1, nickname: "나" }),
}));
vi.mock("@/store/user-store", () => ({ useSetUser: () => vi.fn() }));

const enter = async (path: string) => {
  const router = createMemoryRouter(
    [
      { path: ROUTE_PATHS.LANDING, element: <EnterPage /> },
      { path: ROUTE_PATHS.INVITE, element: <EnterPage /> },
      { path: "*", element: null },
    ],
    { initialEntries: [path] },
  );
  render(
    <TanstackQueryClientProvider>
      <RouterProvider router={router} />
    </TanstackQueryClientProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: /하기$/ }));
  return router.state.location.pathname;
};

describe("첫 화면", () => {
  it("바로 들어오면 방 목록으로 간다", async () => {
    expect(await enter("/")).toBe("/rooms");
    expect(joinRoom).not.toHaveBeenCalled();
  });

  it("초대 링크로 들어오면 그 방에 참가한다", async () => {
    expect(await enter("/invite/1234")).toBe("/waiting-room/1234");
    expect(joinRoom).toHaveBeenCalledWith("1234");
  });

  it("초대받은 방에 참가할 수 없으면 이유를 알리고 방 목록으로 보낸다", async () => {
    vi.mocked(joinRoom).mockRejectedValueOnce(
      new AppError("방이 가득 찼습니다"),
    );

    expect(await enter("/invite/1234")).toBe("/rooms");
    expect(toast.error).toHaveBeenCalledWith("방이 가득 찼습니다");
  });
});
