import { AppError, NetworkError, request } from "../http";

describe("서버 요청", () => {
  const fetchMock = vi.fn();
  const respond = (status: number, body: string) =>
    fetchMock.mockResolvedValue(new Response(body, { status }));

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("성공하면 응답의 result만 돌려준다", async () => {
    respond(200, JSON.stringify({ code: "SUCCESS", result: { userId: 1 } }));

    expect(await request("POST", "/api", { a: 1 })).toEqual({ userId: 1 });
    expect(fetchMock.mock.lastCall?.[1]).toMatchObject({
      method: "POST",
      credentials: "include",
      body: '{"a":1}',
    });
  });

  it("서버가 오류로 답하면 코드와 메시지를 담은 AppError를 던진다", async () => {
    respond(409, JSON.stringify({ code: "ROOM_FULL", message: "가득 참" }));

    const error = await request("GET", "/api").catch(e => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      status: 409,
      code: "ROOM_FULL",
      message: "가득 참",
    });
  });

  it("JSON이 아닌 오류 화면이 와도 AppError를 던진다", async () => {
    respond(502, "<html>Bad Gateway</html>");

    await expect(request("GET", "/api")).rejects.toMatchObject({
      status: 502,
      code: "UNKNOWN_ERROR",
    });
  });

  it("응답을 받지 못하면 다시 시도할 수 있게 NetworkError를 던진다", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(request("GET", "/api")).rejects.toBeInstanceOf(NetworkError);
  });
});
