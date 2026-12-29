import { getClient } from "./stomp-client";

/** 연결되어 있지 않으면 새로 연결한다 */
export const connectWebSocket = async (): Promise<void> => {
  const wsClient = getClient();
  if (wsClient.active && wsClient.connected) return;
  // 재연결을 기다리는 중이면 기다리지 않고 바로 새로 연결한다
  await disconnectWebSocket();

  return new Promise((resolve, reject) => {
    wsClient.onConnect = () => {
      console.log("Connected to WebSocket");
      resolve();
    };

    wsClient.onStompError = frame => {
      console.error("Broker reported error: " + frame.headers["message"]);
      console.error("Additional details: " + frame.body);
      reject(
        new Error("WebSocket connection error: " + frame.headers["message"]),
      );
    };

    wsClient.onWebSocketError = event => {
      console.error("WebSocket error", event);
      reject(new Error("WebSocket connection error"));
    };

    wsClient.onDisconnect = () => {
      console.log("Disconnected successfully");
    };

    wsClient.onWebSocketClose = event => {
      console.log("WebSocket closed. Code:", event.code);
      // 연결되기 전에 닫힌 경우. 이미 연결됐다면 아무 일도 일어나지 않는다
      reject(new Error("WebSocket closed before connected"));
    };

    wsClient.activate();
  });
};

export const disconnectWebSocket = async () => {
  const client = getClient();

  if (client.active) {
    await client.deactivate();
  }
};

/** 살아 있는지 묻고 답을 기다리는 시간(ms) */
const PONG_TIMEOUT = 3000;

/**
 * 연결된 것처럼 보여도 멈춘 연결이면 끊는다. 끊기면 대기방이 다시 연결한다
 * - 휴대폰은 다른 앱에 다녀오거나 인터넷이 바뀌면 끊겼다는 소식 없이 멈춘다
 */
export const dropDeadConnection = () => {
  const client = getClient();
  if (!client.connected) return;

  const { webSocket } = client;
  const timer = setTimeout(() => {
    if (client.webSocket === webSocket) client.forceDisconnect();
  }, PONG_TIMEOUT);
  const subscription = client.subscribe("/user/queue/pong", () => {
    clearTimeout(timer);
    subscription.unsubscribe();
  });
  publishMessage("/app/ping", {});
};

/**
 * 메시지 전송
 * - 재연결을 기다리거나 소켓이 닫히는 중이면 보내지 않는다
 * @returns 전송 여부
 */
export const publishMessage = (destination: string, body: unknown) => {
  const wsClient = getClient();

  if (
    !wsClient.connected ||
    wsClient.webSocket?.readyState !== WebSocket.OPEN
  ) {
    console.error("Cannot publish message. WebSocket is not connected.");
    return false;
  }
  wsClient.publish({ destination, body: JSON.stringify(body) });
  return true;
};

export { getClient };
