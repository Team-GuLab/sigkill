import { AppError, NetworkError } from "@/api/http";

describe("화면 오류 보고", () => {
  const fetchMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.resetModules();
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("같은 오류는 한 번만 보낸다", async () => {
    const { reportError } = await import("../report-error");
    reportError(new TypeError("화면 오류"));
    reportError(new TypeError("화면 오류"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      message: "TypeError: 화면 오류",
      path: "/",
    });
  });

  it("서로 다른 오류가 쏟아져도 10개까지만 보낸다", async () => {
    const { reportError } = await import("../report-error");
    for (let i = 0; i < 20; i++) reportError(new Error(`오류 ${i}`));

    expect(fetchMock).toHaveBeenCalledTimes(10);
  });

  it("서버가 보낸 오류와 통신 실패는 보내지 않는다", async () => {
    vi.doMock("@/api/http", () => ({ AppError, NetworkError }));
    const { reportError } = await import("../report-error");
    reportError(new AppError("방이 가득 찼습니다", "ROOM_FULL", 409));
    reportError(new NetworkError("서버에 연결하지 못했습니다."));

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
