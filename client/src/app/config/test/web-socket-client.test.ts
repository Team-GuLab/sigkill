import { getClient } from "../stomp-client";

vi.unmock("@/app/config/web-socket-client");
vi.mock("../stomp-client", () => ({ getClient: vi.fn() }));

const { publishMessage } = await import("../web-socket-client");

const mockClient = (connected: boolean, readyState: number | undefined) => {
  // stompjs는 연결되지 않은 상태에서 publish하면 예외를 던진다
  const publish = vi.fn(() => {
    if (!connected) throw new TypeError("no underlying STOMP connection");
  });
  vi.mocked(getClient).mockReturnValue({
    active: true,
    connected,
    webSocket: readyState === undefined ? undefined : { readyState },
    publish,
  } as unknown as ReturnType<typeof getClient>);
  return publish;
};

describe("publishMessage", () => {
  it("연결되어 있으면 보내고 true를 반환한다", () => {
    const publish = mockClient(true, WebSocket.OPEN);

    expect(publishMessage("/app/test", { id: 1 })).toBe(true);
    expect(publish).toHaveBeenCalledWith({
      destination: "/app/test",
      body: '{"id":1}',
    });
  });

  it("재연결을 기다리는 중이면 예외 없이 false를 반환한다", () => {
    mockClient(false, undefined);

    expect(publishMessage("/app/test", {})).toBe(false);
  });

  it("닫히는 중인 소켓에는 보내지 않는다", () => {
    const publish = mockClient(true, WebSocket.CLOSING);

    expect(publishMessage("/app/test", {})).toBe(false);
    expect(publish).not.toHaveBeenCalled();
  });
});
